# PLAN

## Interactive README
- [x] Move the shared index and README demo to Elm, retain WebAssembly and expose editable commands and recoverable errors. Verify scrolled drag selection in Chromium. (impact: 5, exposure: 10, upfront: 7, carrying: 4, id: 01a294dcf5db71e281104f80c347fc86, done: 2026-12-20T17:23:14.878965168-05:00, commit: d4e0d13)
- [x] Replace the Ghostty text buffer and native blink with xattr_stream 9bc6368. Publish Pages 524cc37 and verify both browser suites against the live guide at 100%, 125% and 200% display scaling. (impact: 5, exposure: 10, upfront: 5, carrying: 3, id: 01a294dcf69e7de8b8db24f87eda2356, done: 2026-12-20T20:24:42.651400442-05:00, commit: 77f9588)
- [x] Verify the MIT editor, renderer and browser checks in xattr_stream 2a8de03. Pin all five source hashes in docs/shared.nix. (impact: 5, exposure: 5, upfront: 2, carrying: 1, id: 01a294e4ee567167865991bd14fda89e, done: 2026-12-20T19:29:19.975552895-05:00, commit: 5035cd4)
