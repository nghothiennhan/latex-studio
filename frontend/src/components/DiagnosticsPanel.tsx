import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Copy, Terminal } from 'lucide-react';
import { CompileDiagnostic } from '../types/project';

interface DiagnosticsPanelProps {
  errors: CompileDiagnostic[];
  warnings: CompileDiagnostic[];
  rawLog: string;
  durationMs: number | null;
  lastEngine: string | null;
  onJumpToDiagnostic: (file: string, line: number) => void;
  onNotify: (msg: string) => void;
}

export const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({
  errors,
  warnings,
  rawLog,
  durationMs,
  lastEngine,
  onJumpToDiagnostic,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'parsed' | 'raw'>('parsed');

  const copyRawLog = () => {
    if (!rawLog) return;
    navigator.clipboard?.writeText(rawLog);
    onNotify('Đã sao chép toàn bộ nhật ký biên dịch.');
  };

  const allItems = [...errors, ...warnings];

  return (
    <div className="diag-panel">
      <div className="diag-toolbar">
        <div className="diag-tabs">
          <button
            type="button"
            className={`diag-tab ${subTab === 'parsed' ? 'active' : ''}`}
            onClick={() => setSubTab('parsed')}
          >
            Lỗi & Cảnh báo ({allItems.length})
          </button>
          <button
            type="button"
            className={`diag-tab ${subTab === 'raw' ? 'active' : ''}`}
            onClick={() => setSubTab('raw')}
          >
            <Terminal size={13} />
            Nhật ký latexmk
          </button>
        </div>

        <div className="diag-meta">
          {lastEngine && durationMs !== null && (
            <span className="meta-pill">
              {lastEngine} • {(durationMs / 1000).toFixed(2)}s
            </span>
          )}
          {subTab === 'raw' && rawLog && (
            <button type="button" className="btn-xs" onClick={copyRawLog}>
              <Copy size={12} />
              Sao chép log
            </button>
          )}
        </div>
      </div>

      <div className="diag-body">
        {subTab === 'parsed' ? (
          allItems.length === 0 ? (
            <div className="diag-empty">
              <CheckCircle2 size={28} className="icon-ok" />
              <p>
                {rawLog
                  ? 'Không phát hiện lỗi hay cảnh báo nào trong lần biên dịch gần nhất.'
                  : 'Chưa có dữ liệu biên dịch. Hãy bấm Biên dịch để xem chẩn đoán.'}
              </p>
            </div>
          ) : (
            <div className="diag-list">
              {allItems.map((item, idx) => {
                const canJump = Boolean(item.file && item.line);
                return (
                  <div
                    key={`${item.severity}-${item.file}-${item.line}-${idx}`}
                    className={`diag-item ${item.severity} ${canJump ? 'clickable' : ''}`}
                    onClick={() => {
                      if (item.file && item.line) {
                        onJumpToDiagnostic(item.file, item.line);
                      }
                    }}
                  >
                    <div className="diag-icon">
                      {item.severity === 'error' ? (
                        <AlertCircle size={15} />
                      ) : (
                        <AlertTriangle size={15} />
                      )}
                    </div>
                    <div className="diag-content">
                      <div className="diag-loc">
                        <span className="diag-badge">
                          {item.severity === 'error' ? 'LỖI' : 'CẢNH BÁO'}
                        </span>
                        {item.file && <span className="diag-file">{item.file}</span>}
                        {item.line && <span className="diag-line">Dòng {item.line}</span>}
                        {canJump && <span className="diag-jump">Nhảy tới dòng →</span>}
                      </div>
                      <div className="diag-message">{item.message}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <pre className="raw-log">
            {rawLog || 'Chưa có nhật ký biên dịch nào.'}
          </pre>
        )}
      </div>
    </div>
  );
};
