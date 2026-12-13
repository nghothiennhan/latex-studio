/**
 * Parses LaTeX / latexmk / BibTeX / Biber output into structured diagnostics.
 */

function normalizeLoggedFile(rawFile, workDir) {
  if (!rawFile) return null;
  let cleaned = rawFile.trim().replaceAll('\\', '/');
  if (workDir) {
    const normWork = workDir.replaceAll('\\', '/').replace(/\/+$/, '');
    if (cleaned.startsWith(`${normWork}/`)) {
      cleaned = cleaned.slice(normWork.length + 1);
    }
  }
  while (cleaned.startsWith('./')) {
    cleaned = cleaned.slice(2);
  }
  return cleaned || null;
}

export function parseLatexLog(rawLog, workDir = '') {
  if (!rawLog || typeof rawLog !== 'string') {
    return { errors: [], warnings: [], diagnostics: [] };
  }

  const lines = rawLog.split(/\r?\n/);
  const diagnostics = [];
  const seenKeys = new Set();

  const pushDiag = (entry) => {
    const key = `${entry.severity}|${entry.file || ''}|${entry.line || 0}|${entry.message}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    diagnostics.push(entry);
  };

  // Pattern 1: -file-line-error style: ./chapters/01.tex:42: Undefined control sequence.
  const fileLineErrorRe = /^((?:\.\/|[^:\s][^:]*?))\.([a-zA-Z0-9]+):(\d+):\s*(.+)$/;
  // Pattern 2: Classic TeX error: ! LaTeX Error: ...
  const classicErrorRe = /^!\s+(.+)$/;
  const lineRefRe = /^l\.(\d+)\s*(.*)$/;
  // Pattern 3: Warnings (LaTeX, Package, Class, Font, Biber, BibTeX)
  const latexWarnRe = /^(?:LaTeX|Package\s+[^\s]+|Class\s+[^\s]+|LaTeX Font)\s+Warning:\s*(.+)$/;
  const inputLineRe = /on input line (\d+)/i;
  const biberErrorRe = /^ERROR\s+-\s+(.+)$/;
  const biberWarnRe = /^WARN\s+-\s+(.+)$/;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // -file-line-error match
    const flMatch = line.match(fileLineErrorRe);
    if (flMatch) {
      const ext = flMatch[2].toLowerCase();
      if (['tex', 'sty', 'cls', 'bib', 'def', 'cfg', 'dtx', 'ins', 'aux', 'bbl'].includes(ext)) {
        const file = normalizeLoggedFile(`${flMatch[1]}.${flMatch[2]}`, workDir);
        const lineNum = Number.parseInt(flMatch[3], 10);
        let message = flMatch[4].trim();
        // Attach the next context snippet if helpful
        const nextLine = (lines[i + 1] || '').trim();
        if (nextLine && !nextLine.startsWith('l.') && !fileLineErrorRe.test(nextLine) && nextLine.length < 180) {
          if (message.endsWith('sequence.') || message.endsWith('Error:')) {
            message = `${message} ${nextLine}`;
          }
        }
        pushDiag({
          severity: 'error',
          file,
          line: Number.isFinite(lineNum) ? lineNum : null,
          message,
        });
        continue;
      }
    }

    // Classic ! Error
    const classicMatch = line.match(classicErrorRe);
    if (classicMatch) {
      const message = classicMatch[1].trim();
      // Ignore noisy generic follow-up messages
      if (message.startsWith('==> Fatal error occurred')) {
        continue;
      }
      let lineNum = null;
      for (let j = i + 1; j < Math.min(i + 8, lines.length); j += 1) {
        const lMatch = lines[j].match(lineRefRe);
        if (lMatch) {
          lineNum = Number.parseInt(lMatch[1], 10);
          break;
        }
      }
      pushDiag({
        severity: 'error',
        file: null,
        line: Number.isFinite(lineNum) ? lineNum : null,
        message,
      });
      continue;
    }

    // Biber errors & warnings
    const biberErr = line.match(biberErrorRe);
    if (biberErr) {
      pushDiag({
        severity: 'error',
        file: null,
        line: null,
        message: `Biber: ${biberErr[1].trim()}`,
      });
      continue;
    }

    const biberWarn = line.match(biberWarnRe);
    if (biberWarn) {
      pushDiag({
        severity: 'warning',
        file: null,
        line: null,
        message: `Biber: ${biberWarn[1].trim()}`,
      });
      continue;
    }

    // LaTeX / Package / Class warnings
    const warnMatch = line.match(latexWarnRe);
    if (warnMatch) {
      let fullMessage = line.trim();
      // Pull continuation lines if warning wraps
      if (i + 1 < lines.length && /^\([a-zA-Z0-9_-]+\)\s+/.test(lines[i + 1])) {
        fullMessage = `${fullMessage} ${lines[i + 1].trim()}`;
      }
      const lineMatch = fullMessage.match(inputLineRe);
      pushDiag({
        severity: 'warning',
        file: null,
        line: lineMatch ? Number.parseInt(lineMatch[1], 10) : null,
        message: fullMessage,
      });
    }
  }

  const errors = diagnostics.filter((d) => d.severity === 'error');
  const warnings = diagnostics.filter((d) => d.severity === 'warning');
  return { errors, warnings, diagnostics };
}
