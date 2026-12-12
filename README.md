# TimeTrackerV2
More documentation is found in the docs folder. See the [deployment guide](docs/deployment.md) and [Sprint 6 deployment testing results](docs/sprint6-deployment-testing.md).
## Time Tracker 23 Hand-Off Document
TimeTracker is Weber State's app for tracking student project time. It supports user registration and basic clock-in/clock-out.

## Startup Instructions
For the first run, open a terminal in `TimeTrackerV2`, where `docker-compose.yml` is located. Use synthetic data.

On macOS or Linux, match the Node container user to the owner of the database directory:

```bash
export APP_UID="$(id -u)" APP_GID="$(id -g)"
docker compose up --build
```

On Windows, run this in PowerShell with the default container UID and GID:

```powershell
docker compose up --build
```

For subsequent starts, run `docker compose up -d`. The `-d` option runs the services in the background. Rebuild with `--build` after changing application source or build inputs. Use the same UID/GID settings when starting the service again on macOS or Linux.

Open `http://127.0.0.1`. nginx serves Angular and forwards `/api` to Node. To check the API, run `curl -fsS http://127.0.0.1/api/`. If port 80 is busy, start with `HTTP_PORT=8081 docker compose up --build` and use `http://127.0.0.1:8081`.

The default database directory is `NodeAPI/database`. The Node container user needs read, write and traverse access to it. To use a fresh test store, create a private directory and set `DATA_PATH` to its absolute path before starting Compose. Leave existing databases in place. Use a backup copy if you need to test with existing data.

#### Create the first administrator
Startup creates the SQLite tables. If your database already has an administrator account, keep using it. You only need these instructions for a database without an administrator you can sign in as. Open a second terminal in `TimeTrackerV2`, using the same Compose environment settings as startup.

Run **only the password prompt** for your shell first. Enter a unique test password of 12–1024 characters and press Enter. The password is hidden. Do not paste the prompt together with the commands that use the password; doing that caused password validation to fail during testing.

Zsh on macOS:

```zsh
read -rs 'admin_password?Enter administrator password: '
```

Bash on Linux:

```bash
IFS= read -r -s -p 'Enter administrator password: ' admin_password
```

PowerShell on Windows:

```powershell
$admin_password = Read-Host -Prompt 'Enter administrator password' -AsSecureString
```

After entering the password and returning to the shell prompt, run the commands for your setup. For local Docker development:

```bash
printf '%s\n' "$admin_password" | docker compose exec -T node node scripts/create-admin.js local-admin
unset admin_password
```

For the restricted deployment, use this block instead:

```bash
printf '%s\n' "$admin_password" | docker compose -f compose.production.yml exec -T node node scripts/create-admin.js pr-test-admin
unset admin_password
```

On Windows:
```powershell
$plain = [System.Net.NetworkCredential]::new('', $admin_password).Password
$plain | docker compose exec -T node node scripts/create-admin.js local-admin
Remove-Variable plain, admin_password
```

`local-admin` and `pr-test-admin` are example usernames. There is no default account. The script rejects a duplicate username without replacing it. The Zsh prompt and restricted deployment command were successfully tested; the Bash prompt uses Bash's syntax and was not separately recorded as tested.

## Application Stack and Development Tools

### Application Stack
- **SEAN (SQL, Express, Angular, Node)**
- Front End: Angular 18
- Back End: Node.js 22 with Express
- Database: SQLite3


