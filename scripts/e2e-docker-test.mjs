import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const JSZip = require('../backend/node_modules/jszip');

const BASE_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:7860').replace(/\/+$/, '');

async function collectFiles(dir, prefix = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(full, rel)));
    } else {
      const content = await fs.readFile(full, 'utf8');
      results.push({ path: rel, content, encoding: 'utf8' });
    }
  }
  return results;
}

async function waitForHealth() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        if (data.ready) return data;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Backend did not become ready in time');
}

async function main() {
  console.log(`[E2E] Waiting for backend at ${BASE_URL}...`);
  const health = await waitForHealth();
  console.log('[E2E] Health OK:', JSON.stringify(health));
  assert.ok(health.engines.includes('xelatex'), 'xelatex missing');
  assert.ok(health.engines.includes('lualatex'), 'lualatex missing');
  assert.ok(health.engines.includes('pdflatex'), 'pdflatex missing');

  // 1. Multi-file Vietnamese report with XeLaTeX + TikZ + tcolorbox + BibTeX
  const reportFiles = await collectFiles(path.resolve('examples/vietnamese-report'));
  console.log(`[E2E] Compiling Vietnamese multi-file report (${reportFiles.length} files) with XeLaTeX...`);
  const xeRes = await fetch(`${BASE_URL}/api/compile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mainFile: 'main.tex', engine: 'xelatex', files: reportFiles }),
  });
  assert.equal(xeRes.status, 200);
  const xeData = await xeRes.json();
  if (!xeData.success) {
    console.error('[E2E] XeLaTeX compile log:\n', xeData.rawLog);
  }
  assert.equal(xeData.success, true, 'XeLaTeX multi-file compile failed');
  assert.ok(Buffer.from(xeData.pdfBase64, 'base64').subarray(0, 5).toString('ascii') === '%PDF-');
  console.log(`[E2E] XeLaTeX OK in ${xeData.durationMs}ms`);

  // 2. LuaLaTeX multi-file test
  console.log('[E2E] Testing LuaLaTeX multi-file compile...');
  const luaRes = await fetch(`${BASE_URL}/api/compile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mainFile: 'main.tex',
      engine: 'lualatex',
      files: [
        {
          path: 'main.tex',
          content: '\\documentclass{article}\\usepackage{fontspec}\\setmainfont{Noto Serif}\\begin{document}\\input{sub/hello.tex}\\end{document}',
          encoding: 'utf8',
        },
        { path: 'sub/hello.tex', content: 'Xin chào LuaLaTeX từ tệp con!', encoding: 'utf8' },
      ],
    }),
  });
  const luaData = await luaRes.json();
  if (!luaData.success) console.error('[E2E] LuaLaTeX log:\n', luaData.rawLog);
  assert.equal(luaData.success, true, 'LuaLaTeX compile failed');
  console.log(`[E2E] LuaLaTeX OK in ${luaData.durationMs}ms`);

  // 3. pdfLaTeX + ZIP upload test
  console.log('[E2E] Testing pdfLaTeX via multipart .zip upload...');
  const zip = new JSZip();
  zip.file('paper/main.tex', '\\documentclass{article}\\begin{document}\\include{parts/intro}\\end{document}');
  zip.file('paper/parts/intro.tex', 'Hello from included file in zip!');
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

  const form = new FormData();
  form.append('archive', new Blob([zipBuf], { type: 'application/zip' }), 'paper.zip');
  form.append('engine', 'pdflatex');
  form.append('mainFile', 'main.tex');

  const pdfRes = await fetch(`${BASE_URL}/api/compile?format=pdf`, { method: 'POST', body: form });
  assert.equal(pdfRes.status, 200);
  const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
  assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  console.log('[E2E] pdfLaTeX + .zip + \\include OK!');

  // 4. Security checks: path traversal & openin_any=/etc/passwd block
  console.log('[E2E] Running security checks...');
  const secBad = await fetch(`${BASE_URL}/api/compile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mainFile: 'main.tex',
      engine: 'pdflatex',
      files: [
        { path: 'main.tex', content: 'ok' },
        { path: '.latexmkrc', content: 'system("id");' },
      ],
    }),
  });
  assert.equal(secBad.status, 400, '.latexmkrc must be rejected');

  const etcPasswdRes = await fetch(`${BASE_URL}/api/compile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mainFile: 'main.tex',
      engine: 'pdflatex',
      files: [
        {
          path: 'main.tex',
          content: '\\documentclass{article}\\begin{document}\\input{/etc/passwd}\\end{document}',
          encoding: 'utf8',
        },
      ],
    }),
  });
  const etcData = await etcPasswdRes.json();
  assert.equal(etcData.success, false, 'Reading /etc/passwd must fail under openin_any=p');
  assert.ok(!etcData.rawLog.includes('root:x:0:0'), 'Log must never leak /etc/passwd');
  console.log('[E2E] Security checks PASSED!');
}

main().catch((err) => {
  console.error('[E2E] FAILED:', err);
  process.exit(1);
});
