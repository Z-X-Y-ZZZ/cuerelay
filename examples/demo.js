import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const args = [path('../src/cli.js'), '--srt', path('original.srt'), '--cuts', path('cuts.json')];
const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
if (result.status !== 0 || result.stdout !== readFileSync(path('expected.srt'), 'utf8').replaceAll('\r\n', '\n')) {
  throw Error(result.stderr || 'The demo SRT did not match the expected output');
}
process.stdout.write(result.stdout);
const detail = spawnSync(process.execPath, [...args, '--summary'], { encoding: 'utf8' });
if (detail.status !== 0) throw Error(detail.stderr);
process.stdout.write(detail.stdout);
