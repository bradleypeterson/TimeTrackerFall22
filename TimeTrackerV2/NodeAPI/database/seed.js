const ConnectToDB = require('./DBConnection');
const ConnectToAudit = require('./create_audit');

const exec = (db, sql) => new Promise((resolve, reject) => {
    db.exec(sql, error => error ? reject(error) : resolve());
});
const all = (db, sql) => new Promise((resolve, reject) => {
    db.all(sql, [], (error, rows) => error ? reject(error) : resolve(rows));
});
const close = db => new Promise((resolve, reject) => {
    db.close(error => error ? reject(error) : resolve());
});

// Existing tables/triggers are retained. Startup never creates or replaces users.
const schema = `
CREATE TABLE IF NOT EXISTS Users(
        userID INTEGER PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        firstName TEXT NOT NULL,
        lastName TEXT NOT NULL,
        type TEXT NOT NULL,
        isApproved BOOL NOT NULL,
        isActive BOOL NOT NULL,
        salt TEXT NOT NULL
        );

CREATE TABLE IF NOT EXISTS Profiles(
        userID INTEGER NOT NULL,
        pronouns TEXT,
        bio TEXT,
        contact TEXT,
        FOREIGN KEY (userID) REFERENCES Users (userID) ON DELETE CASCADE
        );

CREATE TRIGGER IF NOT EXISTS usersTrigger
        AFTER INSERT ON Users
        BEGIN
            INSERT INTO Profiles(userID) VALUES (new.userID);
        END;

CREATE TABLE IF NOT EXISTS TimeCard(
    timeslotID INTEGER PRIMARY KEY,
    timeCardCreation TEXT NOT NULL,
    isManualEntry bool NOT NULL,
    timeIn TEXT NOT NULL,
    timeOut TEXT,
    isEdited bool NOT NULL,
    userID INTEGER NOT NULL,
    description TEXT,
    projectID INT NOT NULL,
    FOREIGN KEY (userID) REFERENCES Users (userID) ON DELETE CASCADE,
    FOREIGN KEY (projectID) REFERENCES Projects (projectID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Courses(
    courseID INTEGER PRIMARY KEY,
    courseName TEXT NOT NULL,
    isActive BOOL NOT NULL,
    instructorID INTEGER NOT NULL,
    description TEXT,
    FOREIGN KEY (instructorID) REFERENCES Users (userID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Projects(
    projectID INTEGER PRIMARY KEY,
    projectName TEXT NOT NULL,
    isActive BOOL NOT NULL,
    courseID INTEGER NOT NULL,
    description TEXT,
    FOREIGN KEY (courseID) REFERENCES Courses (courseID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Course_Users(
    userID INTEGER NOT NULL,
    courseID INTEGER NOT NULL,
    FOREIGN KEY (userID) REFERENCES Users (userID) ON DELETE CASCADE,
    FOREIGN KEY (courseID) REFERENCES Courses (courseID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Project_Users(
    userID INTEGER NOT NULL,
    projectID INTEGER NOT NULL,
    FOREIGN KEY (userID) REFERENCES Users (userID) ON DELETE CASCADE,
    FOREIGN KEY (projectID) REFERENCES Projects (projectID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Pend_Course_Users(
    userID INTEGER NOT NULL,
    courseID INTEGER NOT NULL,
    FOREIGN KEY (userID) REFERENCES Users (userID) ON DELETE CASCADE,
    FOREIGN KEY (courseID) REFERENCES Courses (courseID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Template (
      templateID INTEGER PRIMARY KEY AUTOINCREMENT,
      templateName TEXT NOT NULL,
      evaluatorID INTEGER NOT NULL,
      isArchived BOOL NOT NULL DEFAULT 0,
      FOREIGN KEY (evaluatorID) REFERENCES Users (userID)
);

CREATE TABLE IF NOT EXISTS Assigned_Eval (
        assignedEvalID INTEGER PRIMARY KEY,
        evaluatorID INTEGER NOT NULL,
        evaluateeID INTEGER NOT NULL,
        templateID INTEGER NOT NULL,
        projectID INTEGER NOT NULL,
        evalCompleted BOOL NOT NULL,
        FOREIGN KEY (evaluatorID) REFERENCES Users (userID) ON DELETE CASCADE,
        FOREIGN KEY (evaluateeID) REFERENCES Users (userID) ON DELETE CASCADE,
        FOREIGN KEY (templateID) REFERENCES Template (templateID) ON DELETE CASCADE,
        FOREIGN KEY (projectID) REFERENCES Projects (projectID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Question_Type (
    questionTypeID INTEGER PRIMARY KEY AUTOINCREMENT,
    questionTypeText TEXT NOT NULL UNIQUE
    );

CREATE TABLE IF NOT EXISTS Question (
    questionID INTEGER PRIMARY KEY AUTOINCREMENT,
    questionText TEXT NOT NULL,
    questionType INTEGER NOT NULL,
    templateID INTEGER NOT NULL,
    FOREIGN KEY (templateID) REFERENCES Template (templateID) ON DELETE CASCADE,
    FOREIGN KEY (questionType) REFERENCES Question_Type (questionTypeID) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Response (
    responseID INTEGER PRIMARY KEY AUTOINCREMENT,
    assignedEvalID INTEGER NOT NULL,
    userID INTEGER NOT NULL,
    questionID INTEGER NOT NULL,
    rating INTEGER,
    response TEXT,
    FOREIGN KEY (assignedEvalID) REFERENCES Assigned_Eval(assignedEvalID)
    FOREIGN KEY (userID) REFERENCES Users(userID),
    FOREIGN KEY (questionID) REFERENCES Question(questionID)
);

CREATE TABLE IF NOT EXISTS Bug_Reports (
    bugReportID integer PRIMARY KEY AUTOINCREMENT,
    userID integer,
    description text NOT NULL,
    name text,
    creationDate datetime NOT NULL,
    lastUpdateDate datetime NOT NULL,
    isResolved bool DEFAULT 0,
    CONSTRAINT fk_userID
    FOREIGN KEY (userID)
    REFERENCES Users(userID)
);
`;

