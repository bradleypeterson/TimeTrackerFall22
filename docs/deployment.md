# TimeTracker deployment guide

This guide is for future capstone teams running synthetic test data. The restricted deployment configuration uses loopback or an SSH tunnel. It is not ready for public access or real student data: the inherited API needs adequate server-side authentication and authorization, trusted HTTPS is needed before public deployment, and university approval is still required for real data.

The repository contains tracked TLS private keys in its certificate folders. Do not reuse these keys for an actual public deployment; use newly issued certificates and private keys kept outside Git.

See the [README](../README.md) for local startup and earlier groups' documentation. TimeTracker was successfully deployed to the Weber State Ubuntu 24.04 server on December 5, 2026, using commit `249e9cbc90d27c61d5bd4e04d658439a1e229375`, with loopback port 8080 and SSH access. The December 7 regression tests used commit `45295d3` locally on macOS with Docker Desktop. The [Sprint 6 testing record](sprint6-deployment-testing.md) distinguishes both milestones. The server's current running state and latest deployed commit have not been reconfirmed. Dependency security issues also remain outstanding.

## How the application runs

Angular provides the browser interface. Docker builds Angular into static files, which nginx serves. nginx forwards requests starting with `/api` to the Node/Express service on internal HTTP port 8080. Node reads and writes two SQLite files: `main.db` for application data and `Audit_Log.db` for audit entries. There is no separate database container.

The two Compose files serve different purposes:

- `docker-compose.yml` is for local development. nginx defaults to `127.0.0.1:80`, and Node is also available at `127.0.0.1:8080`. The default database folder is `NodeAPI/database`. Source changes require rebuilding the images.
- `compose.production.yml` is for restricted synthetic deployment. nginx defaults to `127.0.0.1:8080`; Node has no published host port. It uses a separate database directory, automatic container restarts unless stopped, and limited log file sizes. It targets Linux AMD64, including when built through Docker Desktop on a Mac.

Both Docker workflows build Angular using Node 22 and serve it through nginx. For development without Docker, the README explains running Node and Angular separately; the Angular development server forwards `/api` to `127.0.0.1:8080`.

## Software and settings

Use Docker with the Compose v2 command (`docker compose`), with Docker running and your account allowed to use it. Docker Desktop was used for the macOS tests; Linux needs Docker Engine and Compose. Image builds need network access to download base images and npm packages. Node and npm are included in the images, so you do not need a host Node installation for this workflow.

The commands below use Zsh on macOS or Bash on Linux. Backups need Bash, `tar`, and either `sha256sum` (Linux) or `shasum` (macOS). Checks use `curl`; restore integrity checks need the `sqlite3` command. An SSH client and authorized server account are needed for a tunnel. Windows compatibility was not verified.

Run Compose commands from the repository's `TimeTrackerV2` directory. Keep the same exported settings for later starts, admin creation, and backups; exports only last in the current terminal. Reapply them if you open another terminal.

- `DATA_PATH` is the absolute host directory containing both databases. Restricted Compose defaults to `/srv/timetracker/data/test`; local Compose defaults to `./NodeAPI/database`. The directory must already exist and be writable by the container user.
- `APP_UID` and `APP_GID` select the Node container's user and group. Restricted defaults are `1002:1002`; local defaults are `1000:1000`. Do not assume those IDs match your account or the data owner.
- `HTTP_PORT` selects nginx's host port. The example below uses 18080 to avoid the usual local API port.
- `DEV_API_PORT` changes the published Node port in local Compose only; its default is 8080.

Compose sets `DATA_DIR=/data` inside Node and mounts `DATA_PATH` there. It also sets `NODE_ENV` to `production` or `development`. These are different from host settings: exporting `DATA_DIR` on the host does not select the Compose database folder. For Node running directly on the host, `DATA_DIR` must be an existing writable absolute directory; without it, development uses `NodeAPI/database`. Production Node requires `DATA_DIR`.

## Prepare, build, and start

Use a new synthetic directory rather than an existing database. These example folders are under your home directory, outside the checkout; they are not a prescribed university installation path. If using the configured `/srv/timetracker/data/test` directory on an authorized server, use its actual owner's IDs and confirm permissions before startup.

From `TimeTrackerV2`:

```bash
export APP_UID="$(id -u)" APP_GID="$(id -g)"
export DATA_PATH="$HOME/timetracker-synthetic/data"
export HTTP_PORT=18080
mkdir -p "$HOME/timetracker-synthetic"
mkdir -m 700 "$DATA_PATH"
```

