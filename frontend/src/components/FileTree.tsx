import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crown,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Archive,
  Pencil,
  Trash2,
  Upload,
  BookOpen,
} from 'lucide-react';
import { ProjectFile, TreeNode } from '../types/project';
import { buildFileTree, getExtension, isImageFile } from '../lib/fileUtils';

interface FileTreeProps {
  files: ProjectFile[];
  activeFilePath: string | null;
  mainFile: string;
  onSelectFile: (path: string) => void;
  onCreateFile: (initialPath: string) => void;
  onCreateFolder: (folderPath: string) => void;
  onRenameFile: (oldPath: string, newPath: string) => void;
  onDeletePath: (targetPath: string, isFolder: boolean) => void;
  onSetMainFile: (path: string) => void;
  onUploadFiles: (fileList: File[], targetFolder?: string) => void;
  onImportZip: (zipFile: File) => void;
}

function FileIcon({ path }: { path: string }) {
  const ext = getExtension(path);
  if (ext === 'tex') return <FileCode2 size={15} className="icon-tex" />;
  if (ext === 'bib') return <BookOpen size={15} className="icon-bib" />;
  if (ext === 'sty' || ext === 'cls') return <FileCode2 size={15} className="icon-sty" />;
  if (isImageFile(path)) return <FileImage size={15} className="icon-img" />;
  return <FileText size={15} className="icon-muted" />;
}

