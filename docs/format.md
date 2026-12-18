# CueRelay format and rules

## Edit input

The UTF-8 JSON file has two top-level fields: numeric schema `version: 1`
and `remove`, an array of `[start, end]` pairs. Each timestamp is
`HH:MM:SS.mmm` using decimal ASCII digits, with two to four hour digits.
Minutes and seconds are in the range 00–59. No frame counters or dates. Cut values must describe the effective edit; a valid decimal time is not necessarily a shared frame/sample boundary. See [media sync scope](sync-limits.md).
SRT timestamps use a comma before milliseconds instead.

Intervals are half-open [start, end), start must be before end, and cuts
must be sorted by time and non-overlapping. Adjacent cuts and an empty list
are allowed. A reversal or overlap is an error. Cut times refer to the
source timeline, not successively edited timelines. There is no media input
to verify that the endpoints fall within the actual video.

## Mapping

A timestamp maps to its original time minus the length of all removed
material that precedes it. Every point inside a cut maps to the same
seam. Apply this mapping to both cue endpoints:

- If the mapped start and end are equal, discard the cue.
- Otherwise use the two mapped endpoints for one subtitle cue.
- Preserve source cue order and any intentional overlaps. Source cue numbers
  are ignored and output cue numbers are reassigned consecutively.

All math uses integral milliseconds; there is no floating-point rounding
of the timeline. Intended limits are 9,999 hours and 16 MiB per CLI input
file. SRT accepts a UTF-8 BOM and LF, CRLF, or CR. It expects numbered cues
with one timing line and one or more nonblank text lines separated from the
next cue by at least one blank line. Output uses LF and no BOM.

## Summary output

```json
{"format_version":1,"cuts":2,"input":4,"output":3,"removed":1,"shortened":2,"moved":3}
```

- `cuts`: requested intervals, including any that did not overlap a cue.
- `input`, `output`: original and surviving cue counts.
- `removed`: cues wholly cut, so `input = output + removed`.
- `shortened`: surviving cues with a smaller duration.
- `moved`: surviving cues whose **start** moved earlier.
  A cue can be both shortened and moved. A shortened cue can also keep
  its original start, and a moved cue can keep its original duration.

The summary prints one JSON object and a final newline. Programs should
use field names, not field order.
