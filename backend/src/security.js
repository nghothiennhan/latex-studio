import path from 'node:path';
import JSZip from 'jszip';

const BLOCKED_BASENAMES = new Set([
  '.latexmkrc',
  'latexmkrc',
  'texmf.cnf',
  '.env',
  '.htaccess',
]);

const BLOCKED_SEGMENTS = new Set(['.git', '__macosx', '__latex_studio_out__']);

export class ValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}

/**
 * Normalizes and validates a relative project path.
 * Blocks path traversal, absolute paths, drive letters, symlinks/special configs.
 */
export function sanitizeRelativePath(rawPath) {
  if (typeof rawPath !== 'string') {
    throw new ValidationError('Đường dẫn file không hợp lệ.');
  }

  let normalized = rawPath.trim().replaceAll('\\', '/');
  if (!normalized) {
    throw new ValidationError('Đường dẫn file không được để trống.');
  }
  if (/[\x00-\x1f\x7f]/.test(normalized)) {
    throw new ValidationError(`Đường dẫn chứa ký tự điều khiển không hợp lệ: ${rawPath}`);
  }
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw new ValidationError(`Không cho phép đường dẫn tuyệt đối: ${rawPath}`);
  }

  while (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }
  normalized = normalized.replace(/\/+$/, '');

  if (!normalized || normalized.length > 240) {
    throw new ValidationError(`Đường dẫn file không hợp lệ hoặc quá dài: ${rawPath}`);
  }

  const segments = normalized.split('/');
  if (segments.length > 12) {
    throw new ValidationError(`Cấu trúc thư mục quá sâu (tối đa 12 cấp): ${rawPath}`);
  }

  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') {
      throw new ValidationError(`Không cho phép path traversal hoặc segment rỗng: ${rawPath}`);
    }
    if (BLOCKED_SEGMENTS.has(segment.toLowerCase())) {
      throw new ValidationError(`Thư mục không được phép tải lên: ${rawPath}`);
    }
  }

  const basename = segments[segments.length - 1].toLowerCase();
  if (BLOCKED_BASENAMES.has(basename)) {
    throw new ValidationError(`File cấu hình hệ thống không được phép vì lý do bảo mật: ${basename}`);
  }

  return segments.join('/');
}

/**
 * Validates JSON-submitted multi-file project payload.
 * Returns normalized list of { path, buffer } and normalized mainFile.
 */
export function validateJsonFiles(files, rawMainFile, { maxFiles, maxTotalBytes }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ValidationError('Dự án phải chứa ít nhất một file.');
  }
  if (files.length > maxFiles) {
    throw new ValidationError(`Số lượng file vượt quá giới hạn tối đa (${maxFiles} file).`);
  }

  const mainFile = sanitizeRelativePath(rawMainFile || 'main.tex');
  if (!mainFile.toLowerCase().endsWith('.tex')) {
    throw new ValidationError('File gốc (mainFile) phải có phần mở rộng .tex.');
  }

  const seen = new Set();
  const normalizedFiles = [];
  let totalBytes = 0;

  for (const item of files) {
    if (!item || typeof item !== 'object') {
      throw new ValidationError('Định dạng phần tử file không hợp lệ.');
    }
    const safePath = sanitizeRelativePath(item.path);
    if (seen.has(safePath)) {
      throw new ValidationError(`Trùng lặp đường dẫn file: ${safePath}`);
    }
    seen.add(safePath);

    const encoding = item.encoding === 'base64' ? 'base64' : 'utf8';
    const rawContent = typeof item.content === 'string' ? item.content : '';
    const buffer =
      encoding === 'base64' ? Buffer.from(rawContent, 'base64') : Buffer.from(rawContent, 'utf8');

    totalBytes += buffer.length;
    if (totalBytes > maxTotalBytes) {
      const limitMb = Math.round(maxTotalBytes / (1024 * 1024));
      throw new ValidationError(`Tổng dung lượng dự án vượt quá giới hạn ${limitMb} MB.`);
    }

    normalizedFiles.push({ path: safePath, buffer });
  }

  if (!seen.has(mainFile)) {
    throw new ValidationError(`Không tìm thấy file gốc "${mainFile}" trong danh sách file gửi lên.`);
  }

  return { files: normalizedFiles, mainFile };
}

