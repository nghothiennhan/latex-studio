import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  Settings,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { base64ToUint8Array } from '../lib/fileUtils';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
  pdfBase64: string | null;
  isCompiling: boolean;
  compileStatusText: string;
  compileError: string | null;
  partialPdf?: boolean;
  projectName: string;
  backendOnline: boolean | null;
  onCompile: () => void;
  onOpenSettings: () => void;
}

export const PdfPreview: React.FC<PdfPreviewProps> = ({
  pdfBase64,
  isCompiling,
  compileStatusText,
  compileError,
  partialPdf,
  projectName,
  backendOnline,
  onCompile,
  onOpenSettings,
}) => {
  const [scale, setScale] = useState(1.15);
  const [numPages, setNumPages] = useState(0);
  const [renderError, setRenderError] = useState<string | null>(null);
  const pagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function renderPdf() {
      const container = pagesContainerRef.current;
      if (!container) return;
      container.innerHTML = '';
      setRenderError(null);

      if (!pdfBase64) {
        setNumPages(0);
        return;
      }

      try {
        const data = base64ToUint8Array(pdfBase64);
        loadingTask = pdfjsLib.getDocument({ data });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        setNumPages(pdfDoc.numPages);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale });

          const pageWrap = document.createElement('div');
          pageWrap.className = 'pdf-page-wrap';

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;

          ctx.scale(dpr, dpr);
          pageWrap.appendChild(canvas);

          const label = document.createElement('div');
          label.className = 'pdf-page-num';
          label.textContent = `Trang ${pageNum} / ${pdfDoc.numPages}`;
          pageWrap.appendChild(label);

          container.appendChild(pageWrap);

          await page.render({ canvasContext: ctx, viewport }).promise;
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Không thể hiển thị PDF.');
        }
      }
    }

    renderPdf();

    return () => {
      cancelled = true;
      loadingTask?.destroy();
    };
  }, [pdfBase64, scale]);

  const makePdfBlobUrl = (): string | null => {
    if (!pdfBase64) return null;
    const bytes = base64ToUint8Array(pdfBase64);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'application/pdf' });
    return URL.createObjectURL(blob);
  };

  const handleDownload = () => {
    const url = makePdfBlobUrl();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    const safeName = projectName.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, '_');
    a.download = `${safeName || 'output'}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleOpenNewTab = () => {
    const url = makePdfBlobUrl();
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="pdf-pane-content">
      <div className="pdf-toolbar">
        <div className="pdf-zoom">
          <button
            type="button"
            className="icon-btn"
            title="Thu nhỏ"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            disabled={!pdfBase64}
          >
            <ZoomOut size={15} />
          </button>
          <span className="zoom-label">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="icon-btn"
            title="Phóng to"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
            disabled={!pdfBase64}
          >
            <ZoomIn size={15} />
          </button>
          {numPages > 0 && <span className="page-count">{numPages} trang</span>}
        </div>
        <div className="pdf-actions">
          <button
            type="button"
            className="icon-btn"
            title="Mở PDF ở tab mới"
            onClick={handleOpenNewTab}
            disabled={!pdfBase64}
          >
            <ExternalLink size={15} />
          </button>
          <button
            type="button"
            className="btn-xs primary"
            onClick={handleDownload}
            disabled={!pdfBase64}
          >
            <Download size={13} />
            Tải PDF
          </button>
        </div>
      </div>

      {compileError && (
        <div className="pdf-alert error">
          <AlertTriangle size={16} />
          <div>
            <strong>Lỗi biên dịch:</strong> {compileError}
          </div>
        </div>
      )}

      {partialPdf && (
        <div className="pdf-alert warning">
          <AlertTriangle size={16} />
          <div>Bản PDF được tạo ra có lỗi biên dịch — kiểm tra tab <strong>Lỗi & Nhật ký</strong> để sửa.</div>
        </div>
      )}

      {renderError && (
        <div className="pdf-alert error">
          <AlertTriangle size={16} />
          <div>Lỗi dựng PDF: {renderError}</div>
        </div>
      )}

      <div className="pdf-canvas-scroll">
        {isCompiling && (
          <div className="pdf-overlay">
            <Loader2 size={24} className="spin" />
            <span>{compileStatusText || 'Đang biên dịch dự án nhiều file trên TeX Live...'}</span>
          </div>
        )}

        {!pdfBase64 && !isCompiling && (
          <div className="pdf-welcome">
            <div className="welcome-icon">
              <FileText size={32} />
            </div>
            <h3>Sẵn sàng biên dịch LaTeX</h3>
            <p>
              Nhấn <strong>Biên dịch</strong> (hoặc phím tắt <code>Ctrl + Enter</code>) để gửi toàn bộ cây thư mục dự án sang máy chủ Docker TeX Live và nhận bản PDF ngay lập tức.
            </p>
            <div className="welcome-actions">
              <button type="button" className="btn-primary" onClick={onCompile}>
                <Play size={15} />
                Biên dịch ngay
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenSettings}>
                <Settings size={15} />
                {backendOnline ? 'Cài đặt Backend' : 'Kết nối Backend Docker'}
              </button>
            </div>
          </div>
        )}

        <div ref={pagesContainerRef} className="pdf-pages" />
      </div>
    </div>
  );
};