`mkdir -m 700` creates a directory accessible only to its owner. If it already exists, stop and check its contents and ownership; choose a different new folder for a fresh test. Do not delete or overwrite existing databases. On Linux, the directory owner must match the selected container user. Avoid making the directory writable by everyone to bypass a permission error.

Validate the configuration, build both images, and start in the background:

```bash
docker compose -f compose.production.yml config --quiet
docker compose -f compose.production.yml build
docker compose -f compose.production.yml up -d
```

For an uncached build, use `docker compose -f compose.production.yml build --no-cache` instead of the build command above. This rebuilds image layers and takes longer.

Check startup and recent logs:

```bash
docker compose -f compose.production.yml ps
docker compose -f compose.production.yml logs --tail=100 node nginx
curl -I "http://127.0.0.1:${HTTP_PORT}/"
curl -fsS "http://127.0.0.1:${HTTP_PORT}/api/"
ls -ld "$DATA_PATH"
ls -l "$DATA_PATH/main.db" "$DATA_PATH/Audit_Log.db"
```

Expect both containers to stay running, the frontend to return HTTP 200, and the API to return `api route working`. Node should have no published host port; nginx should show a `127.0.0.1` binding. Startup creates both database files. New files should have owner-only read/write permissions (`600`), and this example directory should have `700` permissions. Startup does not fix permissions on existing files.

Open `http://127.0.0.1:18080` for this example. An HTTP response confirms basic connectivity; also check the page in a browser and sign in after creating an administrator. These checks do not cover every application workflow.

## Create the initial administrator

