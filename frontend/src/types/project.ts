export type Engine = 'xelatex' | 'lualatex' | 'pdflatex';
export type CompileMode = 'docker' | 'github-actions';

export interface ProjectFile {
  path: string;
  content: string;
  encoding: 'utf8' | 'base64';
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  mainFile: string;
  engine: Engine;
  files: ProjectFile[];
  updatedAt: number;
}

export interface CompileDiagnostic {
  severity: 'error' | 'warning';
  file: string | null;
  line: number | null;
  message: string;
}

export interface CompileResponse {
  success: boolean;
  partialPdf?: boolean;
  engine: Engine;
  mainFile: string;
  durationMs: number;
  exitCode?: number;
  timedOut?: boolean;
  pdfBase64: string | null;
  errors: CompileDiagnostic[];
  warnings: CompileDiagnostic[];
  diagnostics: CompileDiagnostic[];
  rawLog: string;
  error?: string;
}

export interface BackendHealth {
  status: string;
  ready: boolean;
  engines: Engine[];
  tools?: {
    latexmk: boolean;
    biber: boolean;
    bibtex: boolean;
  };
  texliveVersion: string;
  authRequired: boolean;
  queue?: {
    active: number;
    queued: number;
    maxConcurrent: number;
  };
  limits: {
    maxFiles: number;
    maxTotalMb: number;
    timeoutSec: number;
  };
  uptimeSec: number;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'folder' | 'file';
  children?: TreeNode[];
}

export interface BackendSettings {
  mode: CompileMode;
  apiUrl: string;
  apiKey: string;
  githubOwner: string;
  githubRepo: string;
  githubToken: string;
}
