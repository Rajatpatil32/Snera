# Automatic Invitations releases

The Store already uses its own pinned release controller. The Invitations API and FFmpeg worker are independent services. This second controller polls the same approved GitHub main branch, shares the Store's deployment lock, and builds only when the Invitations subtree changes.

## One-time enrollment (authorized VPS operator)

The first enrollment is deliberately separate from a Git push: only an authorized operator can install a root-owned systemd timer. Never execute an unreviewed pulled script as root. Review this change and run the controller tests in a non-production workspace:

    python3 -m unittest discover -s deploy -p 'test_invitations_release.py'
    node --test invitations/tests/release.test.js

Use the reviewed exact controller file in a root-owned location. First use its read-only `plan` operation. Specify the exact full SHA of the currently deployed invitation sources, if it is not the latest Git main revision. It compares every managed source file and rejects unexpected top-level entries, symlinks, and live-only edits; no production application is replaced. If there is source drift, reconcile it rather than discarding manually deployed designs or assets. A verified exception is permitted only when an explicit SHA-256 fingerprint of the entire live baseline is provided as the second argument to `plan` and `enroll` after read-only review: the only allowable differences are older test/deploy helpers and the exact absence of the already-approved market script on the two public landing pages. All other runtime sources and assets must match; extra files and symlinks are rejected. The live baseline digest is kept until automatic promotion, and the existing release is retained for rollback.

Only after the plan succeeds, run the same reviewed controller's `enroll` operation with the same baseline SHA. This creates a dedicated root-owned `/var/www/snera-invitations-releases` staging/rollback parent and writes and enables the separate pinned timer; existing Store paths, ownership, service definitions, environment and database configuration stay unchanged. The next main push changing Invitations will trigger the normal automated release. No separate computer, SSH session, or upload is needed for routine releases once enrollment succeeds.

The controller reuses the existing root-owned Store controller's read-only Git transport, unprivileged build, and atomic directory exchange. It does not execute Git-controlled code as root. It verifies that both existing service users, working directories, runtime, and external shared data directory match the expected production topology. It refuses an incompatible server layout instead of changing system configuration.

## Automatic release checks

- A changed invitation subtree is staged with clean dependency installation and checks/tests using no production credentials.
- The existing API and worker are stopped gracefully, then the directories are exchanged atomically.
- The localhost and public health responses must report the new short SHA and unchanged checkout availability; template and public pages must respond, and the worker must stay active.
- If promotion fails, the previous release is restored; the pending transaction journal also supports recovery on the next poll if the controller is interrupted. Two failures of one revision stop automatic retries until a new fix is pushed.
- Existing database, persistent renders, merchant configuration, production credentials, and service settings are not copied or mutated. No payment, email, or customer order is created by release smoke checks.
- Manual rollback uses the installed controller's `rollback` operation and pauses this timer. It does not affect the Store timer.

Public confirmation after activation: https://snera.in/invitations/api/health must report `status: ok`, the new `release` SHA prefix, and the same `checkoutEnabled` value. A source commit or passing local test is not proof that the VPS timer is enrolled. Verify the systemd timer and both services on the actual host before declaring the automatic release live.
