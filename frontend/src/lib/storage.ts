import { BackendSettings, Project } from '../types/project';

const DB_NAME = 'latex-studio-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';

const KEY_BACKEND = 'latex-studio:backend-settings';
const KEY_THEME = 'latex-studio:theme';
const KEY_ACTIVE_PROJECT = 'latex-studio:active-project-id';

const DEFAULT_API_URL = 'https://latex-studio-backend-vkuv.onrender.com';
const DEFAULT_GH_OWNER = 'nghothiennhan';
const DEFAULT_GH_REPO = 'latex-studio';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllProjects(): Promise<Project[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = ((req.result as Project[]) || []).map((proj) => ({
          ...proj,
          files: proj.files.map((f) =>
            f.path === 'main.tex' && f.encoding === 'utf8' && f.content.includes('Soạn thảo & biên dịch trên LaTeX Studio')
              ? { ...f, content: f.content.replace('Soạn thảo & biên dịch trên LaTeX Studio', 'Soạn thảo \\& biên dịch trên LaTeX Studio') }
              : f,
          ),
        }));
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveProject(project: Project): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProjectById(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadBackendSettings(): BackendSettings {
  const params = new URLSearchParams(window.location.search);
  const queryApi = params.get('api')?.trim();
  const envApi = (import.meta.env.VITE_API_URL || '').trim();

  let stored: Partial<BackendSettings> = {};
  try {
    const raw = localStorage.getItem(KEY_BACKEND);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = {};
  }

  // Upgrade legacy localhost default automatically when a real cloud URL is baked in
  const storedUrl =
    stored.apiUrl && stored.apiUrl !== 'http://localhost:7860' ? stored.apiUrl : '';

  return {
    mode: stored.mode === 'github-actions' ? 'github-actions' : 'docker',
    apiUrl: (queryApi || storedUrl || envApi || DEFAULT_API_URL).replace(/\/+$/, ''),
    apiKey: stored.apiKey || '',
    githubOwner: stored.githubOwner || DEFAULT_GH_OWNER,
    githubRepo: stored.githubRepo || DEFAULT_GH_REPO,
    githubToken: stored.githubToken || '',
  };
}

export function saveBackendSettings(settings: BackendSettings): void {
  const cleaned: BackendSettings = {
    mode: settings.mode === 'github-actions' ? 'github-actions' : 'docker',
    apiUrl: settings.apiUrl.trim().replace(/\/+$/, ''),
    apiKey: settings.apiKey.trim(),
    githubOwner: settings.githubOwner.trim() || DEFAULT_GH_OWNER,
    githubRepo: settings.githubRepo.trim() || DEFAULT_GH_REPO,
    githubToken: settings.githubToken.trim(),
  };
  localStorage.setItem(KEY_BACKEND, JSON.stringify(cleaned));
}

export function loadTheme(): 'dark' | 'light' {
  const saved = localStorage.getItem(KEY_THEME);
  return saved === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: 'dark' | 'light'): void {
  localStorage.setItem(KEY_THEME, theme);
}

export function loadActiveProjectId(): string | null {
  return localStorage.getItem(KEY_ACTIVE_PROJECT);
}

export function saveActiveProjectId(id: string): void {
  localStorage.setItem(KEY_ACTIVE_PROJECT, id);
}
