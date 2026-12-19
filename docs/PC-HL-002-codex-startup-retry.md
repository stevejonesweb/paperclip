# PC-HL-002: Native Codex startup retry skills-home cleanup

## Root cause

`prepareIsolatedCodexHome` published the attempt's sealed `skills` directory and
then performed provider/config/auth preparation. If a later pre-session step
failed, the published directory remained. A retry therefore encountered the
fresh-destination guard and failed with `runtime context skills home must be a
fresh destination`.

## Correction

The preparation operation now records ownership only after
`materializeNativeRuntimeSkills` successfully publishes the fresh destination.
If a subsequent pre-session step fails, it releases that attempt-owned snapshot
through `releaseMaterializedNativeRuntimeSkills`, then rethrows the original
error. A destination that existed before the attempt is never removed: the
materializer rejects it before ownership is recorded.

This remains provider-independent and uses the existing materializer lifecycle.
It does not delete a parent directory, weaken freshness validation, reuse a
provider session, or alter execution cancellation/authorization state.

## Qualification

- The deterministic regression fails on the baseline and passes after the
  correction: a managed-provider configuration error leaves no stale snapshot,
  and the next preparation succeeds.
- `runtime-context-materializer.test.ts`: 18/18 passed.
- `codex-app-server-driver.lifecycle.test.ts`: 25/25 passed.
- Server typecheck completed in the Node 24 disposable environment.
- The runner transport suite was attempted but could not start because the
  worktree lacks `packages/paperclip-runner/runner/target/debug/paperclip-runnerd`.
  No runner binary was built for this individual patch; this is an environment
  prerequisite, not a reported PC-HL-002 assertion failure.

## Security and limitations

Cleanup is limited to the exact skills path published by the failing attempt.
Cleanup errors do not mask the original startup error. Separate Codex homes do
not share this path and remain isolated. The transport-level cancellation and
abnormal-process integration tests remain available but require the runnerd
test artifact before they can execute in this worktree.

## Upstream suitability

The change is small, self-contained, and uses existing abstractions. It is
suitable for upstream review after the runner transport lane is executed with
its normal test binary. No upstream issue or pull request has been submitted.

## Follow-up qualification

The next combined staging qualification for PC-HL-001 must reproduce JON-217:
interrupt an SSH/OpenCode execution after it has made uncommitted workspace
changes, create a corrective successor, verify the changes are restored into
the correct workspace, and verify the successor receives fresh valid managed
GitHub authorization.
