import React, { useState } from 'react';
import { FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { Project } from '../types/project';
import { PROJECT_TEMPLATES, ProjectTemplate } from '../data/templates';

interface ProjectModalProps {
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateFromTemplate: (template: ProjectTemplate, customName: string) => void;
  onDeleteProject: (id: string) => void;
  onClose: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateFromTemplate,
  onDeleteProject,
  onClose,
}) => {
  const [newName, setNewName] = useState('');
  const [selectedTplId, setSelectedTplId] = useState(PROJECT_TEMPLATES[0].id);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === selectedTplId) || PROJECT_TEMPLATES[0];
    onCreateFromTemplate(tpl, newName.trim() || tpl.title);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <FolderKanban size={18} />
            <h2>Quản lý dự án LaTeX</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body project-modal-grid">
          <div className="project-section">
            <h3>Dự án đã lưu trên trình duyệt ({projects.length})</h3>
            <div className="project-list">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className={`project-row ${p.id === activeProjectId ? 'active' : ''}`}
                  onClick={() => {
                    onSelectProject(p.id);
                    onClose();
                  }}
                >
                  <div>
                    <div className="project-row-name">{p.name}</div>
                    <div className="project-row-meta">
                      {p.files.length} tệp • {p.engine} • Gốc: {p.mainFile}
                    </div>
                  </div>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Xóa dự án"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(p.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form className="project-section" onSubmit={handleCreate}>
            <h3>Tạo dự án mới từ mẫu nhiều file</h3>
            <div className="form-group">
              <label htmlFor="proj-name">Tên dự án mới</label>
              <input
                id="proj-name"
                type="text"
                placeholder="Ví dụ: Luận văn Tốt nghiệp 2026"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>

            <div className="template-list">
              {PROJECT_TEMPLATES.map((tpl) => (
                <label
                  key={tpl.id}
                  className={`template-card ${selectedTplId === tpl.id ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="template"
                    value={tpl.id}
                    checked={selectedTplId === tpl.id}
                    onChange={() => setSelectedTplId(tpl.id)}
                  />
                  <div>
                    <div className="template-title">{tpl.title}</div>
                    <div className="template-sub">{tpl.subtitle}</div>
                  </div>
                </label>
              ))}
            </div>

            <button type="submit" className="btn-primary full-width">
              <Plus size={15} />
              Tạo dự án từ mẫu đã chọn
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