There is no default account. Follow the [README administrator instructions](../README.md#create-the-first-administrator), using the separate Zsh or Bash prompt, then the restricted deployment command with `-f compose.production.yml`. Run it from `TimeTrackerV2` with the same settings as startup. Use synthetic credentials and keep the password out of command history and documentation. The script takes the password through standard input and rejects invalid input or a duplicate username without replacing the existing account.

For local Docker development, use the README's command without `-f compose.production.yml`. For Node running directly on the host, run from `NodeAPI` with the same `DATA_DIR` as startup: after the separate password prompt, pipe the password to `node scripts/create-admin.js local-admin`, then unset the variable as shown in the README.

## Connect through SSH

When the application runs on a remote server, run the tunnel command on your own computer. Replace `USER@SERVER` with your authorized SSH account and host; these are placeholders. For the restricted Compose default server port of 8080:

```bash
ssh -N -T -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:18080:127.0.0.1:8080 USER@SERVER
```

Keep that terminal open and browse to `http://127.0.0.1:18080` on your computer. SSH forwards that local port to the server's loopback port. If the server uses `HTTP_PORT=18080` as in this guide's example, change the last `8080` in the forwarding argument to `18080`. Choose a different first port if your computer is already using 18080. Press Ctrl+C to close the tunnel; the server containers continue running. Do not change the Compose binding to a public address to work around a tunnel problem.

## Stop, restart, and keep data

From `TimeTrackerV2`, with the same settings:

```bash
docker compose -f compose.production.yml stop
docker compose -f compose.production.yml start
```

`stop` stops the containers and `start` starts those existing containers again. To restart running services, use `docker compose -f compose.production.yml restart`. To remove containers and their Compose network, use `docker compose -f compose.production.yml down`; recreate them with `docker compose -f compose.production.yml up -d`. Rebuild first after source changes.

Both databases live in the host directory mounted at `/data`, outside the containers. Removing or rebuilding containers leaves that directory in place. Keep the same `DATA_PATH` to keep the accounts and records. A different empty directory starts a different database, which can look like lost data. Never point two running application instances at the same directory.

## Back up and verify

The existing `scripts/backup.sh` stops Node briefly so both databases can be copied together, archives the entire data directory (including SQLite sidecar files), writes a checksum and manifest, and restarts Node if it was running. nginx stays up, but API requests can fail during the pause. Do not run other database writers during the backup.

Run from `TimeTrackerV2` in the same terminal environment as startup:

```bash
bash scripts/backup.sh "$HOME/timetracker-synthetic/backups"
curl -fsS "http://127.0.0.1:${HTTP_PORT}/api/"
```

The backup directory must be absolute and outside the data directory. Your account needs access to Docker and permission to read the databases and write backups. On a server needing elevated access, the script supports running with `sudo`, but make sure the required Compose environment settings are passed explicitly; `sudo` may discard your exports. Do not assume its default IDs match the data owner.

The script prints the completed backup directory. It contains `data.tar`, `SHA256SUMS`, and `manifest.txt`. The manifest records the capture time, Git HEAD (or `unknown`), container image ID, and backup method; it does not establish that the working tree was clean.

Set `BACKUP_DIR` to the exact completed directory printed by the script; replace this placeholder:

```bash
export BACKUP_DIR="/absolute/path/to/completed/backup-directory"
```

On Linux, verify it with:

```bash
(cd "$BACKUP_DIR" && sha256sum -c SHA256SUMS)
```

On macOS, use:

```bash
(cd "$BACKUP_DIR" && shasum -a 256 -c SHA256SUMS)
```

Expect `data.tar: OK`. A checksum checks the archive against the saved checksum; it does not prove database integrity or that the application can use the restored data. Keep databases and archives outside Git. Before relying on real data, arrange an approved off-server backup destination and retention plan.

## Restore into a separate directory

Only restore an archive you trust, after checksum verification succeeds. Leave the original directory and backup unchanged. From `TimeTrackerV2`, create a new empty restore directory, extract the archive, and check both databases before starting an application against them:

```bash
export RESTORE_PATH="$HOME/timetracker-synthetic/restored-data"
mkdir -m 700 "$RESTORE_PATH"
```

If `mkdir` fails because the directory exists, choose a new empty directory before continuing. Then run:

```bash
tar -xf "$BACKUP_DIR/data.tar" -C "$RESTORE_PATH"
sqlite3 -readonly "$RESTORE_PATH/main.db" 'PRAGMA integrity_check;'
sqlite3 -readonly "$RESTORE_PATH/Audit_Log.db" 'PRAGMA integrity_check;'
```

Each integrity check should return `ok`. Check that the restored files are readable and writable by `APP_UID:APP_GID`; extraction does not guarantee the right ownership when restoring under another account. Do not start the restored instance if verification fails.

Use a separate Compose project and port to keep the restore test apart from the original instance. This uses the already-built images:

```bash
DATA_PATH="$RESTORE_PATH" HTTP_PORT=18081 docker compose -p timetracker-restore -f compose.production.yml up -d --no-build
docker compose -p timetracker-restore -f compose.production.yml ps
curl -fsS http://127.0.0.1:18081/api/
```

Open `http://127.0.0.1:18081` and sign in using the original synthetic administrator credentials. Do not create a replacement administrator to check persistence. Then stop and remove only the restore containers:

```bash
DATA_PATH="$RESTORE_PATH" HTTP_PORT=18081 docker compose -p timetracker-restore -f compose.production.yml down
```

The restored files remain. The one-command assignments above do not change your exported original `DATA_PATH` or `HTTP_PORT`. This is a recovery test, not instructions to replace live or historical data. If backing up a custom project such as this restore instance later, set `COMPOSE_PROJECT_NAME` to its project name for the backup script; it defaults to the regular restricted project otherwise. The script also accepts `COMPOSE_FILE` to select a different Compose file.

## Basic troubleshooting

- **Node exits or cannot open SQLite:** Check Node logs, the absolute `DATA_PATH`, directory ownership, `APP_UID`/`APP_GID`, and directory read/write/traverse access. Compose deliberately refuses to create a missing bind directory. Do not delete the database as a fix.
- **Port already in use:** Choose another `HTTP_PORT`, keep it exported for later commands, and update browser and tunnel ports. Local Compose also publishes `DEV_API_PORT`; stop the other API or change that port if needed.
- **Frontend loads but API fails or nginx returns 502:** Check `ps` and Node logs first. Node must finish database initialization before it can answer. nginx starting does not prove Node is ready. Retry once Node is running; after recreating Node, restart nginx if proxy errors continue.
- **Administrator password rejected:** Run the correct shell's password prompt alone, enter a single line of 12–1024 characters, then run the pipe command separately. After a failure, prompt again because `unset` cleared the variable. A duplicate username is rejected without updating the account.
- **Accounts appear missing:** Confirm the actual bind mount is the intended data directory. Do not create new accounts until you rule out selecting the wrong database.
- **Backup fails:** Read the script output and check status/logs to make sure Node restarted. Partial backups are left in `.partial-*` directories for diagnosis. Use only completed backups that pass verification. If a lock exists, confirm no other backup is running before considering it stale; do not remove it blindly.
- **Tunnel does not open:** Check the SSH account/host, server loopback port, and whether your local forwarding port is free. Keep access restricted while investigating.
