import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { CueRelayError, parseSrt, parseCuts, retime, writeSrt } from '../src/index.js';

const fromHere = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const examples = fromHere('../examples');
const read = (file) => readFileSync(join(examples, file), 'utf8').replaceAll('\r\n', '\n');
const cue = (start, end, text = 'sample') => ({ start, end, text });
const cut = (start, end) => ({ start, end });
const run = (...extra) => spawnSync(process.execPath, [
  fromHere('../src/cli.js'), '--srt', join(examples, 'original.srt'),
  '--cuts', join(examples, 'cuts.json'), ...extra,
], { encoding: 'utf8' });

test('keeps cue formatting intact; normalizes Unicode BOM and line endings', () => {
  const source = '\uFEFF7\r\n00:02:03,045 --> 00:02:04,500\r\n  café 喝茶  \r\n<i>line 2 😀</i>\r\n';
  const expected = cue(123045, 124500, '  café 喝茶  \n<i>line 2 😀</i>');
  assert.deepEqual(parseSrt(source), [expected]);
  assert.equal(writeSrt([expected]), source.replaceAll('\r\n', '\n').replace('\uFEFF7', '1'));
});

test('accepts empty SRT or an empty cut list', () => {
  assert.deepEqual(parseSrt(' \n\n'), []);
  assert.deepEqual(parseCuts('{"version":1,"remove":[]}'), []);
  const src = [cue(10, 20), cue(0, 12)];
  assert.deepEqual(retime(src, []).cues, src);
  assert.equal(writeSrt([]), '');
});

test('cli renders the documented fixture', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, read('expected.srt'));
  assert.equal(result.stderr, '');
});

test('cli exposes counts only when requested', () => {
  const result = run('--summary');
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout),
    { format_version: 1, cuts: 2, input: 4, output: 3, removed: 1, shortened: 2, moved: 3 });
});

test('rejects invalid SRT before writing any records', () => {
  const t = mkdtempSync(join(tmpdir(), 'cuerelay-'));
  try {
    const bad = join(t, 'invalid input.srt');
    writeFileSync(bad, read('original.srt') + '\n5\n01:00:05,000 --> 01:00:03,000\nWrong order\n');
    const p = spawnSync(process.execPath, [fromHere('../src/cli.js'), '--srt', bad,
      '--cuts', join(examples, 'cuts.json')], { encoding: 'utf8' });
    assert.equal(p.status, 2);
    assert.equal(p.stdout, '');
    assert.match(p.stderr, /SRT line \d+: end must be after start/);
  } finally {
    rmSync(t, { recursive: true });
  }
});

test('rejects invalid arguments and missing files', () => {
  assert.equal(run('--unknown').status, 2);
  const p = spawnSync(process.execPath, [fromHere('../src/cli.js'), '--srt',
    join(examples, 'does-not-exist.srt'), '--cuts', join(examples, 'cuts.json')], { encoding: 'utf8' });
  assert.equal(p.status, 2);
  assert.equal(p.stdout, '');
  assert.match(p.stderr, /unable to read UTF-8 input/);
});

test('rejects non-UTF-8 rather than silently replacing characters', () => {
  const t = mkdtempSync(join(tmpdir(), 'cuerelay-'));
  try {
    const file = join(t, 'single-byte.srt');
    writeFileSync(file, Buffer.from([0x80, 0xff]));
    const p = spawnSync(process.execPath, [fromHere('../src/cli.js'), '--srt', file,
      '--cuts', join(examples, 'cuts.json')], { encoding: 'utf8' });
    assert.equal(p.status, 2);
    assert.match(p.stderr, /unable to read UTF-8 input/);
    assert.equal(p.stdout, '');
  } finally {
    rmSync(t, { recursive: true });
  }
});

test('handles every exact start/end boundary', () => {
  const input = [cue(0, 2), cue(2, 5), cue(5, 6), cue(0, 6), cue(4, 6), cue(0, 3)];
  const r = retime(input, [cut(2, 5)]);
  assert.deepEqual(r.cues, [cue(0, 2), cue(2, 3), cue(0, 3), cue(2, 3), cue(0, 2)]);
  assert.equal(r.summary.removed, 1);
  assert.equal(r.summary.shortened, 3);
  assert.equal(r.summary.moved, 2);
});

test('accepts adjacent cuts and retains overlaps and ordering among cues', () => {
  assert.deepEqual(retime([cue(25, 40), cue(2, 9), cue(0, 40)], [cut(7, 20), cut(20, 30)]).cues,
    [cue(7, 17), cue(2, 7), cue(0, 17)]);
});

test('rejects unsorted, overlapping, empty and invalid ranges', () => {
  for (const cuts of [[cut(5, 10), cut(4, 5)], [cut(5, 10), cut(9, 11)],
    [cut(0, 0)], [cut(-1, 3)], [cut(0, 999e9)], [cut(0, 5.5)], [null]]) {
    assert.throws(() => retime([], cuts), CueRelayError);
  }
  assert.throws(() => retime([cue(0, 1, 'line\n\nline')], []), CueRelayError);
  assert.throws(() => writeSrt([cue(0, 1, 'text\r\ntext')]), CueRelayError);
});

test('rejects malformed cut lists and timestamps', () => {
  for (const bad of ['{}', '[]', '{} -', '{"version":"1","remove":[]}',
    '{"version":1,"remove":[[1]]}', '{"version":1,"remove":[["00:00:01,000","00:00:11.000"]]}',
    JSON.stringify({ version: 1, remove: [['00:00:01.000\n', '00:00:10.000']] }),
  ]) {
    assert.throws(() => parseCuts(bad), CueRelayError);
  }
});

test('reports meaningful errors on unsupported SRT format', () => {
  assert.throws(() => parseSrt('WEBVTT\n'), /positive cue number/);
  assert.throws(() => parseSrt('1\n00:00:01,000 --> 00:00:02,000 X1:5\nText'), /positioning/);
  assert.throws(() => parseSrt('1\n00:00:01,000 --> 00:00:02,000\n'), /has no text/);
  assert.throws(() => parseSrt('1\n00:00:60,000 --> 00:01:02,000\nText'), /expected HH/);
});

test('preserves hour ranges larger than a day', () => {
  const srt = '1\n123:00:05,100 --> 123:00:10,000\nLong session\n';
  assert.equal(writeSrt(parseSrt(srt)), srt);
});

test('binary-search mapping matches independent per-millisecond reference', () => {
  let state = 91;
  const rng = (n) => ((state = (state * 1664525 + 1013904223) >>> 0) >>> 16) % n;
  for (let run = 0; run < 80; run++) {
    const cuts = [];
    let at = rng(10);
    while (at < 90) {
      const len = 1 + rng(10);
      cuts.push(cut(at, at + len));
      at += len + rng(10);
    }
    const src = Array.from({ length: 40 }, (_, i) => {
      const start = rng(100);
      return cue(start, start + 1 + rng(20), 'label ' + i);
    });
    const reference = (t) => {
      let remains = 0;
      for (let i = 0; i < t; i++) {
        if (!cuts.some(c => i >= c.start && i < c.end)) remains++;
      }
      return remains;
    };
    assert.deepEqual(retime(src, cuts).cues, src.map(c => cue(reference(c.start),
      reference(c.end), c.text)).filter(x => x.end > x.start));
  }
});
