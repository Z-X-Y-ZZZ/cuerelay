# CueRelay v0.1.0 · limited pre-release

Retimes existing SRT subtitles after cut-only edits. Pass an original SRT and
the intervals removed from the recording. CueRelay shifts the surviving
captions, reports what changed, and leaves both input files untouched.

- Supports adjacent cuts, preserves overlapping SRT cue intervals, and handles UTF-8 text and times beyond 24 hours. Playback and rendering of overlapping subtitles are not guaranteed.
- Requires Node.js 22+; no package dependencies or external video tools.
- Supports JSON summary mode and consistent CLI failure behavior.

Download the source ZIP, extract it, then run `node examples/demo.js` for a
verified four-to-three-caption edit. To install the package locally in a
Node project, use `npm install --offline ./cuerelay-0.1.0.tgz`.

The CLI performs millisecond arithmetic on your edit intervals. It cannot
verify that the video editor kept those exact frames or samples. The
[media checks and a 50 ms counterexample](docs/sync-limits.md) cover a narrow
constant-frame-rate, zero-start recipe with exact shared cut boundaries; they
are not a guarantee for arbitrary editors, variable frame rates, or playback.

Review shortened captions manually: the tool can locate surviving time
spans, not detect which spoken words were removed.
