#!/usr/bin/env node
import { open, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { CueRelayError, parseSrt, parseCuts, retime, writeSrt } from './index.js';

const MAX = 16 * 1024 * 1024;

async function readInput(path, label) {
  let file;
  try {
    const before = await stat(path);
    if (!before.isFile() || before.size > MAX) {
      throw new CueRelayError(`${label}: expected a regular UTF-8 file up to 16 MiB`);
    }
    file = await open(path, 'r');
    const buf = Buffer.alloc(before.size + 1);
    let size = 0;
    while (size < buf.length) {
      const { bytesRead } = await file.read(buf, size, buf.length - size, size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    const after = await file.stat();
    if (size !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs
        || before.ino !== after.ino || before.dev !== after.dev) {
      throw new CueRelayError(`${label}: file changed while reading`);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, size));
  } catch (error) {
    if (error instanceof CueRelayError) throw error;
    throw new CueRelayError(`${label}: unable to read UTF-8 input${error.code ? ` (${error.code})` : ''}`);
  } finally {
    if (file) await file.close();
  }
}

const HELP = `Usage: cuerelay --srt ORIGINAL.srt --cuts CUTS.json [--summary]

Remove intervals from an SRT timeline and write retimed SRT to stdout.
Use --summary to print versioned JSON counts instead of subtitles.
Exit 0 on success; exit 2 on unreadable files, invalid arguments, or invalid data.
`;

async function main() {
  const { values } = parseArgs({
    options: {
      srt: { type: 'string' },
      cuts: { type: 'string' },
      summary: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) { process.stdout.write(HELP); return; }
  if (!values.srt || !values.cuts) throw new CueRelayError('supply both --srt and --cuts; see --help');
  const [srt, cuts] = await Promise.all([readInput(values.srt, 'SRT'), readInput(values.cuts, 'cuts')]);
  const out = retime(parseSrt(srt), parseCuts(cuts));
  process.stdout.write(values.summary ? JSON.stringify(out.summary) + '\n' : writeSrt(out.cues));
}

try {
  await main();
} catch (error) {
  const message = error instanceof CueRelayError ? error.message
    : 'invalid arguments or unreadable input; see --help';
  process.stderr.write(`cuerelay: ${message}\n`);
  process.exitCode = 2;
}