### Development Tools
- **VSCode**: [Download](https://code.visualstudio.com/download)
  - Extensions: SQLite by alexcvzz (allows running and testing queries through VSCode)
- **SQLite3**: [Download](https://www.sqlite.org/download.html)
- **NodeJS**: [Download](https://nodejs.org/en/download/)
- **Docker Desktop**: [Download](https://www.docker.com/products/docker-desktop) (Optional, depending on setup)
- **RESTer Chrome Extension**: [Download](https://chromewebstore.google.com/detail/rester/eejfoncpjfgmeleakejdcanedmefagga?pli=1) (for HTTP requests)
- **Command Line Installation**: Run `npm ci` in `Angular` to install the project’s Angular CLI. The npm commands below use that version.

## Configuring Node/Angular Servers Using Docker

### Steps for Package/Docker Image Installation:
1. Clone the repository.
2. Install Docker Desktop with Docker Compose. On Windows, use a Docker Desktop setup that supports Linux containers, such as its WSL 2 backend. The images include Node and SQLite.
3. Ensure Docker Desktop is running.
4. Go to `TimeTrackerV2` and follow [Startup Instructions](#startup-instructions).
5. When both containers are up, open `http://127.0.0.1`. Use `docker compose ps` to check container status.
6. To remove the development containers, run `docker compose down`. The host database directory stays in place.

This setup was tested on macOS and Linux. Windows Docker Desktop and its directory permissions were not tested. Start with the default container UID/GID and check Docker Desktop file sharing and directory permissions if Node cannot write to the database directory.

### Starting/Stopping NodeJS and Angular Servers:
#### Using Docker Desktop
- Open the Containers tab, find the TimeTracker Compose project (normally `timetrackerv2`), and use the Start or Stop controls.

#### Using Terminal
- Ensure Docker Desktop is running.
- Navigate to `TimeTrackerV2` in the repository.
  - Start with `docker compose up -d` or `docker compose up`.
  - Stop with `docker compose stop`, or press Ctrl+C in the terminal running Compose in the foreground.

### Alternate Installation and Startup Method (Local Hardware):
Install Node.js 22 and run the apps in separate terminals from `TimeTrackerV2`:

```bash
# Terminal 1
cd NodeAPI
npm ci
npm start
```

```bash
# Terminal 2
cd Angular
npm ci
npm start
```

Open `http://localhost:4200`. The Angular development server forwards `/api` to Node at `127.0.0.1:8080`. Stop the Docker workflow first because it uses the same API port by default.

Node uses `NodeAPI/database` unless you set `DATA_DIR` to an existing absolute path you can write to. If you set it, use the same value for startup and admin creation. From `NodeAPI`, use the password prompt above and pipe the result to `node scripts/create-admin.js local-admin` in place of the Docker command. Give each running instance its own data directory.

#### Using Windows PowerShell
1. From `TimeTrackerV2`, install the locked dependencies with `npm ci` in `NodeAPI` and `Angular` as shown above. The older `.\Install_Packages.ps1` uses `npm install`.
2. Back in `TimeTrackerV2`, run `.\Start_Servers.ps1` to launch the two npm start commands. If PowerShell blocks the script, check `Get-ExecutionPolicy -List` and follow your machine's policy. You can also run the npm commands directly.

The inherited PowerShell launchers were not tested.

## Restricted Server Deployment
The local setups above use HTTP on loopback. The old repository certificates are expired and should not be installed or trusted.

On December 5, 2026, TimeTracker was successfully deployed to the Weber State Ubuntu 24.04 server using commit `249e9cbc90d27c61d5bd4e04d658439a1e229375`, with restricted loopback access on port 8080 through an SSH tunnel. The December 7 tests used commit `45295d3` locally on macOS. See the [testing record](docs/sprint6-deployment-testing.md) for both milestones. The server's current running state and latest deployed commit have not been reconfirmed.

To run a restricted Ubuntu synthetic test, use `compose.production.yml` with an existing, writable absolute data directory. Its defaults mount `/srv/timetracker/data/test` at `/data` and publish nginx only at `127.0.0.1:8080`. Node has no published port. Connect by SSH forwarding, for example:

```bash
ssh -N -T -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:18080:127.0.0.1:8080 USER@SERVER
```

Open `http://127.0.0.1:18080` while the tunnel is open. Keep the SSH-only instance restricted to trusted operators using synthetic data. Before using real accounts or student data, implement server-side authentication and authorization, set up trusted HTTPS, and get university approval. Public deployment and real student data remain outstanding, along with dependency security issues.

## Application Components
- **Components Overview**: Located under `TimeTrackerV2/Angular/src/app`. This list comes from the earlier hand-off. The usage notes for older components are historical.
- **Specific Components**:
  - `add-courses`: Not used; course addition is handled in the courses component.
  - `add-student-project`: Allows instructors to add students to projects. It sorts students by their project enrollment status.
  - `admin-evals`: Currently not in use.
  - `assign-evals`: Enables instructors to assign evaluations to projects. Accessible via the “Assign Evals” button on the course page for instructors.
  - `changepassword`: This functionality is incorporated in the `resetpassword` component; currently unused and unfinished.
  - `course`: Displays all projects and students within a course.
  - `course-reports`: Shows detailed report data about students, their project engagements, and their total contribution time.
  - `courses`: Viewed by students for registering, dropping, and searching courses.
  - `create-course`: Allows instructors to create new courses, accessible through the navbar or dashboard.
  - `create-project`: Enables instructors to add new projects to courses, accessible from the course page.
  - `dashboard`: Home page post-login, displaying different information based on user roles: admin, instructor, and student.
  - `edit-course`: For instructors to edit course details, accessible via the course page.
  - `edit-profile`: Allows users to edit their bios, contact information, and pronouns.
  - `edit-project`: Enables instructors to edit project details and set project status (active/inactive).
  - `edit-timecard`: Allows instructors to modify time entries made by students in the project history section.
  - `eval`: Accessed by students when an evaluation is due, indicated by a button on their dashboard.
  - `group`: Not used; group functionality is integrated within the project component.
  - `inactive-courses`: Lists past courses marked as inactive by the instructor.
  - `login`: The main login page for all users.
  - `manage-evals`: Used by instructors to edit and create new evaluations, accessible via the dashboard.
  - `navigation`: Utilized for debugging to access routes to all pages and components.
  - `pipes`: Parses time in milliseconds into hours, minutes, and seconds.
  - `project`: Displays time log information for groups; users can view and add time entries for their projects.
  - `register`: Registration page for new users to create student or instructor accounts.
  - `resetpassword`: Enables users to reset their own passwords. Admins can also reset passwords for other users.
  - `user`: Currently not in use.
  - `user-profile`: Displays the user’s name, pronouns, contact, and bio. Accessible through the navbar.
  - `users`: Allows admins to view and manage all users, including setting active/inactive status and changing user types.
  - `view-eval`, `view-evals`: Currently not in use.
  - `view-report`: Gathers all timecard information for each student in a project.


