# Release notes

- Packaging a release candidate is now several minutes faster per platform: each installer build reuses the compiled Rust dependency artifacts from the previous release instead of compiling every dependency from scratch.
- Release jobs now have time limits, so a build that hangs fails and stops instead of holding the run open indefinitely.
- Overlapping merges into `main` now queue behind the release already publishing, and a duplicate installer build for the same release queues behind the running one instead of overwriting artifacts from the other run.
