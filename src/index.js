/** CueRelay: subtitle retiming without changing cue text. */

export class CueRelayError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CueRelayError';
  }
}

const STAMP = /^([0-9]{2,4}):([0-5][0-9]):([0-5][0-9])([.,])([0-9]{3})$/;
const MAX_TIME = 36_000_000_000 - 1; // 9999:59:59.999

function parseTime(raw, separator, where) {
  const match = typeof raw === 'string' && STAMP.exec(raw);
  if (!match || match[0] !== raw || match[4] !== separator) {
    throw new CueRelayError(`${where}: expected HH:MM:SS${separator}mmm`);
  }
  const [, hh, mm, ss, , ms] = match;
  return ((Number(hh) * 60 + Number(mm)) * 60 + Number(ss)) * 1000 + Number(ms);
}

function formatTime(ms) {
  const hh = Math.floor(ms / 3_600_000);
  const mm = Math.floor(ms / 60_000) % 60;
  const ss = Math.floor(ms / 1000) % 60;
  return [hh, mm, ss].map(x => String(x).padStart(2, '0')).join(':')
    + ',' + String(ms % 1000).padStart(3, '0');
}

function inputText(text, where) {
  if (typeof text !== 'string' || text.includes('\0')) {
    throw new CueRelayError(`${where}: expected text without NUL characters`);
  }
  return text.replace(/^\uFEFF/, '');
}

const blank = /^\s*$/u;

export function parseSrt(text) {
  const lines = inputText(text, 'SRT').split(/\r\n|\n|\r/);
  const result = [];
  let i = 0;
  while (i < lines.length) {
    if (blank.test(lines[i])) { i++; continue; }
    if (!/^[0-9]+$/.test(lines[i].trim()) || !/[1-9]/.test(lines[i])) {
      throw new CueRelayError(`SRT line ${i + 1}: expected a positive cue number`);
    }
    i++;
    const location = `SRT line ${i + 1}`;
    const timing = /^\s*(\S+)\s+-->\s+(\S+)\s*$/.exec(lines[i] ?? '');
    if (!timing) {
      throw new CueRelayError(`${location}: expected start --> end (positioning fields aren't supported)`);
    }
    const start = parseTime(timing[1], ',', location);
    const end = parseTime(timing[2], ',', location);
    if (end <= start) throw new CueRelayError(`${location}: end must be after start`);
    i++;
    const body = [];
    while (i < lines.length && !blank.test(lines[i])) body.push(lines[i++]);
    if (!body.length) throw new CueRelayError(`SRT line ${i + 1}: cue has no text`);
    result.push({ start, end, text: body.join('\n') });
  }
  return result;
}

export function parseCuts(text) {
  let input;
  try {
    input = JSON.parse(inputText(text, 'cuts'));
  } catch (error) {
    if (error instanceof CueRelayError) throw error;
    throw new CueRelayError('cuts: invalid JSON');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).length !== 2 || input.version !== 1 || !Array.isArray(input.remove)) {
    throw new CueRelayError('cuts: expected an object with version: 1 and a remove array');
  }
  return input.remove.map((pair, i) => {
    const where = `cut ${i + 1}`;
    if (!Array.isArray(pair) || pair.length !== 2) {
      throw new CueRelayError(`${where}: expected [start, end]`);
    }
    return { start: parseTime(pair[0], '.', where), end: parseTime(pair[1], '.', where) };
  });
}

function validRange(entry, where) {
  if (!entry || !Number.isInteger(entry.start) || !Number.isInteger(entry.end)
      || entry.start < 0 || entry.end > MAX_TIME || entry.end <= entry.start) {
    throw new CueRelayError(`${where}: start and end must be an increasing nonnegative millisecond pair`);
  }
}

function validateText(text, i) {
  if (typeof text !== 'string' || text.includes('\0') || text.includes('\r')
      || text.split('\n').some(line => blank.test(line))) {
    throw new CueRelayError(`cue ${i + 1}: expected nonblank lines of subtitle text`);
  }
}

function makeProjector(cuts) {
  const ends = [];
  const removed = [0];
  for (const [i, cut] of cuts.entries()) {
    validRange(cut, `cut ${i + 1}`);
    if (i && cut.start < ends[i - 1]) {
      throw new CueRelayError(`cut ${i + 1}: cuts must be sorted and non-overlapping`);
    }
    ends.push(cut.end);
    removed.push(removed[i] + cut.end - cut.start);
  }
  return (time) => {
    // First cut ending after this instant. Completed cuts contribute their
    // prefix length; at most one cut contributes a partial length.
    let lo = 0, hi = ends.length;
    while (lo < hi) {
      const mid = lo + Math.floor((hi - lo) / 2);
      if (ends[mid] <= time) lo = mid + 1;
      else hi = mid;
    }
    const partial = lo < cuts.length ? Math.max(0, time - cuts[lo].start) : 0;
    return time - removed[lo] - partial;
  };
}

/** Cue and cut ranges use integers in milliseconds and are half-open [start,end). */
export function retime(cues, cuts) {
  if (!Array.isArray(cues) || !Array.isArray(cuts)) {
    throw new CueRelayError('cues and cuts must be arrays');
  }
  const project = makeProjector(cuts);
  const summary = {
    format_version: 1, cuts: cuts.length, input: cues.length, output: 0,
    removed: 0, shortened: 0, moved: 0,
  };
  const output = [];
  for (const [i, cue] of cues.entries()) {
    validRange(cue, `cue ${i + 1}`);
    validateText(cue.text, i);
    const start = project(cue.start);
    const end = project(cue.end);
    if (start === end) { summary.removed++; continue; }
    if (start !== cue.start) summary.moved++;
    if (end - start !== cue.end - cue.start) summary.shortened++;
    output.push({ start, end, text: cue.text });
  }
  summary.output = output.length;
  return { cues: output, summary };
}

export function writeSrt(cues) {
  if (!Array.isArray(cues)) throw new CueRelayError('cues must be an array');
  return cues.map((cue, i) => {
    validRange(cue, `cue ${i + 1}`);
    validateText(cue.text, i);
    return `${i + 1}\n${formatTime(cue.start)} --> ${formatTime(cue.end)}\n${cue.text}\n`;
  }).join('\n');
}
