# PC-HL-001: Reliable execution continuation

## Root cause

Fresh continuation already fenced the interrupted run and recorded
`replacementDenied: fresh_continuation`, but a resultless native finalization
could remain in a non-terminal phase such as `observed` or
`resuming_session`. Its expired lease and control deadline then continued to
look active to monitor scheduling and recovery sweeps. A later successor could
therefore be admitted while the predecessor still blocked future work.

## Correction

When fresh continuation supersedes a stopped run, a resultless non-terminal
coordinator is settled atomically as `terminal_failure` / `blocked`, its lease
and retry deadlines are cleared, and the heartbeat run is synchronized to
`terminal_failure`. The existing write-fence and isolated-workspace behavior
remain unchanged. Readers also ignore historical resultless coordinators that
already carry a non-empty replacement marker, so older records do not require a
data migration.

Only resultless coordinators are settled. Committed coordinators, coordinators
with accepted results, and live or unsuperseded recovery remain blocking. This
preserves duplicate-successor prevention and late-writer fencing.

## Authorization and workspace implications

Successor authorization remains run-scoped: continuation does not copy a
predecessor GitHub capability. The normal successor preparation path mints a
fresh managed capability and existing authorization checks reject revoked or
mismatched capabilities. The existing workspace recovery path either restores
verified saved work or selects a new isolated workspace when predecessor
termination is unproven; this patch does not weaken that decision.

## Verification

The new regression was run red before the correction and green after it. The
affected continuation and monitor suites passed 153/153 tests, including
successor idempotency, uncertain predecessor termination, workspace fencing,
corrective-message delivery, cancellation and recovery scheduling. Existing
managed GitHub authorization suites passed 40/40 tests, including successor
re-arming, run-scoped capabilities and revoked-access behavior. Server
typecheck passed under the repository's Node 24 toolchain.

## Upstream suitability and limitations

The change is provider-independent and uses the existing native finalization,
heartbeat scheduling and recovery abstractions. It is suitable for an upstream
issue/PR after review, but no upstream submission has been made. Provider
session continuity is intentionally outside this patch; it remains covered by
existing native runtime tests and is not changed here.

## Staging lifecycle stop-proof follow-up

The 2026-12-23 staging run exposed a second continuation blocker. Its legacy
run was terminal and cancellation-acknowledged, and its SSH workspace lease
was expired, but the agent lifecycle deferred `pausing` as
`remote_stop_unconfirmed`. The SSH environment records a workspace URI as its
provider lease identity; it does not own a sandbox task or implement a lease
stop API that could issue a provider-bound stop receipt. The pinned upstream
baseline has the same stop blocker and SSH lease behavior. The downstream
correction accepts the run's acknowledged stop only when the run is legacy,
cancelled and settled, and every associated SSH lease is expired. Unacknowledged
SSH runs and other remote providers still require their existing bound receipt.

The live corrective comment itself was accepted but not interpreted as an
interrupt because the maintenance caller supplied a non-UUID
`clientRequestId`. Paperclip's headless compatibility interceptor accepted
that ID and omitted canonical `interrupt`/`resume` controls. The staging helper
now uses a valid canonical UUID. The existing route regression uses a UUID and
verifies the active-run fallback and cancellation call; the malformed-ID
routing cause is recorded in the private maintenance qualification report.