/**
 * Safely extracts a .zip project buffer into an in-memory validated file list.
 * Guards against zip-slip, symlinks, blocked config files, and zip bombs.
 */
export async function extractZipProject(zipBuffer, rawMainFile, { maxFiles, maxTotalBytes }) {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0) {
    throw new ValidationError('File .zip không hợp lệ hoặc bị rỗng.');
  }
  if (zipBuffer.length > maxTotalBytes) {
    const limitMb = Math.round(maxTotalBytes / (1024 * 1024));
    throw new ValidationError(`File .zip vượt quá giới hạn ${limitMb} MB.`);
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(zipBuffer);
  } catch {
    throw new ValidationError('Không thể giải nén file .zip (file bị lỗi hoặc sai định dạng).');
  }

  const rawEntries = [];
  for (const [entryName, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;

    // Skip macOS metadata artifacts
    const cleaned = entryName.replaceAll('\\', '/');
    if (
      cleaned.startsWith('__MACOSX/') ||
      cleaned.includes('/__MACOSX/') ||
      path.posix.basename(cleaned) === '.DS_Store'
    ) {
      continue;
    }

    // Reject POSIX symlinks stored in zip
    if (typeof entry.unixPermissions === 'number' && (entry.unixPermissions & 0o170000) === 0o120000) {
      throw new ValidationError(`Không cho phép symbolic link trong file .zip: ${entryName}`);
    }

    rawEntries.push({ entryName: cleaned, entry });
  }

  if (rawEntries.length === 0) {
    throw new ValidationError('File .zip không chứa tập tin nào.');
  }
  if (rawEntries.length > maxFiles) {
    throw new ValidationError(`Số lượng file trong .zip vượt quá giới hạn (${maxFiles} file).`);
  }

  // Detect common single top-level wrapper folder (e.g. my-project/main.tex)
  const firstSegments = new Set(
    rawEntries.map((item) => {
      const idx = item.entryName.indexOf('/');
      return idx > 0 ? item.entryName.slice(0, idx) : '';
    }),
  );
  const [onlyPrefix] = firstSegments;
  const stripPrefix = firstSegments.size === 1 && onlyPrefix ? `${onlyPrefix}/` : '';

  const normalizedFiles = [];
  const seen = new Set();
  let totalBytes = 0;

  for (const { entryName, entry } of rawEntries) {
    const relativeName =
      stripPrefix && entryName.startsWith(stripPrefix) ? entryName.slice(stripPrefix.length) : entryName;
    const safePath = sanitizeRelativePath(relativeName);
    if (seen.has(safePath)) {
      throw new ValidationError(`Trùng lặp đường dẫn sau khi giải nén: ${safePath}`);
    }
    seen.add(safePath);

    const buffer = await entry.async('nodebuffer');
    totalBytes += buffer.length;
    if (totalBytes > maxTotalBytes) {
      const limitMb = Math.round(maxTotalBytes / (1024 * 1024));
      throw new ValidationError(`Tổng dung lượng sau giải nén vượt quá giới hạn ${limitMb} MB.`);
    }

    normalizedFiles.push({ path: safePath, buffer });
  }

  let mainFile;
  if (rawMainFile && rawMainFile.trim()) {
    let candidate = rawMainFile.trim().replaceAll('\\', '/');
    if (stripPrefix && candidate.startsWith(stripPrefix)) {
      candidate = candidate.slice(stripPrefix.length);
    }
    mainFile = sanitizeRelativePath(candidate);
  } else if (seen.has('main.tex')) {
    mainFile = 'main.tex';
  } else {
    const firstTex = normalizedFiles.find((f) => f.path.toLowerCase().endsWith('.tex'));
    if (!firstTex) {
      throw new ValidationError('Không tìm thấy file .tex nào trong file .zip.');
    }
    mainFile = firstTex.path;
  }

  if (!mainFile.toLowerCase().endsWith('.tex')) {
    throw new ValidationError('File gốc (mainFile) phải có phần mở rộng .tex.');
  }
  if (!seen.has(mainFile)) {
    throw new ValidationError(`Không tìm thấy file gốc "${mainFile}" trong file .zip.`);
  }

  return { files: normalizedFiles, mainFile };
}
