import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseLatexLog } from './logParser.js';
import { ValidationError } from './security.js';

const execFileAsync = promisify(execFile);

export const ENGINE_FLAGS = Object.freeze({
  xelatex: '-xelatex',
  lualatex: '-lualatex',
  pdflatex: '-pdf',
});

export function normalizeEngine(rawEngine) {
  const engine = String(rawEngine || 'xelatex').trim().toLowerCase();
  if (!Object.hasOwn(ENGINE_FLAGS, engine)) {
    throw new ValidationError(
      `Trình biên dịch không hợp lệ: "${rawEngine}". Chỉ hỗ trợ: ${Object.keys(ENGINE_FLAGS).join(', ')}.`,
    );
  }
  return engine;
}

async function probeBinary(cmd, args = ['--version']) {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: 5000 });
    return (stdout || '').split(/\r?\n/)[0]?.trim() || 'available';
  } catch {
    return null;
  }
}

export async function detectEnvironment() {
  const [xelatex, lualatex, pdflatex, latexmk, biber, bibtex] = await Promise.all([
    probeBinary('xelatex'),
    probeBinary('lualatex'),
    probeBinary('pdflatex'),
    probeBinary('latexmk', ['-v']),
    probeBinary('biber'),
    probeBinary('bibtex'),
  ]);

  const engines = [];
  if (xelatex) engines.push('xelatex');
  if (lualatex) engines.push('lualatex');
  if (pdflatex) engines.push('pdflatex');

  return {
    ready: Boolean(latexmk && engines.length > 0),
    engines,
    tools: {
      latexmk: Boolean(latexmk),
      biber: Boolean(biber),
      bibtex: Boolean(bibtex),
    },
    texliveVersion: xelatex || pdflatex || lualatex || 'Not installed in current environment',
  };
}

export class CompileQueue {
  constructor(maxConcurrent = 4, maxQueue = 20) {
    this.maxConcurrent = maxConcurrent;
    this.maxQueue = maxQueue;
    this.active = 0;
    this.queue = [];
  }

  getStats() {
    return {
      active: this.active,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent,
    };
  }

  run(taskFn) {
    if (this.active >= this.maxConcurrent && this.queue.length >= this.maxQueue) {
      return Promise.reject(
        new ValidationError('Máy chủ biên dịch đang quá tải, vui lòng thử lại sau vài giây.', 503),
      );
    }

    return new Promise((resolve, reject) => {
      const execute = async () => {
        this.active += 1;
        try {
          const result = await taskFn();
          resolve(result);
        } catch (err) {
          reject(err);
        } finally {
          this.active -= 1;
          const next = this.queue.shift();
          if (next) next();
        }
      };

      if (this.active < this.maxConcurrent) {
        execute();
      } else {
        this.queue.push(execute);
      }
    });
  }
}

function runProcessWithTimeout(command, args, { cwd, env, timeoutMs, maxOutputBytes }) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const chunks = [];
    let collectedBytes = 0;
    let truncated = false;
    let timedOut = false;

    const appendChunk = (chunk) => {
      if (collectedBytes >= maxOutputBytes) {
        truncated = true;
        return;
      }
      const remaining = maxOutputBytes - collectedBytes;
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      chunks.push(slice);
      collectedBytes += slice.length;
      if (chunk.length > remaining) truncated = true;
    };

    child.stdout.on('data', appendChunk);
    child.stderr.on('data', appendChunk);

    let killTimer = null;
    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 2000);
    }, timeoutMs);

    child.on('error', (err) => {
      clearTimeout(timeoutTimer);
      if (killTimer) clearTimeout(killTimer);
      resolve({
        exitCode: -1,
        timedOut,
        output: `Failed to start compiler (${command}): ${err.message}`,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timeoutTimer);
      if (killTimer) clearTimeout(killTimer);
      let output = Buffer.concat(chunks).toString('utf8');
      if (truncated) {
        output += '\n\n[... Log đã bị cắt bớt do vượt quá giới hạn dung lượng ...]';
      }
      resolve({
        exitCode: code ?? -1,
        timedOut,
        output,
      });
    });
  });
}

/**
 * Compiles a validated multi-file LaTeX project inside an isolated temp directory.
 */
