# os_counters Pages release

GitHub Pages serves only `docs/` on this branch. The source is on `yolo`.
Run `nix build .#readme` there and verify the output with
`node tests/readme.mjs result/README.html`. Publish the contents of that
output directory, including `.nojekyll`, as `docs/` here. Keep the release
checks outside the published directory. Run `nix flake check` and record the
source revision in the release commit.
