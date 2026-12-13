import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import JSZip from 'jszip';
import { createApp } from '../src/server.js';

function startTestServer(overrides = {}) {
  const app = createApp({
    envInfo: {
      ready: true,
      engines: ['xelatex', 'lualatex', 'pdflatex'],
      tools: { latexmk: true, biber: true, bibtex: true },
      texliveVersion: 'XeTeX Mock 2026',
    },
    compileFn: async ({ files, mainFile, engine }) => ({
      success: true,
      partialPdf: false,
      engine,
      mainFile,
      durationMs: 42,
      exitCode: 0,
      timedOut: false,
      pdfBuffer: Buffer.from(`%PDF-1.4\n% mock ${files.length} files`),
      errors: [],
      warnings: [],
      diagnostics: [],
      rawLog: 'Latexmk: All targets are up-to-date',
    }),
    ...overrides,
  });

  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('GET /api/health returns service status and engines', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.deepEqual(data.engines, ['xelatex', 'lualatex', 'pdflatex']);
  } finally {
    server.close();
  }
});

test('POST /api/compile accepts multi-file JSON payload and returns PDF base64', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mainFile: 'main.tex',
        engine: 'xelatex',
        files: [
          { path: 'main.tex', content: '\\input{chapters/ch1.tex}', encoding: 'utf8' },
          { path: 'chapters/ch1.tex', content: 'Hello', encoding: 'utf8' },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.engine, 'xelatex');
    assert.ok(Buffer.from(data.pdfBase64, 'base64').toString('ascii').startsWith('%PDF-'));
  } finally {
    server.close();
  }
});

test('POST /api/compile accepts multipart .zip upload and supports ?format=pdf', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const zip = new JSZip();
    zip.file('main.tex', '\\input{sec/a.tex}');
    zip.file('sec/a.tex', 'content');
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

    const form = new FormData();
    form.append('archive', new Blob([zipBuf], { type: 'application/zip' }), 'proj.zip');
    form.append('engine', 'lualatex');
    form.append('mainFile', 'main.tex');

    const res = await fetch(`${baseUrl}/api/compile?format=pdf`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.ok(bytes.toString('ascii').startsWith('%PDF-'));
  } finally {
    server.close();
  }
});

test('POST /api/compile enforces API_KEY when configured and blocks invalid paths', async () => {
  const { server, baseUrl } = await startTestServer({ apiKey: 'secret-123' });
  try {
    const unauth = await fetch(`${baseUrl}/api/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainFile: 'main.tex', files: [{ path: 'main.tex', content: 'x' }] }),
    });
    assert.equal(unauth.status, 401);

    const traversal = await fetch(`${baseUrl}/api/compile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'secret-123',
      },
      body: JSON.stringify({
        mainFile: 'main.tex',
        files: [
          { path: 'main.tex', content: 'ok' },
          { path: '../escape.tex', content: 'bad' },
        ],
      }),
    });
    assert.equal(traversal.status, 400);
  } finally {
    server.close();
  }
});