export async function compileProject({ files, mainFile, engine, config }) {
  const startedAt = Date.now();
  const safeEngine = normalizeEngine(engine);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-studio-'));
  const srcDir = path.join(workDir, 'src');
  const outRelDir = '__latex_studio_out__';
  const outDir = path.join(srcDir, outRelDir);
  const homeDir = path.join(workDir, 'home');

  try {
    await Promise.all([
      fs.mkdir(srcDir, { recursive: true }),
      fs.mkdir(outDir, { recursive: true }),
      fs.mkdir(homeDir, { recursive: true }),
    ]);

    // Write every validated file under srcDir and mirror subdirs under outDir
    // (mirroring subdirs ensures \include{chapters/foo} works seamlessly with -outdir)
    const subdirs = new Set();
    for (const file of files) {
      const targetPath = path.resolve(srcDir, file.path);
      if (!targetPath.startsWith(srcDir + path.sep)) {
        throw new ValidationError(`Đường dẫn ghi file vượt ra ngoài sandbox: ${file.path}`);
      }
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, file.buffer);
      const relDir = path.posix.dirname(file.path);
      if (relDir && relDir !== '.') {
        subdirs.add(relDir);
      }
    }
    for (const relDir of subdirs) {
      await fs.mkdir(path.join(outDir, relDir), { recursive: true });
    }

    const mainDir = path.posix.dirname(mainFile);
    const sep = path.delimiter;
    const texInputs = mainDir !== '.' ? `.${sep}./${mainDir}${sep}` : `.${sep}`;

    // Build hardened child environment (never pass API keys or host secrets)
    const childEnv = {
      PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      HOME: process.env.HOME || homeDir,
      TMPDIR: workDir,
      TEMP: workDir,
      TMP: workDir,
      LANG: 'C.UTF-8',
      LC_ALL: 'C.UTF-8',
      TEXMFCNF: `${config.securityDir}${sep}`,
      TEXINPUTS: texInputs,
      BIBINPUTS: texInputs,
      BSTINPUTS: texInputs,
      openout_any: 'p',
      openin_any: 'p',
      shell_escape: 'f',
      max_print_line: '1000',
    };

    const engineFlag = ENGINE_FLAGS[safeEngine];
    const args = [
      '-norc',
      '-no-shell-escape',
      '-interaction=nonstopmode',
      '-file-line-error',
      engineFlag,
      `-outdir=${outRelDir}`,
      mainFile,
    ];

    const runResult = await runProcessWithTimeout('latexmk', args, {
      cwd: srcDir,
      env: childEnv,
      timeoutMs: config.compileTimeoutMs,
      maxOutputBytes: config.maxLogBytes,
    });

    const mainBaseName = path.posix.basename(mainFile, path.posix.extname(mainFile));
    const expectedPdfPath = path.join(outDir, `${mainBaseName}.pdf`);
    const expectedLogPath = path.join(outDir, `${mainBaseName}.log`);

    let pdfBuffer = null;
    try {
      const buf = await fs.readFile(expectedPdfPath);
      if (buf.length > 4 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
        pdfBuffer = buf;
      }
    } catch {
      pdfBuffer = null;
    }

    let texLogFile = '';
    try {
      const logBuf = await fs.readFile(expectedLogPath);
      texLogFile = logBuf.subarray(0, config.maxLogBytes).toString('utf8');
    } catch {
      texLogFile = '';
    }

    const combinedLog = runResult.output || texLogFile;
    const parsed = parseLatexLog(
      texLogFile ? `${runResult.output}\n${texLogFile}` : runResult.output,
      srcDir,
    );

    if (runResult.timedOut) {
      parsed.errors.unshift({
        severity: 'error',
        file: mainFile,
        line: null,
        message: `Quá thời gian biên dịch tối đa (${Math.round(config.compileTimeoutMs / 1000)} giây). Kiểm tra vòng lặp vô hạn hoặc hình TikZ quá nặng.`,
      });
    }

    const success = Boolean(pdfBuffer) && runResult.exitCode === 0 && !runResult.timedOut;
    const durationMs = Date.now() - startedAt;

    return {
      success,
      partialPdf: Boolean(pdfBuffer) && !success,
      engine: safeEngine,
      mainFile,
      durationMs,
      exitCode: runResult.exitCode,
      timedOut: runResult.timedOut,
      pdfBuffer,
      errors: parsed.errors,
      warnings: parsed.warnings,
      diagnostics: parsed.diagnostics,
      rawLog: combinedLog,
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
