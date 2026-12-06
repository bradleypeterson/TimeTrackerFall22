# TimeTrackerV2
More documentation is found in the docs folder, 
## Time Tracker 23 Hand-Off Document
This is a pure Angular version of Weber State's TimeTracker App. Currently supports user registration and basic clock-in/clock-out.

## Local development

Use synthetic data. The application has Angular 18, Node.js 22, and SQLite. The browser uses HTTP on loopback for either workflow. Start only one workflow at a time because both use port 8080 for the API.

### Docker Compose

From `TimeTrackerV2`, run:

```bash
export APP_UID="$(id -u)" APP_GID="$(id -g)"  # macOS/Linux, match the host data owner
docker compose up --build
```

Open `http://127.0.0.1`. Use `HTTP_PORT=8081 docker compose up --build` if port 80 is busy, then open `http://127.0.0.1:8081`. On Docker Desktop for Windows, start with the default container UID and GID. If startup reports a permissions error, check directory sharing and ownership.

By default the backend uses the existing `NodeAPI/database` directory. It must be writable by the configured container user. To work with a fresh store, create a private directory and set `DATA_PATH` to its absolute path before starting. Keep existing database files in place and use a backed-up copy for testing. Source changes require a rebuild.

In another terminal, from `TimeTrackerV2`, create the first administrator:

```bash
# Bash or Zsh. Enter a unique password of at least 12 characters.
printf 'Administrator password: ' >&2
IFS= read -rs admin_password
printf '\n' >&2
printf '%s\n' "$admin_password" | docker compose exec -T node node scripts/create-admin.js local-admin
unset admin_password
```

Startup never creates a default account. The command rejects an existing username without replacing the account.

### Separate Angular and Node processes

Install Node.js 22. From `TimeTrackerV2`, use separate terminals:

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

Open `http://localhost:4200`. Angular proxies `/api` to Node at `127.0.0.1:8080`. The PowerShell `Start_Servers.ps1` also starts these npm entry points after dependencies are installed.

Node uses the existing `NodeAPI/database` directory unless you set `DATA_DIR` to an existing absolute writable directory. For an isolated store, use the same `DATA_DIR` when starting Node and creating its administrator. From `NodeAPI`, use the password prompt above and pipe the result to `node scripts/create-admin.js local-admin` instead of `docker compose exec`. Never point both running workflows at the same database directory.

For a restricted deployment, use the separate `compose.production.yml` and a dedicated data mount. Production requires an explicit absolute writable `DATA_DIR`.

## Application Components
- **Components Overview**: Located under `TimeTracker23\TimeTrackerV2\Angular\src\app`.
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


