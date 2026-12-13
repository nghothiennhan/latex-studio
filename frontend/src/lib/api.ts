import { BackendHealth, BackendSettings, CompileResponse, Project } from '../types/project';

function buildHeaders(apiKey: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (apiKey.trim()) {
    headers['X-API-Key'] = apiKey.trim();
  }
  return headers;
}

export async function checkBackendHealth(settings: BackendSettings): Promise<BackendHealth> {
  const baseUrl = settings.apiUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Chưa cấu hình địa chỉ Backend API.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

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
      throw new Error('Hết thời gian kết nối tới Backend (10 giây).');
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Không thể kết nối tới ${baseUrl}. Hãy kiểm tra Backend Docker đang chạy và đã bật CORS.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function compileProjectRemote(
  settings: BackendSettings,
  project: Project,
): Promise<CompileResponse> {
  const baseUrl = settings.apiUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Vui lòng cấu hình địa chỉ Backend Docker TeX Live trong mục Cài đặt.');
  }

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
        `Không thể kết nối tới Backend (${baseUrl}). Hãy mở "Cài đặt Backend" để kiểm tra máy chủ Docker TeX Live.`,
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
