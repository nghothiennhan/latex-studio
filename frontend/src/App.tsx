import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ChevronDown,
  FileText,
  FolderKanban,
  Loader2,
  Moon,
  Play,
  Server,
  Sun,
  Terminal,
} from 'lucide-react';
import {
  BackendHealth,
  BackendSettings,
  CompileDiagnostic,
  Engine,
  Project,
} from './types/project';
import {
  PROJECT_TEMPLATES,
  ProjectTemplate,
  createProjectFromTemplate,
} from './data/templates';
import {
  deleteProjectById,
  loadActiveProjectId,
  loadAllProjects,
  loadBackendSettings,
  loadTheme,
  saveActiveProjectId,
  saveBackendSettings,
  saveProject,
  saveTheme,
} from './lib/storage';
import {
  exportProjectAsZip,
  importZipFile,
  normalizeFilePath,
  readBrowserFiles,
} from './lib/fileUtils';
import { checkBackendHealth, compileProjectRemote } from './lib/api';
import { FileTree } from './components/FileTree';
import { LatexEditor } from './components/LatexEditor';
import { PdfPreview } from './components/PdfPreview';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { BackendSettingsModal } from './components/BackendSettingsModal';
import { ProjectModal } from './components/ProjectModal';

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());

  // Layout widths
  const [sidebarWidth, setSidebarWidth] = useState(255);
  const [previewWidth, setPreviewWidth] = useState(500);
  const [rightTab, setRightTab] = useState<'pdf' | 'logs'>('pdf');

  // Backend & compile state
  const [backendSettings, setBackendSettings] = useState<BackendSettings>(() => loadBackendSettings());
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [isCompiling, setIsCompiling] = useState(false);
  const [compileStatusText, setCompileStatusText] = useState('');
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [partialPdf, setPartialPdf] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [errors, setErrors] = useState<CompileDiagnostic[]>([]);
  const [warnings, setWarnings] = useState<CompileDiagnostic[]>([]);
  const [rawLog, setRawLog] = useState('');
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [lastEngine, setLastEngine] = useState<Engine | null>(null);

  // Modals & UI feedback
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [jumpRequest, setJumpRequest] = useState<{ file: string; line: number; seq: number } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;
  const activeProjectRef = useRef<Project | null>(activeProject);
  activeProjectRef.current = activeProject;
  const backendSettingsRef = useRef<BackendSettings>(backendSettings);
  backendSettingsRef.current = backendSettings;
  const isCompilingRef = useRef(isCompiling);
  isCompilingRef.current = isCompiling;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  // Initial load from IndexedDB
  useEffect(() => {
    let mounted = true;
    async function init() {
      const stored = await loadAllProjects();
      if (!mounted) return;

      let initialList = stored;
      if (initialList.length === 0) {
        const starter = createProjectFromTemplate(PROJECT_TEMPLATES[0]);
        await saveProject(starter);
        initialList = [starter];
      }

      const savedActiveId = loadActiveProjectId();
      const chosen = initialList.find((p) => p.id === savedActiveId) || initialList[0];

      setProjects(initialList);
      setActiveProjectId(chosen.id);
      setOpenTabs([chosen.mainFile]);
      setActiveFilePath(chosen.mainFile);
    }
    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Probe backend health on mount
  const probeHealth = useCallback(async (settings: BackendSettings) => {
    setCheckingHealth(true);
    setHealthError(null);
    try {
      const info = await checkBackendHealth(settings);
      setHealth(info);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Không thể kết nối Backend.');
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    probeHealth(backendSettings);
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist active project changes (debounced)
  const updateActiveProject = useCallback(
    (updater: (proj: Project) => Project) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          const updated = { ...updater(p), updatedAt: Date.now() };
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            saveProject(updated).catch(() => {});
          }, 250);
          return updated;
        }),
      );
    },
    [activeProjectId],
  );

  const selectProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    setActiveProjectId(target.id);
    saveActiveProjectId(target.id);
    setOpenTabs([target.mainFile]);
    setActiveFilePath(target.mainFile);
    setPdfBase64(null);
    setPartialPdf(false);
    setCompileError(null);
    setErrors([]);
    setWarnings([]);
    setRawLog('');
    setLastDurationMs(null);
  };

  const handleCreateFromTemplate = async (tpl: ProjectTemplate, customName: string) => {
    const created = createProjectFromTemplate(tpl, customName);
    await saveProject(created);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    saveActiveProjectId(created.id);
    setOpenTabs([created.mainFile]);
    setActiveFilePath(created.mainFile);
    setPdfBase64(null);
    setCompileError(null);
    setErrors([]);
    setWarnings([]);
    setRawLog('');
    notify(`Đã tạo dự án mới: ${created.name}`);
  };

  const handleDeleteProject = async (id: string) => {
    if (projects.length <= 1) return;
    await deleteProjectById(id);
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (id === activeProjectId && remaining[0]) {
      setActiveProjectId(remaining[0].id);
      saveActiveProjectId(remaining[0].id);
      setOpenTabs([remaining[0].mainFile]);
      setActiveFilePath(remaining[0].mainFile);
    }
    notify('Đã xóa dự án.');
  };

  // File operations
  const openFile = useCallback((filePath: string) => {
    setActiveFilePath(filePath);
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
  }, []);

  const closeTab = (filePath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== filePath);
      if (activeFilePath === filePath) {
        setActiveFilePath(next[next.length - 1] || null);
      }
      return next;
    });
  };

  const handleCreateFile = (rawPath: string) => {
    if (!activeProject) return;
    try {
      const safePath = normalizeFilePath(rawPath);
      if (activeProject.files.some((f) => f.path === safePath)) {
        notify(`File "${safePath}" đã tồn tại.`);
        openFile(safePath);
        return;
      }
      const initialContent = safePath.endsWith('.tex')
        ? `% ${safePath}\n`
        : '';
      updateActiveProject((proj) => ({
        ...proj,
        files: [
          ...proj.files,
          { path: safePath, content: initialContent, encoding: 'utf8', updatedAt: Date.now() },
        ],
      }));
      openFile(safePath);
      notify(`Đã tạo tệp ${safePath}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Đường dẫn không hợp lệ.');
    }
  };

  const handleCreateFolder = (rawFolder: string) => {
    try {
      const folder = normalizeFilePath(rawFolder);
      handleCreateFile(`${folder}/ghichu.tex`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Tên thư mục không hợp lệ.');
    }
  };

  const handleRenameFile = (oldPath: string, rawNewPath: string) => {
    if (!activeProject) return;
    try {
      const newPath = normalizeFilePath(rawNewPath);
      if (newPath === oldPath) return;
      if (activeProject.files.some((f) => f.path === newPath)) {
        notify(`Đường dẫn "${newPath}" đã tồn tại.`);
        return;
      }
      updateActiveProject((proj) => ({
        ...proj,
        mainFile: proj.mainFile === oldPath ? newPath : proj.mainFile,
        files: proj.files.map((f) => (f.path === oldPath ? { ...f, path: newPath } : f)),
      }));
      setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newPath : t)));
      if (activeFilePath === oldPath) setActiveFilePath(newPath);
      notify(`Đã đổi tên thành ${newPath}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Tên tệp mới không hợp lệ.');
    }
  };

  const handleDeletePath = (targetPath: string, isFolder: boolean) => {
    if (!activeProject) return;
    const prefix = `${targetPath}/`;
    const remaining = activeProject.files.filter((f) =>
      isFolder ? f.path !== targetPath && !f.path.startsWith(prefix) : f.path !== targetPath,
    );
    if (remaining.length === 0) {
      notify('Không thể xóa hết toàn bộ tệp trong dự án.');
      return;
    }

    const nextMain = remaining.some((f) => f.path === activeProject.mainFile)
      ? activeProject.mainFile
      : remaining.find((f) => f.path.endsWith('.tex'))?.path || remaining[0].path;

    updateActiveProject((proj) => ({
      ...proj,
      mainFile: nextMain,
      files: remaining,
    }));

    setOpenTabs((prev) => {
      const filtered = prev.filter((p) =>
        isFolder ? p !== targetPath && !p.startsWith(prefix) : p !== targetPath,
      );
      return filtered.length > 0 ? filtered : [nextMain];
    });

    if (
      activeFilePath &&
      (isFolder ? activeFilePath === targetPath || activeFilePath.startsWith(prefix) : activeFilePath === targetPath)
    ) {
      setActiveFilePath(nextMain);
    }
    notify(isFolder ? `Đã xóa thư mục ${targetPath}` : `Đã xóa tệp ${targetPath}`);
  };

  const handleSetMainFile = (filePath: string) => {
    updateActiveProject((proj) => ({ ...proj, mainFile: filePath }));
    notify(`Đã đặt "${filePath}" làm file gốc biên dịch.`);
  };

  const handleUploadFiles = async (fileList: File[], targetFolder = '') => {
    try {
      const uploaded = await readBrowserFiles(fileList, targetFolder);
      if (uploaded.length === 0) return;

      updateActiveProject((proj) => {
        const map = new Map(proj.files.map((f) => [f.path, f]));
        for (const item of uploaded) {
          map.set(item.path, item);
        }
        return { ...proj, files: Array.from(map.values()) };
      });
      openFile(uploaded[0].path);
      notify(`Đã tải lên ${uploaded.length} tệp vào dự án.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi đọc tệp tải lên.');
    }
  };

  const handleImportZip = async (zipFile: File) => {
    try {
      const imported = await importZipFile(zipFile);
      const now = Date.now();
      const newProject: Project = {
        id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: imported.name,
        mainFile: imported.mainFile,
        engine: 'xelatex',
        files: imported.files,
        updatedAt: now,
      };
      await saveProject(newProject);
      setProjects((prev) => [newProject, ...prev]);
      setActiveProjectId(newProject.id);
      saveActiveProjectId(newProject.id);
      setOpenTabs([newProject.mainFile]);
      setActiveFilePath(newProject.mainFile);
      setPdfBase64(null);
      notify(`Đã nhập dự án "${newProject.name}" (${newProject.files.length} tệp).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể nhập file .zip.');
    }
  };

  const handleChangeContent = useCallback(
    (filePath: string, newContent: string) => {
      updateActiveProject((proj) => ({
        ...proj,
        files: proj.files.map((f) =>
          f.path === filePath ? { ...f, content: newContent, updatedAt: Date.now() } : f,
        ),
      }));
    },
    [updateActiveProject],
  );

  // Compile handler
  const handleCompile = useCallback(async () => {
    const project = activeProjectRef.current;
    if (!project || isCompilingRef.current) return;

    setIsCompiling(true);
    setCompileStatusText('');
    setCompileError(null);

    try {
      const res = await compileProjectRemote(
        backendSettingsRef.current,
        project,
        (status) => setCompileStatusText(status),
      );
      setErrors(res.errors || []);
      setWarnings(res.warnings || []);
      setRawLog(res.rawLog || '');
      setLastDurationMs(res.durationMs);
      setLastEngine(res.engine);
      setPartialPdf(Boolean(res.partialPdf));

      if (res.pdfBase64) {
        setPdfBase64(res.pdfBase64);
        setRightTab('pdf');
      } else {
        setRightTab('logs');
      }

      if (res.success) {
        notify(`Biên dịch thành công (${res.engine}) trong ${(res.durationMs / 1000).toFixed(2)}s`);
      } else {
        setCompileError(
          res.errors?.[0]?.message ||
            'Quá trình biên dịch có lỗi. Kiểm tra chi tiết tại tab Lỗi & Nhật ký.',
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ biên dịch.';
      setCompileError(message);
      notify(message);
    } finally {
      setIsCompiling(false);
    }
  }, [notify]);

  const handleJumpToDiagnostic = (file: string, line: number) => {
    if (!activeProject) return;
    const matched =
      activeProject.files.find((f) => f.path === file) ||
      activeProject.files.find((f) => f.path.endsWith(`/${file}`));
    if (!matched) {
      notify(`Không tìm thấy tệp "${file}" trong dự án.`);
      return;
    }
    openFile(matched.path);
    setJumpRequest((prev) => ({ file: matched.path, line, seq: (prev?.seq || 0) + 1 }));
  };

  // Resizer handlers
  const startResize = (which: 'sidebar' | 'preview') => (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startSidebar = sidebarWidth;
    const startPreview = previewWidth;

    const onMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      if (which === 'sidebar') {
        setSidebarWidth(Math.min(420, Math.max(190, startSidebar + dx)));
      } else {
        setPreviewWidth(Math.min(900, Math.max(320, startPreview - dx)));
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSaveBackend = async (next: BackendSettings) => {
    setBackendSettings(next);
    saveBackendSettings(next);
    await probeHealth(next);
  };

  if (!activeProject) {
    return (
      <div className="app-loading">
        <Loader2 size={28} className="spin" />
        <span>Đang tải không gian làm việc LaTeX Studio...</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <span className="brand-mark">TₑX</span>
            <span className="brand-name">LaTeX Studio</span>
          </div>

          <button
            type="button"
            className="project-switcher"
            onClick={() => setShowProjectModal(true)}
            title="Chuyển đổi hoặc tạo dự án mới"
          >
            <FolderKanban size={15} />
            <span className="project-switcher-name">{activeProject.name}</span>
            <ChevronDown size={14} />
          </button>
        </div>

        <div className="topbar-center">
          <div className="engine-group" title="Chọn trình biên dịch LaTeX">
            {(['xelatex', 'lualatex', 'pdflatex'] as Engine[]).map((eng) => (
              <button
                key={eng}
                type="button"
                className={`engine-pill ${activeProject.engine === eng ? 'active' : ''}`}
                onClick={() => updateActiveProject((p) => ({ ...p, engine: eng }))}
              >
                {eng === 'xelatex' ? 'XeLaTeX' : eng === 'lualatex' ? 'LuaLaTeX' : 'pdfLaTeX'}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn-compile"
            onClick={handleCompile}
            disabled={isCompiling}
            title="Biên dịch toàn bộ dự án (Ctrl + Enter)"
          >
            {isCompiling ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
            <span>{isCompiling ? 'Đang biên dịch...' : 'Biên dịch'}</span>
            {lastDurationMs !== null && !isCompiling && (
              <span className="compile-time">{(lastDurationMs / 1000).toFixed(1)}s</span>
            )}
          </button>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="topbar-btn"
            onClick={() => exportProjectAsZip(activeProject)}
            title="Tải xuống toàn bộ dự án (.zip)"
          >
            <Archive size={15} />
            <span className="hide-sm">Xuất .zip</span>
          </button>

          <button
            type="button"
            className="topbar-btn backend-btn"
            onClick={() => setShowSettingsModal(true)}
            title="Cài đặt kết nối Backend Docker TeX Live"
          >
            <span
              className={`status-dot ${
                checkingHealth ? 'pending' : health?.ready ? 'online' : 'offline'
              }`}
            />
            <Server size={15} />
            <span className="hide-sm">
              {backendSettings.mode === 'github-actions'
                ? health?.ready
                  ? 'Actions 16GB'
                  : 'Cài đặt Actions'
                : health?.ready
                  ? 'Render OK'
                  : checkingHealth
                    ? 'Đang đánh thức...'
                    : 'Cài đặt Backend'}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <main className="workspace">
        <div style={{ width: sidebarWidth, flexShrink: 0 }} className="pane-slot">
          <FileTree
            files={activeProject.files}
            activeFilePath={activeFilePath}
            mainFile={activeProject.mainFile}
            onSelectFile={openFile}
            onCreateFile={handleCreateFile}
            onCreateFolder={handleCreateFolder}
            onRenameFile={handleRenameFile}
            onDeletePath={handleDeletePath}
            onSetMainFile={handleSetMainFile}
            onUploadFiles={handleUploadFiles}
            onImportZip={handleImportZip}
          />
        </div>

        <div className="resizer" onMouseDown={startResize('sidebar')} />

        <div className="pane-slot editor-slot">
          <LatexEditor
            files={activeProject.files}
            openTabs={openTabs}
            activeFilePath={activeFilePath}
            theme={theme}
            jumpRequest={jumpRequest}
            onSelectTab={setActiveFilePath}
            onCloseTab={closeTab}
            onChangeContent={handleChangeContent}
            onCompileShortcut={handleCompile}
            onNotify={notify}
          />
        </div>

        <div className="resizer" onMouseDown={startResize('preview')} />

        <section style={{ width: previewWidth, flexShrink: 0 }} className="preview-pane">
          <div className="pane-header preview-tabs-header">
            <div className="preview-tabs">
              <button
                type="button"
                className={`preview-tab ${rightTab === 'pdf' ? 'active' : ''}`}
                onClick={() => setRightTab('pdf')}
              >
                <FileText size={14} />
                Xem PDF
              </button>
              <button
                type="button"
                className={`preview-tab ${rightTab === 'logs' ? 'active' : ''}`}
                onClick={() => setRightTab('logs')}
              >
                <Terminal size={14} />
                Lỗi & Nhật ký
                {errors.length > 0 && (
                  <span className="count-pill error">
                    <AlertCircle size={11} />
                    {errors.length}
                  </span>
                )}
                {warnings.length > 0 && (
                  <span className="count-pill warn">
                    <AlertTriangle size={11} />
                    {warnings.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {rightTab === 'pdf' ? (
            <PdfPreview
              pdfBase64={pdfBase64}
              isCompiling={isCompiling}
              compileStatusText={compileStatusText}
              compileError={compileError}
              partialPdf={partialPdf}
              projectName={activeProject.name}
              backendOnline={health ? health.ready : null}
              onCompile={handleCompile}
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          ) : (
            <DiagnosticsPanel
              errors={errors}
              warnings={warnings}
              rawLog={rawLog}
              durationMs={lastDurationMs}
              lastEngine={lastEngine}
              onJumpToDiagnostic={handleJumpToDiagnostic}
              onNotify={notify}
            />
          )}
        </section>
      </main>

      {showSettingsModal && (
        <BackendSettingsModal
          settings={backendSettings}
          health={health}
          healthError={healthError}
          checkingHealth={checkingHealth}
          onSaveAndCheck={handleSaveBackend}
          onClose={() => setShowSettingsModal(false)}
          onNotify={notify}
        />
      )}

      {showProjectModal && (
        <ProjectModal
          projects={projects}
          activeProjectId={activeProject.id}
          onSelectProject={selectProject}
          onCreateFromTemplate={handleCreateFromTemplate}
          onDeleteProject={handleDeleteProject}
          onClose={() => setShowProjectModal(false)}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
