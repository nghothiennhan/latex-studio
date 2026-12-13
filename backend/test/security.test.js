import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  ValidationError,
  extractZipProject,
  sanitizeRelativePath,
  validateJsonFiles,
} from '../src/security.js';

const LIMITS = { maxFiles: 10, maxTotalBytes: 1024 * 1024 };

test('sanitizeRelativePath accepts valid nested LaTeX paths', () => {
  assert.equal(sanitizeRelativePath('./main.tex'), 'main.tex');
  assert.equal(sanitizeRelativePath('chapters\\01_intro.tex'), 'chapters/01_intro.tex');
  assert.equal(sanitizeRelativePath('images/fig-1.png'), 'images/fig-1.png');
});

test('sanitizeRelativePath rejects traversal, absolute paths, and dangerous config files', () => {
  const badPaths = [
    '../secret.tex',
    'chapters/../../etc/passwd',
    '/etc/passwd',
    'C:\\Windows\\win.ini',
    '.latexmkrc',
    'sub/.latexmkrc',
    'latexmkrc',
    'texmf.cnf',
    '.git/config',
    '__latex_studio_out__/main.tex',
    'bad\0file.tex',
    '',
  ];
  for (const p of badPaths) {
    assert.throws(() => sanitizeRelativePath(p), ValidationError, `Expected failure for "${p}"`);
  }
});

test('validateJsonFiles decodes utf8 and base64 files and checks mainFile', () => {
  const res = validateJsonFiles(
    [
      { path: 'main.tex', content: '\\documentclass{article}', encoding: 'utf8' },
      { path: 'images/dot.png', content: Buffer.from([137, 80, 78, 71]).toString('base64'), encoding: 'base64' },
    ],
    'main.tex',
    LIMITS,
  );
  assert.equal(res.mainFile, 'main.tex');
  assert.equal(res.files.length, 2);
  assert.equal(res.files[1].buffer[0], 137);
});

test('validateJsonFiles fails when mainFile is missing or non-tex', () => {
  assert.throws(
    () =>
      validateJsonFiles(
        [{ path: 'chapters/ch1.tex', content: 'hi', encoding: 'utf8' }],
        'main.tex',
        LIMITS,
      ),
    ValidationError,
  );
  assert.throws(
    () =>
      validateJsonFiles(
        [{ path: 'readme.txt', content: 'hi', encoding: 'utf8' }],
        'readme.txt',
        LIMITS,
      ),
    ValidationError,
  );
});

test('extractZipProject strips single top-level folder and skips macOS junk', async () => {
  const zip = new JSZip();
  zip.file('my-thesis/main.tex', '\\input{chapters/ch1.tex}');
  zip.file('my-thesis/chapters/ch1.tex', 'Xin chao');
  zip.file('__MACOSX/._main.tex', 'junk');
  zip.file('my-thesis/.DS_Store', 'junk');

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const res = await extractZipProject(buf, '', LIMITS);

  assert.equal(res.mainFile, 'main.tex');
  assert.deepEqual(
    res.files.map((f) => f.path).sort(),
    ['chapters/ch1.tex', 'main.tex'],
  );
});

test('extractZipProject blocks zip-slip and .latexmkrc payloads', async () => {
  const zip1 = new JSZip();
  zip1.file('../evil.tex', 'bad');
  const buf1 = await zip1.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => extractZipProject(buf1, 'main.tex', LIMITS), ValidationError);

  const zip2 = new JSZip();
  zip2.file('main.tex', 'ok');
  zip2.file('.latexmkrc', 'system("id");');
  const buf2 = await zip2.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => extractZipProject(buf2, 'main.tex', LIMITS), ValidationError);
});
