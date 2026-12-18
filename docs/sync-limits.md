# Scope: correct subtitle times are not proof of media sync

CueRelay consumes a UTF-8 SRT and sorted, non-overlapping removed
intervals in the **original** timeline, with start included and end
excluded. It does not load media, choose the actual edit points, check
duration or look at the rendered output. Use a fresh output filename;
even a failed CLI command does not protect a shell's redirect target.

## Verified media recipe

The demonstration uses fully generated colour blocks and tones (no
third-party footage, audio or bundled font). The tested source starts at
zero, runs at a fixed **20 fps**, and uses **48 kHz** audio. Cuts at actual
boundaries shared by video and audio also need to be **exactly representable
in integer milliseconds** when you pass them to CueRelay. The example removes
[2.00, 3.00) and [6.00, 8.00) seconds from the original 12-second timeline.

- The 9-second output preserves 180 exact source frames and 432,000 retained
  uncompressed PCM samples in the lossless edit. That is not a bit-exact
  claim about the lossy AAC track.
- At the 2.00 s and 5.00 s output seams, the boundary-cue track switches
  exactly once; the spanning title remains continuous from 1.00 to 6.50 s.
  Two cut-only captions disappear. Each track shows text on 110 decoded
  frames; extracting the muxed SRT was checked separately.
- Verified locally on Linux with FFmpeg 7.1.6 and Node 24.24.0. The media
  pack uses a compatible player or FFmpeg with the specific encoders and
  libass listed in its README; these are not needed by the SRT-only CLI.

## Counterexample: a cut between frames

A separate synthetic 10 fps / 48 kHz source puts the first flash, tone and
cue together at original time 1.000 s. When cutting the first 600 ms, all
arrive at 400 ms in the output. When cutting the first **550 ms**, the
actual video still starts on the source frame at 600 ms. The flash arrives
at 400 ms, but the tone and correctly muxed subtitle arrive at 450 ms.
Matching the extracted subtitle does not resolve this **measured 50 ms
difference**. It is not a fixed offset to subtract.

## Before applying this to footage

1. Obtain cut ranges from the **actual** edit, not from requested positions
   alone. Verify that the effective video and audio boundaries can be
   expressed by those same millisecond ranges.
2. Compare the last and first visible/sounding landmarks at every cut in
   your final export. If the streams disagree, fix the edit or verify the
   mapping separately instead of rounding or applying a blanket offset.
3. Review shortened text if the original sentence included deleted words.
   No speech recognition, reordering, stretching or media resampling is
   performed.

Variable frame rate, non-zero source starts, keyframe/stream-copy seeking,
only approximately frame-aligned cuts, complex caption layout, and playback
on other devices or arbitrary editors remain unverified. Mathematical SRT
retiming is distinct from a guarantee about any of those workflows.
