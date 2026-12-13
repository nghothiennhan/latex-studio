import JSZip from 'jszip';
import { BackendHealth, BackendSettings, CompileResponse, Project } from '../types/project';

function buildHeaders(apiKey: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (apiKey.trim()) {
    headers['X-API-Key'] = apiKey.trim();
  }
  return headers;
}

function buildGithubHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export async function checkBackendHealth(settings: BackendSettings): Promise<BackendHealth> {
  if (settings.mode === 'github-actions') {
    return checkGitHubActionsHealth(settings);
  }

  const baseUrl = settings.apiUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Chưa cấu hình địa chỉ Backend API.');
  }

  const controller = new AbortController();
  // Allow up to 65s so Render Free instances can wake up from sleep cleanly
  const timer = setTimeout(() => controller.abort(), 65_000);

  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      headers: buildHeaders(settings.apiKey),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Máy chủ phản hồi mã lỗi HTTP ${res.status}`);
    }
    return (await res.json()) as BackendHealth;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Hết thời gian chờ Backend khởi động (65 giây). Vui lòng thử lại.');
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Không thể kết nối tới ${baseUrl}. Kiểm tra máy chủ Render/Docker đang chạy và bật CORS.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function checkGitHubActionsHealth(settings: BackendSettings): Promise<BackendHealth> {
  const owner = settings.githubOwner.trim();
  const repo = settings.githubRepo.trim();
  const token = settings.githubToken.trim();
  if (!owner || !repo) {
    throw new Error('Vui lòng nhập GitHub Owner và Tên Repo.');
  }
  if (!token) {
    throw new Error('Vui lòng nhập GitHub Personal Access Token để bật chế độ GitHub Actions (16 GB RAM).');
  }

  const headers = buildGithubHeaders(token);
  const [wfRes, branchRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${owner}/${repo}/actions/workflows/remote-compile.yml`, { headers }),
    fetch(`https://api.github.com/repos/${owner}/${repo}/branches/compile-queue`, { headers }),
  ]);

  if (wfRes.status === 401 || wfRes.status === 403) {
    throw new Error('GitHub Token không hợp lệ hoặc thiếu quyền (cần quyền Contents: Read & Write và Actions: Read & Write).');
  }
  if (!wfRes.ok) {
    throw new Error(`Không tìm thấy workflow remote-compile.yml trong ${owner}/${repo} (HTTP ${wfRes.status}).`);
  }
  if (!branchRes.ok) {
    throw new Error(`Không tìm thấy nhánh compile-queue trong ${owner}/${repo} (HTTP ${branchRes.status}).`);
  }

  return {
    status: 'ok',
    ready: true,
    engines: ['xelatex', 'lualatex', 'pdflatex'],
    tools: { latexmk: true, biber: true, bibtex: true },
    texliveVersion: `GitHub Actions Runner (16 GB RAM, 4 vCPU) • ${owner}/${repo}`,
    authRequired: true,
    limits: { maxFiles: 200, maxTotalMb: 50, timeoutSec: 120 },
    uptimeSec: 0,
  };
}