async function initializeDatabases() {
    const db = ConnectToDB();
    try {
        await exec(db, 'BEGIN IMMEDIATE;');
        try {
            await exec(db, schema);
            const columns = await all(db, 'PRAGMA table_info(Template)');
            if (!columns.some(column => column.name === 'isArchived')) {
                await exec(db, 'ALTER TABLE Template ADD COLUMN isArchived BOOL NOT NULL DEFAULT 0;');
            }
            await exec(db, `
                INSERT INTO Question_Type (questionTypeText)
                SELECT '1-5 Rating' WHERE NOT EXISTS (
                    SELECT 1 FROM Question_Type WHERE questionTypeText = '1-5 Rating'
                )
                UNION ALL
                SELECT 'Text Response' WHERE NOT EXISTS (
                    SELECT 1 FROM Question_Type WHERE questionTypeText = 'Text Response'
                );
            `);
            await exec(db, 'COMMIT;');
        } catch (error) {
            await exec(db, 'ROLLBACK;');
            throw error;
        }
    } finally {
        await close(db);
    }

    const audit = ConnectToAudit();
    try {
        await exec(audit, `CREATE TABLE IF NOT EXISTS AuditLog (
            Actor INTEGER, Event TEXT, Description TEXT, TimeStamp TEXT
        );`);
    } finally {
        await close(audit);
    }
}

module.exports = initializeDatabases;

if (require.main === module) {
    process.umask(0o077);
    initializeDatabases().then(() => console.log('Database schema initialized.'))
        .catch(error => { console.error('Database initialization failed:', error.message); process.exitCode = 1; });
}
