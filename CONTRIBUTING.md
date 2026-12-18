# Contributing

Add a short synthetic SRT and exact cut list for timing problems.
Don't include private recordings or captions. Tests compare the optimized
mapping to an independent per-millisecond reference for small timelines.

Run `npm test` and `npm run demo` with Node.js 22 or newer. Add a check when
changing the timeline semantics or public summary fields. Keep the core
pure and the CLI dependency-free.
