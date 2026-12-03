# Project Health

## Before merging

- Use a topic branch and a pull request. Keep secrets, runtime data, and
  generated output out of both Git and image contexts.
- Run `npm ci` and `npm test` from a clean checkout. Commit the npm lockfile
  with dependency changes. Check CI on Node 22 and 24 and wait for the
  non-root Docker smoke test. Compare the passage of tests to the exact
  commit proposed for merge.
- Review grouped Dependabot updates for behavior changes. Keep major
  upgrades separate and verify their migration notes and runtime tests.
- In repository settings, require a PR and the CI and container checks on
  `master`. Do not change branch protections or merge as part of a code
  check. Enable GitHub security alerts where available.

## Before deploying

- Confirm the platform has the persistent volume and valid authentication
  configuration. Take and verify a state backup before a risky migration.
- Check `/health` while starting a replacement and `/health/live` after it
  starts. Failure on readiness but not liveness points to local storage or
  shutdown, not necessarily a dead process. Inspect deployment logs and
  the volume mount rather than repeatedly restarting a healthy process.
- Use sandbox credentials to verify sign-in, seller account isolation,
  billing behavior, and marketplace publishing separately. A passing
  readiness probe does **not** certify those workflows.
