const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sqlite3 = require('sqlite3').verbose();

// Use an isolated in-memory database; never open the application's local data.
async function withAssignments(check) {
    const db = new sqlite3.Database(':memory:');
    const exec = (sql) => new Promise((resolve, reject) => {
        db.exec(sql, (error) => error ? reject(error) : resolve());
    });
    const count = () => new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) AS count FROM Assigned_Eval', (error, row) => {
            error ? reject(error) : resolve(row.count);
        });
    });
    try {
        await exec(`
            CREATE TABLE Template (templateID INTEGER PRIMARY KEY, evaluatorID INTEGER, isArchived INTEGER);
            CREATE TABLE Courses (courseID INTEGER PRIMARY KEY, isActive INTEGER);
            CREATE TABLE Projects (projectID INTEGER PRIMARY KEY, courseID INTEGER, isActive INTEGER);
            CREATE TABLE Project_Users (projectID INTEGER, userID INTEGER);
            CREATE TABLE Assigned_Eval (
                assignedEvalID INTEGER PRIMARY KEY, evaluatorID INTEGER, evaluateeID INTEGER,
                templateID INTEGER, projectID INTEGER, evalCompleted INTEGER
            );
            INSERT INTO Template VALUES (8, 2, 0), (9, 2, 1);
            INSERT INTO Courses VALUES (7, 1);
            INSERT INTO Projects VALUES (10, 7, 1);
            INSERT INTO Project_Users VALUES (10, 3), (10, 4), (10, 5);
        `);
        const controllers = {};
        const filename = path.join(__dirname, '../routes/controllers/EvalControllers.js');
        vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
            exports: controllers,
            console: { log() {}, error() {} },
            require(name) {
                if (name === '../../database/DBConnection' || name === '../../Database/DBConnection') return () => db;
                if (name === './AuditLog') return () => {};
                throw new Error('Unexpected module: ' + name);
            },
        }, { filename });

        const assign = (overrides = {}) => new Promise((resolve, reject) => {
            const response = {
                statusCode: 200,
                status(code) { this.statusCode = code; return this; },
                json(body) { resolve({ status: this.statusCode, body }); },
            };
            controllers.AssignEvalToProjects({
                body: { evaluatorID: 2, evaluateeID: 3, templateID: 8, projectID: 10, ...overrides },
            }, response).catch(reject);
        });
        await check({ assign, exec, count });
    } finally {
        await new Promise((resolve, reject) => db.close((error) => error ? reject(error) : resolve()));
    }
}

test('assigns to multiple students and reports repeated assignments without adding duplicates', async () => {
    await withAssignments(async ({ assign, count }) => {
        for (const evaluateeID of [3, 4, 5]) {
            assert.equal((await assign({ evaluateeID })).status, 201);
        }
        assert.equal((await assign()).status, 409);
        assert.equal(await count(), 3);
    });
});

test('blocks archived forms, including forms archived after an earlier assignment', async () => {
    await withAssignments(async ({ assign, exec, count }) => {
        assert.equal((await assign({ templateID: 9 })).status, 400);
        assert.equal((await assign()).status, 201);
        await exec('UPDATE Template SET isArchived = 1 WHERE templateID = 8');
        const response = await assign({ evaluateeID: 4 });
        assert.equal(response.status, 400);
        assert.match(response.body.message, /archived/);
        assert.equal(await count(), 1);
    });
});

test('rejects inactive courses, inactive projects, and students removed from the roster', async () => {
    await withAssignments(async ({ assign, exec, count }) => {
        await exec('UPDATE Courses SET isActive = 0 WHERE courseID = 7');
        assert.equal((await assign()).status, 400);
        await exec('UPDATE Courses SET isActive = 1; UPDATE Projects SET isActive = 0');
        assert.equal((await assign()).status, 400);
        await exec('UPDATE Projects SET isActive = 1; DELETE FROM Project_Users WHERE userID = 3');
        const response = await assign();
        assert.equal(response.status, 400);
        assert.match(response.body.message, /no longer on/);
        assert.equal(await count(), 0);
    });
});

test('rejects invalid IDs and missing or differently owned templates', async () => {
    await withAssignments(async ({ assign, count }) => {
        assert.equal((await assign({ evaluateeID: 0 })).status, 400);
        assert.equal((await assign({ templateID: 80 })).status, 404);
        assert.equal((await assign({ evaluatorID: 6 })).status, 404);
        assert.equal(await count(), 0);
    });
});

test('concurrent repeated requests create only one assignment', async () => {
    await withAssignments(async ({ assign, count }) => {
        const responses = await Promise.all([assign(), assign()]);
        assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
        assert.equal(await count(), 1);
    });
});

test('an insert failure is reported and does not prevent assigning subsequent students', async () => {
    await withAssignments(async ({ assign, exec, count }) => {
        await exec(`CREATE TRIGGER fail_one_assignment BEFORE INSERT ON Assigned_Eval
            WHEN NEW.evaluateeID = 4 BEGIN SELECT RAISE(FAIL, 'Simulated insert failure'); END`);
        assert.equal((await assign()).status, 201);
        assert.equal((await assign({ evaluateeID: 4 })).status, 500);
        assert.equal((await assign({ evaluateeID: 5 })).status, 201);
        assert.equal(await count(), 2);
    });
});
