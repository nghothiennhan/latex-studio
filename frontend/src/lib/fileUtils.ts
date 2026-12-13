import JSZip from 'jszip';
import { Project, ProjectFile, TreeNode } from '../types/project';

const TEXT_EXTENSIONS = new Set([
  'tex',
  'sty',
  'cls',
  'bib',
  'bst',
  'def',
  'cfg',
  'txt',
  'md',
  'csv',
  'tsv',
  'json',
  'xml',
  'yaml',
  'yml',
  'tikz',
  'pgf',
  'lua',
  'ins',
  'dtx',
  'glo',
  'ist',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp']);

const BLOCKED_BASENAMES = new Set(['.latexmkrc', 'latexmkrc', 'texmf.cnf', '.env', '.htaccess']);

export function getExtension(filePath: string): string {
  const base = filePath.split('/').pop() || '';
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1).toLowerCase() : '';
}

export function isBinaryExtension(filePath: string): boolean {
  const ext = getExtension(filePath);
  if (!ext) return false;
  return !TEXT_EXTENSIONS.has(ext);
}

export function isImageFile(filePath: string): boolean {
  return IMAGE_EXTENSIONS.has(getExtension(filePath));
}

export function getImageMimeType(filePath: string): string {
  const ext = getExtension(filePath);
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  return 'application/octet-stream';
}

export function normalizeFilePath(rawPath: string): string {
  let cleaned = rawPath.trim().replaceAll('\\', '/');
  while (cleaned.startsWith('./')) cleaned = cleaned.slice(2);
  cleaned = cleaned.replace(/^\/+/, '').replace(/\/+$/, '');

  if (!cleaned) {
    throw new Error('Tên file hoặc đường dẫn không được để trống.');
  }
  const segments = cleaned.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new Error(`Đường dẫn không hợp lệ: "${rawPath}"`);
    }
  }
  const base = segments[segments.length - 1].toLowerCase();
  if (BLOCKED_BASENAMES.has(base)) {
    throw new Error(`Không cho phép tên file cấu hình hệ thống: ${base}`);
  }
  return segments.join('/');
}

export function buildFileTree(files: ProjectFile[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files) {
    const parts = file.path.split('/');
    let currentLevel = root;
    let accum = '';

    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isFile = i === parts.length - 1;

      let existing = currentLevel.find((node) => node.name === part && node.type === (isFile ? 'file' : 'folder'));
      if (!existing) {
        existing = isFile
          ? { name: part, path: accum, type: 'file' }
          : { name: part, path: accum, type: 'folder', children: [] };
        currentLevel.push(existing);
      }
      if (!isFile && existing.children) {
        currentLevel = existing.children;
      }
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
    for (const node of nodes) {
      if (node.children) sortNodes(node.children);
    }
  };

  sortNodes(root);
  return root;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function readBrowserFiles(fileList: File[], targetFolder = ''): Promise<ProjectFile[]> {
  const now = Date.now();
  const prefix = targetFolder ? `${normalizeFilePath(targetFolder)}/` : '';
  const results: ProjectFile[] = [];

  for (const file of fileList) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const safePath = normalizeFilePath(`${prefix}${rel}`);
    const binary = isBinaryExtension(safePath);

    if (binary) {
      const buf = await file.arrayBuffer();
      results.push({
        path: safePath,
        content: arrayBufferToBase64(buf),
        encoding: 'base64',
        updatedAt: now,
      });
    } else {
      const text = await file.text();
      results.push({
        path: safePath,
        content: text,
        encoding: 'utf8',
        updatedAt: now,
      });
    }
  }

  return results;
}

export async function importZipFile(
  zipFile: File,
): Promise<{ name: string; files: ProjectFile[]; mainFile: string }> {
  const zip = await JSZip.loadAsync(zipFile);
  const rawEntries: Array<{ name: string; entry: JSZip.JSZipObject }> = [];

  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const cleaned = name.replaceAll('\\', '/');
    if (
      cleaned.startsWith('__MACOSX/') ||
      cleaned.includes('/__MACOSX/') ||
      cleaned.endsWith('/.DS_Store') ||
      cleaned === '.DS_Store'
    ) {
      continue;
    }
    rawEntries.push({ name: cleaned, entry });
  }

  if (rawEntries.length === 0) {
    throw new Error('File .zip không chứa tập tin nào.');
  }

  // Strip common single root folder if all entries share it
  const topFolders = new Set(
    rawEntries.map((e) => {
      const slash = e.name.indexOf('/');
      return slash > 0 ? e.name.slice(0, slash) : '';
    }),
  );
  const [singleFolder] = topFolders;
  const stripPrefix = topFolders.size === 1 && singleFolder ? `${singleFolder}/` : '';

  const now = Date.now();
  const files: ProjectFile[] = [];

  for (const { name, entry } of rawEntries) {
    const rel = stripPrefix && name.startsWith(stripPrefix) ? name.slice(stripPrefix.length) : name;
    let safePath: string;
    try {
      safePath = normalizeFilePath(rel);
    } catch {
      continue;
    }

    if (isBinaryExtension(safePath)) {
      const content = await entry.async('base64');
      files.push({ path: safePath, content, encoding: 'base64', updatedAt: now });
    } else {
      const content = await entry.async('string');
      files.push({ path: safePath, content, encoding: 'utf8', updatedAt: now });
    }
  }

  if (files.length === 0) {
    throw new Error('Không có tập tin hợp lệ nào trong file .zip.');
  }

  const mainFile =
    files.find((f) => f.path.toLowerCase() === 'main.tex')?.path ||
    files.find((f) => f.path.toLowerCase().endsWith('.tex'))?.path ||
    files[0].path;

  const projectName = zipFile.name.replace(/\.zip$/i, '') || 'Dự án nhập từ ZIP';
  return { name: projectName, files, mainFile };
}

export async function exportProjectAsZip(project: Project): Promise<void> {
  const zip = new JSZip();
  for (const file of project.files) {
    if (file.encoding === 'base64') {
      zip.file(file.path, file.content, { base64: true });
    } else {
      zip.file(file.path, file.content);
    }
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = project.name.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, '_');
  a.download = `${safeName || 'latex-project'}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
