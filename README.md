# CueRelay

**Cut a video without starting its subtitles over.** Give CueRelay the
original SRT and a list of intervals removed from the original video. It
retimes the surviving captions without changing their words.

Here a caption crosses a four-second pause that was removed. After trimming
a five-second intro as well, the caption moves and gets shorter:

```text
Original:  00:00:09,000 --> 00:00:15,000
Edited:    00:00:04,000 --> 00:00:06,000
Caption:   <i>Pour slowly</i>, then wait.
```

CueRelay drops captions inside a cut, clips captions that overlap one, and
moves later captions earlier. Try it on a webinar with the sound check and
break cut out, or on an edited interview that already has subtitles.

[简体中文](docs/zh-CN.md) · [Cut-list and report format](docs/format.md) · [Release notes](RELEASE.md)

## Try it in a minute

Requires **Node.js 22 or later**. From the extracted source, no installation
or network access is needed:

```sh
node examples/demo.js
```

The demo matches the real CLI output byte for byte against the bundled
expected result. It prints 3 retimed captions from the 4 original captions
and a JSON change summary. Input example files stay unchanged. This command
tests SRT alone and needs no FFmpeg.

## Use it on your edit

**This is a subtitle-time transformer, not a media synchronizer.** To
expect a match to the final picture, use the exact removed ranges from
the real edit. The demonstrated recipe uses a zero-start, constant-rate
source and cut points shared by video frames and audio samples **that are
exactly representable in whole milliseconds**. Check the final picture
and audio on both sides of each actual edit. Do not assume that a nominal
cut, a successfully muxed subtitle, or an integer frame number alone
proves sync. See [the 50 ms counterexample and verification scope](docs/sync-limits.md).

Put the removed intervals in a JSON file. These times refer to the original
recording, even after an earlier cut. The start is included; the end is excluded.

```json
{
  "version": 1,
  "remove": [
    ["00:00:00.000", "00:00:05.000"],
    ["00:00:10.000", "00:00:14.000"]
  ]
}
```

Check the changes first:

```sh
node src/cli.js --srt original.srt --cuts cuts.json --summary
```

When the counts look right, write a **new** file, never redirect to either
input file:

```sh
node src/cli.js --srt original.srt --cuts cuts.json > edited.srt
```

CueRelay writes SRT to stdout, or JSON when using `--summary`. It returns
0 on a successful transformation, even when no cues survive. It returns 2
on invalid input and writes no partial subtitle data. Your shell may still
create or truncate the redirect destination even if the command fails, so
use a fresh path. The source files are opened for reading only.

If using the downloadable npm package, locally install it in a Node project
with `npm install --offline ./cuerelay-0.1.0.tgz`. This package has no
dependencies. The equivalent executable is available under
`node_modules/.bin/cuerelay` (or `cuerelay.cmd` on Windows).

## Scope

The tool handles cut-only edits. It does not apply video cuts, detect edits,
translate text, stretch pauses, handle playback speed changes, or move
scenes into a different order. Export SRT in UTF-8; WebVTT, embedded
positioning coordinates, styling formats other than inline markup, and
word-level timing are outside the current scope.

Text and inline markup are preserved; cue numbers and line endings are
normalized. When a caption crosses a removed interval, the remaining parts
touch on the edited timeline, so they stay one cue. CueRelay cannot tell
which words fell inside a cut. Review any shortened captions whose spoken
content was partly removed.

## Library

```js
import { parseSrt, parseCuts, retime, writeSrt } from 'cuerelay';

const { cues, summary } = retime(parseSrt(srtText), parseCuts(cutListJson));
const editedSrt = writeSrt(cues);
console.log(summary);
```

The public functions use integer milliseconds and don't mutate their inputs.
The core uses a binary search over cut end times for each subtitle endpoint.

## Development

```sh
npm test
npm run demo
```

[MIT License](LICENSE) · [Contributing](CONTRIBUTING.md)
