import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  GitBranch,
  Loader2,
  RefreshCw,
  Server,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { BackendHealth, BackendSettings, CompileMode } from '../types/project';

interface BackendSettingsModalProps {
  settings: BackendSettings;
  health: BackendHealth | null;
  healthError: string | null;
  checkingHealth: boolean;
  onSaveAndCheck: (next: BackendSettings) => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const BackendSettingsModal: React.FC<BackendSettingsModalProps> = ({
  settings,
  health,
  healthError,
  checkingHealth,
  onSaveAndCheck,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'connect' | 'deploy'>('connect');
  const [mode, setMode] = useState<CompileMode>(settings.mode);
  const [apiUrl, setApiUrl] = useState(settings.apiUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [githubOwner, setGithubOwner] = useState(settings.githubOwner);
  const [githubRepo, setGithubRepo] = useState(settings.githubRepo);
  const [githubToken, setGithubToken] = useState(settings.githubToken);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveAndCheck({
      mode,
      apiUrl: apiUrl.trim(),
      apiKey: apiKey.trim(),
      githubOwner: githubOwner.trim(),
      githubRepo: githubRepo.trim(),
      githubToken: githubToken.trim(),
    });
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    onNotify(`Đã sao chép ${label}`);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Server size={18} />
            <h2>Cài đặt Máy chủ Biên dịch LaTeX</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${tab === 'connect' ? 'active' : ''}`}
            onClick={() => setTab('connect')}
          >
            Chọn chế độ & Kết nối
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === 'deploy' ? 'active' : ''}`}
            onClick={() => setTab('deploy')}
          >
            <Cloud size={14} />
            Hướng dẫn tự host / lấy Token
          </button>
        </div>

        {tab === 'connect' ? (
          <form className="modal-body" onSubmit={handleSubmit}>
            <div className="mode-cards">
              <label className={`mode-card ${mode === 'docker' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="compile-mode"
                  checked={mode === 'docker'}
                  onChange={() => setMode('docker')}
                />
                <div>
                  <div className="mode-title">
                    <Zap size={14} />
                    Backend Docker (Render Free — Nhanh)
                  </div>
                  <div className="mode-desc">
                    Biên dịch tức thì ~3–5s, không cần đăng nhập hay token. Gói Render Free (512 MB RAM) ngủ sau 15 phút rảnh, lần đầu thức dậy ~30–50s.
                  </div>
                </div>
              </label>

              <label className={`mode-card ${mode === 'github-actions' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="compile-mode"
                  checked={mode === 'github-actions'}
                  onChange={() => setMode('github-actions')}
                />
                <div>
                  <div className="mode-title">
                    <GitBranch size={14} />
                    GitHub Actions Cloud (16 GB RAM — Dự phòng tài liệu nặng)
                  </div>
                  <div className="mode-desc">
                    Chạy 100% trên GitHub (4 vCPU, 16 GB RAM), chịu được luận văn lớn / TikZ nặng / LuaLaTeX. Mỗi lượt chờ ~30–45s.
                  </div>
                </div>
              </label>
            </div>

            {mode === 'docker' ? (
              <>
                <div className="form-group">
                  <label htmlFor="backend-url">Địa chỉ Backend API URL</label>
                  <input
                    id="backend-url"
                    type="url"
                    placeholder="https://latex-studio-backend-vkuv.onrender.com"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    required
                  />
                  <small>
                    Đã cấu hình sẵn Render Singapore của bạn, hoặc nhập <code>http://localhost:7860</code> nếu chạy Docker cục bộ.
                  </small>
                </div>

                <div className="form-group">
                  <label htmlFor="backend-key">API Key (tùy chọn — bỏ trống nếu Backend công khai)</label>
                  <input
                    id="backend-key"
                    type="password"
                    placeholder="Chỉ điền nếu bạn đặt biến môi trường API_KEY trên server"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-row-2">
                  <div className="form-group">
                    <label htmlFor="gh-owner">GitHub Username</label>
                    <input
                      id="gh-owner"
                      type="text"
                      value={githubOwner}
                      onChange={(e) => setGithubOwner(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="gh-repo">Tên Repository</label>
                    <input
                      id="gh-repo"
                      type="text"
                      value={githubRepo}
                      onChange={(e) => setGithubRepo(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="gh-token">GitHub Personal Access Token (Fine-grained PAT)</label>
                  <input
                    id="gh-token"
                    type="password"
                    placeholder="github_pat_... (chỉ lưu trong trình duyệt của bạn)"
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    required
                  />
                  <small>
                    Tạo nhanh tại{' '}
                    <a
                      href="https://github.com/settings/personal-access-tokens/new"
                      target="_blank"
                      rel="noreferrer"
                    >
                      GitHub Fine-grained Tokens
                    </a>
                    : chọn riêng repo <code>{githubOwner || 'nghothiennhan'}/{githubRepo || 'latex-studio'}</code> và cấp quyền{' '}
                    <strong>Contents: Read and write</strong> + <strong>Actions: Read and write</strong>.
                  </small>
                </div>
              </>
            )}

            <div className={`health-box ${health?.ready ? 'ok' : healthError ? 'err' : 'neutral'}`}>
              {checkingHealth ? (
                <div className="health-line">
                  <Loader2 size={16} className="spin" />
                  <span>
                    {mode === 'docker'
                      ? 'Đang kiểm tra kết nối (nếu Render vừa ngủ sẽ cần ~30–50s để khởi động)...'
                      : 'Đang xác minh quyền GitHub Token & workflow...'}
                  </span>
                </div>
              ) : health ? (
                <>
                  <div className="health-line">
                    <CheckCircle2 size={16} />
                    <strong>
                      {health.ready
                        ? 'Đã kết nối sẵn sàng biên dịch!'
                        : 'Kết nối được API nhưng máy chủ chưa cài TeX Live.'}
                    </strong>
                  </div>
                  <div className="health-details">
                    <div>
                      Trình biên dịch: <code>{health.engines.join(', ') || 'không có'}</code>
                    </div>
                    <div>
                      Môi trường: <code>{health.texliveVersion}</code>
                    </div>
                    <div>
                      Giới hạn: tối đa {health.limits.maxFiles} file / {health.limits.maxTotalMb} MB /{' '}
                      {health.limits.timeoutSec}s
                    </div>
                  </div>
                </>
              ) : healthError ? (
                <div className="health-line">
                  <XCircle size={16} />
                  <span>{healthError}</span>
                </div>
              ) : (
                <div className="health-line">
                  <span>Nhấn “Lưu & Kiểm tra kết nối” để xác nhận máy chủ TeX Live.</span>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Đóng
              </button>
              <button type="submit" className="btn-primary" disabled={checkingHealth}>
                <RefreshCw size={14} className={checkingHealth ? 'spin' : ''} />
                Lưu & Kiểm tra kết nối
              </button>
            </div>
          </form>
        ) : (
          <div className="modal-body deploy-guide">
            <div className="guide-step">
              <h3>Chế độ 1: Render.com Free Docker (Không cần thẻ tín dụng)</h3>
              <ol>
                <li>
                  Đăng nhập <a href="https://dashboard.render.com" target="_blank" rel="noreferrer">dashboard.render.com</a> bằng GitHub → <strong>+ New → Web Service → Existing Image</strong>.
                </li>
                <li>
                  Nhập Image URL đã được GitHub Actions build sẵn:
                  <div className="code-block">
                    <pre>ghcr.io/nghothiennhan/latex-studio-backend:latest</pre>
                    <button
                      type="button"
                      className="copy-code-btn"
                      onClick={() =>
                        copyText('ghcr.io/nghothiennhan/latex-studio-backend:latest', 'Image URL')
                      }
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </li>
                <li>
                  Chọn vùng <strong>Singapore</strong>, gói <strong>Free (512 MB RAM)</strong>, thêm biến môi trường: <code>ALLOWED_ORIGINS=*</code>, <code>MAX_CONCURRENT_COMPILES=1</code>, <code>COMPILE_TIMEOUT_MS=90000</code>, <code>NODE_OPTIONS=--max-old-space-size=160</code>.
                </li>
              </ol>
            </div>

            <div className="guide-step">
              <h3>Chế độ 2: GitHub Actions (16 GB RAM miễn phí — cho tài liệu nặng)</h3>
              <ol>
                <li>
                  Mở{' '}
                  <a
                    href="https://github.com/settings/personal-access-tokens/new"
                    target="_blank"
                    rel="noreferrer"
                  >
                    github.com/settings/personal-access-tokens/new
                  </a>
                  .
                </li>
                <li>
                  Mục <strong>Repository access</strong> → chọn <strong>Only select repositories</strong> → chọn <code>latex-studio</code>.
                </li>
                <li>
                  Mục <strong>Repository permissions</strong> → cấp <strong>Actions: Read and write</strong> và <strong>Contents: Read and write</strong> → bấm <strong>Generate token</strong> rồi dán vào tab <strong>Chọn chế độ & Kết nối</strong>.
                </li>
              </ol>
            </div>

            <div className="guide-step">
              <h3>Chế độ 3: Tự chạy bằng Docker trên máy cá nhân / VPS</h3>
              <div className="code-block">
                <pre>{`git clone https://github.com/nghothiennhan/latex-studio.git
cd latex-studio
docker compose up -d --build`}</pre>
                <button
                  type="button"
                  className="copy-code-btn"
                  onClick={() =>
                    copyText(
                      'git clone https://github.com/nghothiennhan/latex-studio.git\ncd latex-studio\ndocker compose up -d --build',
                      'lệnh Docker Compose',
                    )
                  }
                >
                  <Copy size={13} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