export const FileTree: React.FC<FileTreeProps> = ({
  files,
  activeFilePath,
  mainFile,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameFile,
  onDeletePath,
  onSetMainFile,
  onUploadFiles,
  onImportZip,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    chapters: true,
    styles: true,
    sections: true,
    images: true,
  });
  const [creatingMode, setCreatingMode] = useState<{ type: 'file' | 'folder'; prefix: string } | null>(null);
  const [draftName, setDraftName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const tree = buildFileTree(files);

  const toggleFolder = (folderPath: string) => {
    setExpanded((prev) => ({ ...prev, [folderPath]: !(prev[folderPath] ?? true) }));
  };

  const openCreatePrompt = (type: 'file' | 'folder', prefix = '') => {
    setCreatingMode({ type, prefix });
    setDraftName(type === 'file' ? (prefix ? `${prefix}/moi.tex` : 'moi.tex') : prefix ? `${prefix}/thu_muc` : 'images');
    if (prefix) {
      setExpanded((prev) => ({ ...prev, [prefix]: true }));
    }
  };

  const commitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatingMode || !draftName.trim()) {
      setCreatingMode(null);
      return;
    }
    if (creatingMode.type === 'file') {
      onCreateFile(draftName.trim());
    } else {
      onCreateFolder(draftName.trim());
    }
    setCreatingMode(null);
    setDraftName('');
  };

  const commitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (renamingPath && renameDraft.trim() && renameDraft.trim() !== renamingPath) {
      onRenameFile(renamingPath, renameDraft.trim());
    }
    setRenamingPath(null);
    setRenameDraft('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length === 0) return;

    if (dropped.length === 1 && dropped[0].name.toLowerCase().endsWith('.zip')) {
      onImportZip(dropped[0]);
      return;
    }
    onUploadFiles(dropped);
  };

  const renderNodes = (nodes: TreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const paddingLeft = 10 + depth * 14;

      if (node.type === 'folder') {
        const isOpen = expanded[node.path] ?? true;
        return (
          <div key={node.path}>
            <div
              className="tree-row tree-folder"
              style={{ paddingLeft }}
              onClick={() => toggleFolder(node.path)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && toggleFolder(node.path)}
            >
              <span className="tree-chevron">
                {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              {isOpen ? (
                <FolderOpen size={15} className="icon-folder" />
              ) : (
                <Folder size={15} className="icon-folder" />
              )}
              <span className="tree-label" title={node.path}>
                {node.name}
              </span>
              <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  title="Thêm file trong thư mục này"
                  onClick={() => openCreatePrompt('file', node.path)}
                >
                  <FilePlus2 size={13} />
                </button>
                <button
                  type="button"
                  title="Xóa thư mục"
                  className="danger"
                  onClick={() => onDeletePath(node.path, true)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            {isOpen && node.children && <div>{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const isActive = node.path === activeFilePath;
      const isMain = node.path === mainFile;
      const isTex = node.path.toLowerCase().endsWith('.tex');
      const isRenaming = renamingPath === node.path;

      if (isRenaming) {
        return (
          <form
            key={node.path}
            className="tree-inline-form"
            style={{ paddingLeft }}
            onSubmit={commitRename}
          >
            <input
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => setRenamingPath(null)}
              onKeyDown={(e) => e.key === 'Escape' && setRenamingPath(null)}
            />
          </form>
        );
      }

      return (
        <div
          key={node.path}
          className={`tree-row tree-file ${isActive ? 'active' : ''}`}
          style={{ paddingLeft }}
          onClick={() => onSelectFile(node.path)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectFile(node.path)}
        >
          <FileIcon path={node.path} />
          <span className="tree-label" title={node.path}>
            {node.name}
          </span>
          {isMain && (
            <span className="main-badge" title="File gốc biên dịch (Main .tex)">
              <Crown size={11} />
              Gốc
            </span>
          )}
          <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
            {isTex && !isMain && (
              <button
                type="button"
                title="Đặt làm file gốc biên dịch"
                onClick={() => onSetMainFile(node.path)}
              >
                <Crown size={13} />
              </button>
            )}
            <button
              type="button"
              title="Đổi tên / di chuyển đường dẫn"
              onClick={() => {
                setRenamingPath(node.path);
                setRenameDraft(node.path);
              }}
            >
              <Pencil size={13} />
            </button>
            {files.length > 1 && (
              <button
                type="button"
                title="Xóa file"
                className="danger"
                onClick={() => onDeletePath(node.path, false)}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      );
    });

  return (
    <aside
      className={`sidebar ${isDraggingOver ? 'drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      <div className="pane-header">
        <span className="pane-title">Tệp dự án ({files.length})</span>
        <div className="pane-actions">
          <button
            type="button"
            className="icon-btn"
            title="Tạo file mới"
            onClick={() => openCreatePrompt('file')}
          >
            <FilePlus2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Tạo thư mục mới"
            onClick={() => openCreatePrompt('folder')}
          >
            <FolderPlus size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Tải lên nhiều file / hình ảnh"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Nhập dự án từ file .zip"
            onClick={() => zipInputRef.current?.click()}
          >
            <Archive size={15} />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const selected = Array.from(e.target.files || []);
          if (selected.length > 0) onUploadFiles(selected);
          e.target.value = '';
        }}
      />
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) onImportZip(selected);
          e.target.value = '';
        }}
      />

      {creatingMode && (
        <form className="tree-create-box" onSubmit={commitCreate}>
          <label>
            {creatingMode.type === 'file' ? 'Đường dẫn file mới:' : 'Tên thư mục mới:'}
          </label>
          <input
            autoFocus
            value={draftName}
            placeholder={creatingMode.type === 'file' ? 'chapters/03_ket_luan.tex' : 'images'}
            onChange={(e) => setDraftName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setCreatingMode(null)}
          />
          <div className="tree-create-actions">
            <button type="submit" className="btn-xs primary">
              Tạo
            </button>
            <button type="button" className="btn-xs" onClick={() => setCreatingMode(null)}>
              Hủy
            </button>
          </div>
        </form>
      )}

      <div className="tree-scroll">{renderNodes(tree)}</div>

      <div className="sidebar-footer">
        Kéo thả nhiều file (<code>.tex</code>, <code>.bib</code>, ảnh) hoặc file <code>.zip</code> vào đây để thêm nhanh.
      </div>
    </aside>
  );
};
