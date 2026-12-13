import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { StreamLanguage } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { oneDark } from '@codemirror/theme-one-dark';
import { Copy, FileCode2, Image as ImageIcon, Plus, X } from 'lucide-react';
import { ProjectFile } from '../types/project';
import { getImageMimeType, isImageFile } from '../lib/fileUtils';

interface LatexEditorProps {
  files: ProjectFile[];
  openTabs: string[];
  activeFilePath: string | null;
  theme: 'dark' | 'light';
  jumpRequest: { file: string; line: number; seq: number } | null;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChangeContent: (path: string, newContent: string) => void;
  onCompileShortcut: () => void;
  onNotify: (msg: string) => void;
}

const SNIPPETS: Array<{ label: string; code: string }> = [
  { label: '\\input', code: '\\input{chapters/ten_file.tex}\n' },
  {
    label: 'Phương trình',
    code: '\\begin{equation}\n  E = mc^2\n\\end{equation}\n',
  },
  {
    label: 'Hình ảnh',
    code: '\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.75\\textwidth]{images/hinh.png}\n  \\caption{Chú thích hình}\n\\end{figure}\n',
  },
  {
    label: 'Bảng',
    code: '\\begin{table}[h]\n  \\centering\n  \\caption{Tiêu đề bảng}\n  \\begin{tabular}{ll}\n    \\toprule\n    Cột 1 & Cột 2 \\\\\n    \\midrule\n    Giá trị 1 & Giá trị 2 \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n',
  },
  {
    label: 'TikZ',
    code: '\\begin{tikzpicture}\n  \\draw[->, thick] (0,0) -- (4,0) node[right] {$x$};\n  \\draw[->, thick] (0,0) -- (0,3) node[above] {$y$};\n\\end{tikzpicture}\n',
  },
];

export const LatexEditor: React.FC<LatexEditorProps> = ({
  files,
  openTabs,
  activeFilePath,
  theme,
  jumpRequest,
  onSelectTab,
  onCloseTab,
  onChangeContent,
  onCompileShortcut,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChangeContent);
  const onCompileRef = useRef(onCompileShortcut);
  onChangeRef.current = onChangeContent;
  onCompileRef.current = onCompileShortcut;

  const activeFile = files.find((f) => f.path === activeFilePath) || null;
  const isBinary = activeFile?.encoding === 'base64';

  // Mount / rebuild CodeMirror when switching active text file or theme
  useEffect(() => {
    if (!containerRef.current || !activeFile || activeFile.encoding === 'base64') {
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
      }
      return;
    }

    const filePath = activeFile.path;

    const compileKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          onCompileRef.current();
          return true;
        },
      },
      {
        key: 'Mod-s',
        run: () => {
          onCompileRef.current();
          return true;
        },
      },
    ]);

    const extensions = [
      basicSetup,
      StreamLanguage.define(stex),
      EditorView.lineWrapping,
      compileKeymap,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(filePath, update.state.doc.toString());
        }
      }),
    ];

    if (theme === 'dark') {
      extensions.push(oneDark);
    }

    const state = EditorState.create({
      doc: activeFile.content,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally recreate only on file switch or theme change to keep cursor intact while typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile?.path, activeFile?.encoding, theme]);

  // Keep editor doc synced if content was replaced externally (e.g., template/zip reload)
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeFile || activeFile.encoding === 'base64') return;
    const currentText = view.state.doc.toString();
    if (currentText !== activeFile.content) {
      view.dispatch({
        changes: { from: 0, to: currentText.length, insert: activeFile.content },
      });
    }
  }, [activeFile?.content, activeFile?.encoding]);

  // Jump to line when clicking an error/warning
  useEffect(() => {
    if (!jumpRequest || !activeFile || jumpRequest.file !== activeFile.path) return;
    const view = viewRef.current;
    if (!view) return;
    const safeLine = Math.max(1, Math.min(jumpRequest.line, view.state.doc.lines));
    const lineInfo = view.state.doc.line(safeLine);
    view.dispatch({
      selection: { anchor: lineInfo.from, head: lineInfo.to },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpRequest, activeFile]);

  const insertSnippet = (code: string) => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: code },
      selection: { anchor: from + code.length },
    });
    view.focus();
  };

  const copyIncludeGraphics = (filePath: string) => {
    const snippet = `\\includegraphics[width=0.8\\textwidth]{${filePath}}`;
    navigator.clipboard?.writeText(snippet);
    onNotify(`Đã sao chép lệnh chèn ảnh: ${snippet}`);
  };

  return (
    <section className="editor-pane">
      <div className="tabs-bar">
        <div className="tabs-scroll">
          {openTabs.map((tabPath) => {
            const base = tabPath.split('/').pop() || tabPath;
            const isActive = tabPath === activeFilePath;
            return (
              <div
                key={tabPath}
                className={`editor-tab ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTab(tabPath)}
                title={tabPath}
                role="tab"
                aria-selected={isActive}
              >
                <span className="tab-name">{base}</span>
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    className="tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tabPath);
                    }}
                    title="Đóng tab"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {activeFile && !isBinary && (
        <div className="editor-subbar">
          <div className="breadcrumb" title={activeFile.path}>
            <FileCode2 size={13} />
            <span>{activeFile.path}</span>
          </div>
          <div className="snippet-bar">
            {SNIPPETS.map((s) => (
              <button
                key={s.label}
                type="button"
                className="snippet-chip"
                onClick={() => insertSnippet(s.code)}
                title={`Chèn mẫu ${s.label}`}
              >
                <Plus size={11} />
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="editor-body">
        {!activeFile ? (
          <div className="empty-state">
            <FileCode2 size={36} />
            <p>Chọn một tệp từ cây thư mục bên trái để bắt đầu chỉnh sửa.</p>
          </div>
        ) : isBinary ? (
          <div className="binary-preview">
            <div className="binary-card">
              <div className="binary-header">
                <ImageIcon size={18} />
                <strong>{activeFile.path}</strong>
                <span className="badge">Tệp nhị phân (Base64)</span>
              </div>
              {isImageFile(activeFile.path) ? (
                <>
                  <div className="image-stage">
                    <img
                      src={`data:${getImageMimeType(activeFile.path)};base64,${activeFile.content}`}
                      alt={activeFile.path}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => copyIncludeGraphics(activeFile.path)}
                  >
                    <Copy size={14} />
                    Sao chép lệnh \includegraphics
                  </button>
                </>
              ) : (
                <p className="muted">
                  Tệp nhị phân này sẽ được gửi nguyên vẹn kèm dự án khi biên dịch trên máy chủ TeX Live.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div ref={containerRef} className="cm-host" />
        )}
      </div>
    </section>
  );
};