export async function compileProjectRemote(
  settings: BackendSettings,
  project: Project,
  onStatus?: (message: string) => void,
): Promise<CompileResponse> {
  if (settings.mode === 'github-actions') {
    return compileViaGitHubActions(settings, project, onStatus);
  }

  const baseUrl = settings.apiUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Vui lòng cấu hình địa chỉ Backend Docker TeX Live trong mục Cài đặt.');
  }

  onStatus?.('Đang biên dịch trên Backend Docker (nếu Render vừa ngủ, lần đầu cần ~30–50s đánh thức)...');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/compile`, {
      method: 'POST',
      headers: buildHeaders(settings.apiKey, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        mainFile: project.mainFile,
        engine: project.engine,
        files: project.files.map((f) => ({
          path: f.path,
          content: f.content,
          encoding: f.encoding,
        })),
      }),
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        `Không thể kết nối tới Backend (${baseUrl}). Bạn có thể thử lại sau vài giây hoặc chuyển sang chế độ dự phòng GitHub Actions (16 GB RAM).`,
      );
    }
    throw err;
  }

  const data = (await response.json().catch(() => null)) as CompileResponse | null;
  if (!response.ok) {
    throw new Error(data?.error || `Lỗi máy chủ biên dịch (HTTP ${response.status}).`);
  }
  if (!data) {
    throw new Error('Phản hồi từ máy chủ biên dịch không hợp lệ.');
  }
  return data;
}

async function compileViaGitHubActions(
  settings: BackendSettings,
  project: Project,
  onStatus?: (message: string) => void,
): Promise<CompileResponse> {
  const owner = settings.githubOwner.trim();
  const repo = settings.githubRepo.trim();
  const token = settings.githubToken.trim();

  if (!token) {
    throw new Error('Chế độ GitHub Actions yêu cầu nhập GitHub Token trong mục Cài đặt Backend.');
  }

  const headers = buildGithubHeaders(token);
  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  onStatus?.('Đang nén toàn bộ dự án nhiều file (.zip)...');
  const zip = new JSZip();
  for (const file of project.files) {
    if (file.encoding === 'base64') {
      zip.file(file.path, file.content, { base64: true });
    } else {
      zip.file(file.path, file.content);
    }
  }
  const zipBase64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });

  // Step 1: Upload input.zip to compile-queue branch
  onStatus?.('Đang đẩy dự án lên hàng đợi GitHub (compile-queue)...');
  const putRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/jobs/${jobId}/input.zip`,
    {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Queue compile job ${jobId}`,
        content: zipBase64,
        branch: 'compile-queue',
      }),
    },
  );
  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(
      `Không thể tải dự án lên GitHub (${putRes.status}): ${errBody.message || 'Kiểm tra quyền Contents: Write của Token.'}`,
    );
  }

  // Step 2: Trigger remote-compile.yml workflow
  onStatus?.('Đang khởi chạy GitHub Actions Runner (16 GB RAM, 4 vCPU)...');
  const dispatchRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/workflows/remote-compile.yml/dispatches`,
    {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ref: 'main',
        inputs: {
          job_id: jobId,
          engine: project.engine,
          main_file: project.mainFile,
        },
      }),
    },
  );
  if (!dispatchRes.ok) {
    const errBody = await dispatchRes.json().catch(() => ({}));
    throw new Error(
      `Không thể kích hoạt GitHub Actions (${dispatchRes.status}): ${errBody.message || 'Kiểm tra quyền Actions: Write của Token.'}`,
    );
  }

  // Step 3: Poll workflow run until completed (max 3.5 minutes)
  const deadline = Date.now() + 210_000;
  let matchedRunId: number | null = null;
  let conclusion: string | null = null;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));

    if (!matchedRunId) {
      const runsRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/actions/workflows/remote-compile.yml/runs?per_page=10`,
        { headers, cache: 'no-store' },
      );
      if (runsRes.ok) {
        const runsData = await runsRes.json();
        const found = (runsData.workflow_runs || []).find(
          (run: { name?: string; display_title?: string }) =>
            (run.name || '').includes(jobId) || (run.display_title || '').includes(jobId),
        );
        if (found) {
          matchedRunId = found.id;
          if (found.status === 'completed') {
            conclusion = found.conclusion;
            break;
          }
          onStatus?.(
            found.status === 'in_progress'
              ? 'GitHub Actions đang biên dịch trên TeX Live (16 GB RAM)...'
              : 'Đang chờ GitHub Actions runner sẵn sàng...',
          );
        }
      }
    } else {
      const runRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/actions/runs/${matchedRunId}`,
        { headers, cache: 'no-store' },
      );
      if (runRes.ok) {
        const run = await runRes.json();
        if (run.status === 'completed') {
          conclusion = run.conclusion;
          break;
        }
        onStatus?.(
          run.status === 'in_progress'
            ? 'GitHub Actions đang biên dịch trên TeX Live (16 GB RAM)...'
            : 'Đang chờ GitHub Actions runner sẵn sàng...',
        );
      }
    }
  }

  if (!conclusion) {
    throw new Error('Quá thời gian chờ GitHub Actions hoàn tất biên dịch.');
  }

  // Step 4: Download jobs/{jobId}/result.json via Contents API / Git Blobs API (full CORS!)
  onStatus?.('Đang tải file PDF & nhật ký biên dịch từ GitHub...');
  const metaRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/jobs/${jobId}/result.json?ref=compile-queue`,
    { headers, cache: 'no-store' },
  );
  if (!metaRes.ok) {
    throw new Error(
      `GitHub Actions kết thúc (${conclusion}) nhưng không tìm thấy file kết quả (HTTP ${metaRes.status}).`,
    );
  }
  const meta = await metaRes.json();

  let jsonText = '';
  if (meta.content && meta.encoding === 'base64') {
    jsonText = decodeBase64Utf8(meta.content);
  } else if (meta.sha) {
    // Files > 1MB are fetched via Git Blobs API (supports up to 100MB with full CORS)
    const blobRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/blobs/${meta.sha}`,
      { headers, cache: 'no-store' },
    );
    if (!blobRes.ok) {
      throw new Error(`Không thể tải blob kết quả từ GitHub (HTTP ${blobRes.status}).`);
    }
    const blob = await blobRes.json();
    jsonText = decodeBase64Utf8(blob.content);
  } else {
    throw new Error('Định dạng dữ liệu trả về từ GitHub không hợp lệ.');
  }

  return JSON.parse(jsonText) as CompileResponse;
}
