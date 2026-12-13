import React, { useState } from 'react';
import { CheckCircle2, Cloud, Copy, Loader2, RefreshCw, Server, X, XCircle } from 'lucide-react';
import { BackendHealth, BackendSettings } from '../types/project';

interface BackendSettingsModalProps {
  settings: BackendSettings;
  health: BackendHealth | null;
  healthError: string | null;
  checkingHealth: boolean;
  onSaveAndCheck: (next: BackendSettings) => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const HF_DOCKERFILE = `FROM ghcr.io/nghothiennhan/latex-studio-backend:latest

ENV PORT=7860
ENV ALLOWED_ORIGINS="*"

EXPOSE 7860`;

const HF_README = `---
title: LaTeX Studio Backend
emoji: 📄
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
---`;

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
  const [apiUrl, setApiUrl] = useState(settings.apiUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveAndCheck({ apiUrl: apiUrl.trim(), apiKey: apiKey.trim() });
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
            <h2>Cài đặt Backend Docker TeX Live</h2>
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
            Kết nối API
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === 'deploy' ? 'active' : ''}`}
            onClick={() => setTab('deploy')}
          >
            <Cloud size={14} />
            Triển khai Backend miễn phí (3 phút)
          </button>
        </div>

        {tab === 'connect' ? (
          <form className="modal-body" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="backend-url">Địa chỉ Backend API URL</label>
              <input
                id="backend-url"
                type="url"
                placeholder="https://nghothiennhan-latex-backend.hf.space"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                required
              />
              <small>
                Ví dụ: <code>https://&lt;ten-space&gt;.hf.space</code> (Hugging Face Spaces) hoặc{' '}
                <code>http://localhost:7860</code> (Docker trên máy).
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

            <div className={`health-box ${health?.ready ? 'ok' : healthError ? 'err' : 'neutral'}`}>
              {checkingHealth ? (
                <div className="health-line">
                  <Loader2 size={16} className="spin" />
                  <span>Đang kiểm tra kết nối tới máy chủ biên dịch...</span>
                </div>
              ) : health ? (
                <>
                  <div className="health-line">
                    <CheckCircle2 size={16} />
                    <strong>
                      {health.ready
                        ? 'Đã kết nối máy chủ TeX Live!'
                        : 'Kết nối được API nhưng máy chủ chưa cài TeX Live.'}
                    </strong>
                  </div>
                  <div className="health-details">
                    <div>
                      Trình biên dịch: <code>{health.engines.join(', ') || 'không có'}</code>
                    </div>
                    <div>
                      Phiên bản: <code>{health.texliveVersion}</code>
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
              <h3>Cách 1: Hugging Face Spaces (Miễn phí 16 GB RAM, 2 vCPU — Khuyên dùng)</h3>
              <ol>
                <li>
                  Truy cập{' '}
                  <a href="https://huggingface.co/new-space" target="_blank" rel="noreferrer">
                    huggingface.co/new-space
                  </a>
                  , chọn <strong>Space SDK: Docker (Blank)</strong>, chọn gói <strong>CPU Basic (Free)</strong>.
                </li>
                <li>
                  Trong tab <strong>Files</strong> của Space, tạo hoặc cập nhật <code>README.md</code> với phần đầu:
                  <div className="code-block">
                    <pre>{HF_README}</pre>
                    <button
                      type="button"
                      className="copy-code-btn"
                      onClick={() => copyText(HF_README, 'README.md')}
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </li>
                <li>
                  Tạo file <code>Dockerfile</code> dùng trực tiếp image đã được GitHub Actions build sẵn:
                  <div className="code-block">
                    <pre>{HF_DOCKERFILE}</pre>
                    <button
                      type="button"
                      className="copy-code-btn"
                      onClick={() => copyText(HF_DOCKERFILE, 'Dockerfile')}
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </li>
                <li>
                  Khi Space báo <strong>Running</strong>, dán URL{' '}
                  <code>https://&lt;user&gt;-&lt;space&gt;.hf.space</code> vào tab <strong>Kết nối API</strong> bên cạnh
                  (hoặc đặt GitHub Actions Variable <code>BACKEND_API_URL</code> trong repo để tự kết nối cho mọi người dùng).
                </li>
              </ol>
            </div>

            <div className="guide-step">
              <h3>Cách 2: Chạy bằng Docker trên máy cá nhân / VPS</h3>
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
