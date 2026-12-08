# Sprint 6 deployment testing

On December 7, 2026, I tested commit `45295d3` on the `server-deployment` branch locally on macOS using Docker Desktop. At the time, the branch was 3 commits ahead of `main` and 0 commits behind. This record summarizes my reported test results; it does not claim these checks were rerun while writing the documentation.

The purpose was to check the restricted synthetic deployment, administrator setup, persistence, and backup/restore process. See the [deployment guide](deployment.md) for instructions and the [README](../README.md) for local startup.

## Earlier university server deployment (December 5)

On December 5, 2026, I successfully deployed commit `249e9cbc90d27c61d5bd4e04d658439a1e229375` to the new Weber State server running Ubuntu 24.04. The restricted Docker deployment used loopback port 8080. I accessed the application through an SSH tunnel, verified frontend and API connectivity, and logged in with a synthetic administrator account. Direct external access to the application port was blocked.

I also verified persistent SQLite storage, created a backup and verified its checksum, and tested restoration in an isolated environment. This was a successful restricted synthetic deployment. The server's current running state and latest deployed commit have not been reconfirmed.

The remaining results below describe the December 7 local regression tests against `45295d3`.

## Automated tests and builds

- Both Docker Compose configuration files validated successfully.
- All 22 backend automated tests passed.
- All 61 Angular automated tests passed.
- Total: **83 automated tests passed, with no failures**.
- Both production Docker images built successfully using `--no-cache`. The uncached build took approximately 52 seconds.
- The production Angular build used Node 22 inside Docker.
- Local Angular automated tests ran on macOS using Node v26.9.0 and npm 11.19.1. They were not run specifically under Node 22; the successful production build under Node 22 does not establish that those tests pass under that version.

## Restricted startup and administrator setup

I started the restricted deployment with a new synthetic database directory. nginx was bound to `127.0.0.1:18080`, and Node had no published host port. The frontend returned HTTP 200, and `/api/` returned `api route working`.

Both `main.db` and `Audit_Log.db` were created successfully. The database files had `600` permissions, and the data directory had `700` permissions.

The administrator creation script rejected invalid password input. Initially, pasting multiple terminal commands together caused a password entry problem. Running the password prompt separately resolved it. The successfully tested Zsh prompt was:

```zsh
read -rs 'admin_password?Enter administrator password: '
```

After entering the password, I ran these commands separately from the prompt:

```bash
printf '%s\n' "$admin_password" | docker compose -f compose.production.yml exec -T node node scripts/create-admin.js pr-test-admin
unset admin_password
```

I successfully created the test administrator and logged in through the browser. General browser smoke testing looked good, but individual feature-level results were not recorded. I then removed and recreated the containers and logged in again, confirming that the administrator account persisted in the host database directory.

## Backup and restore

The backup script ran successfully. It stopped Node, created an archive, generated a checksum and manifest, and restarted Node. The API worked after the backup completed.

SHA256 verification returned `data.tar: OK`. I extracted the archive into a separate directory, and SQLite integrity checks returned `ok` for both restored databases.

I started a separate restored application instance on port 18081. Its API worked, and I successfully logged in using the original administrator credentials. Both test environments shut down successfully. The synthetic databases and backup files were retained locally.

## Limitations and outstanding issues

- The December 7 regression tests took place locally on macOS with Docker Desktop. They do not reconfirm the university server's current state or latest deployed commit; the earlier restricted server deployment was verified on December 5.
- The deployment has not been approved or verified for real student data. It remains intended for synthetic data with restricted loopback or SSH access.
- The inherited API lacks adequate server-side authentication and authorization. Trusted HTTPS is needed before public deployment.
- Angular npm installation reported 68 dependency vulnerabilities: 7 low, 38 moderate, 20 high, and 3 critical. These were not individually investigated or resolved.
- Several deprecated dependency warnings were reported.
- Windows compatibility was not verified.
- Angular automated tests were not run specifically under Node 22, as noted above.
- Detailed manual testing of every administrator, instructor, and student workflow was not completed or recorded.

The results support the basic restricted deployment and recovery workflow tested here. They do not establish public deployment readiness, security for real student data, or complete coverage of application features.
