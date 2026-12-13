import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLatexLog } from '../src/logParser.js';

test('parseLatexLog extracts file:line errors across multi-file projects and strips workDir', () => {
  const sampleLog = [
    'This is XeTeX, Version 3.141592653',
    '/tmp/latex-studio-123/src/chapters/02_noi_dung.tex:18: Undefined control sequence.',
    '\\invalidcmd',
    './styles/preamble.tex:7: LaTeX Error: File `missing.sty\' not found.',
    'LaTeX Warning: Reference `fig:missing\' on page 2 undefined on input line 44.',
    'Package hyperref Warning: Token not allowed in a PDF string.',
    'ERROR - BibTeX subsystem: syntax error',
    'WARN - Overwriting field \'year\'',
  ].join('\n');

  const parsed = parseLatexLog(sampleLog, '/tmp/latex-studio-123/src');

  assert.equal(parsed.errors.length, 3);
  assert.equal(parsed.errors[0].file, 'chapters/02_noi_dung.tex');
  assert.equal(parsed.errors[0].line, 18);
  assert.match(parsed.errors[0].message, /Undefined control sequence/);

  assert.equal(parsed.errors[1].file, 'styles/preamble.tex');
  assert.equal(parsed.errors[1].line, 7);

  assert.equal(parsed.warnings.length, 3);
  assert.equal(parsed.warnings[0].line, 44);
});

test('parseLatexLog handles classic TeX errors with l.<line> references', () => {
  const sampleLog = [
    '! Missing $ inserted.',
    '<inserted text>',
    '                $',
    'l.29 a_1 + b_2',
    '!  ==> Fatal error occurred, no output PDF file produced!',
  ].join('\n');

  const parsed = parseLatexLog(sampleLog);
  assert.equal(parsed.errors.length, 1);
  assert.equal(parsed.errors[0].line, 29);
  assert.equal(parsed.errors[0].message, 'Missing $ inserted.');
});
