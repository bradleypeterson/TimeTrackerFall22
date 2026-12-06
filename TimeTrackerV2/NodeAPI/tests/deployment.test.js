const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

const appDirectory = path.resolve(__dirname, '..');
function run(code, dataDirectory) {
    return spawnSync(process.execPath, ['-e', code], {
        cwd: appDirectory,
        env: { ...process.env, NODE_ENV: 'production', DATA_DIR: dataDirectory },
        encoding: 'utf8', timeout: 20000,
    });
}
function fixture() {
    // Isolated synthetic artifacts are retained in the test container's /tmp.
    return fs.mkdtempSync(path.join(os.tmpdir(), 'timetracker-test-'));
}
const helpers = `
const assert = require('node:assert/strict');
const sqlite3 = require('sqlite3');
const path = require('node:path');
const init = require('./database/seed');
const { createAdministrator } = require('./scripts/create-admin');
const open = name => new sqlite3.Database(path.join(process.env.DATA_DIR, name));
const exec = (db, sql) => new Promise((resolve, reject) => db.exec(sql, e => e ? reject(e) : resolve()));
const all = (db, sql) => new Promise((resolve, reject) => db.all(sql, [], (e, rows) => e ? reject(e) : resolve(rows)));
const close = db => new Promise((resolve, reject) => db.close(e => e ? reject(e) : resolve()));
`;
function passes(code, directory = fixture()) {
    const result = run(helpers + `(async () => { ${code} })().catch(e => { console.error(e); process.exit(1); });`, directory);
    assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
    return result;
}

test('production refuses missing, relative, nonexistent and non-directory DATA_DIR', () => {
    const directory = fixture();
    const file = path.join(directory, 'ordinary-file');
    fs.writeFileSync(file, 'synthetic');
    for (const value of ['', 'relative-path', path.join(directory, 'missing'), file]) {
        const result = run("require('./database/paths')", value);
        assert.notEqual(result.status, 0, `unexpectedly accepted ${value}`);
        assert.match(result.stderr, /DATA_DIR|ENOENT/);
    }
    assert.equal(fs.existsSync(path.join(directory, 'missing')), false);
});

test('fresh initialization creates both schemas with no default account and is repeatable', () => {
    passes(`
        await init();
        await init();
        const db = open('main.db'), audit = open('Audit_Log.db');
        assert.deepEqual(await all(db, 'SELECT * FROM Users'), []);
        assert.equal((await all(db, 'SELECT * FROM Question_Type')).length, 2);
        assert.ok((await all(db, 'PRAGMA table_info(Template)')).some(c => c.name === 'isArchived'));
        assert.deepEqual(await all(audit, 'SELECT * FROM AuditLog'), []);
        assert.deepEqual(await all(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }]);
        await close(db); await close(audit);
    `);
});

test('explicit admin insertion rejects duplicates; startup preserves renamed/disabled users and profiles', () => {
    passes(`
        const id = await createAdministrator('synthetic-admin', 'Synthetic testing password 2026');
        const db = open('main.db');
        const before = await all(db, 'SELECT * FROM Users');
        await assert.rejects(createAdministrator('synthetic-admin', 'Different synthetic password'), /already exists/);
        assert.deepEqual(await all(db, 'SELECT * FROM Users'), before);
        await assert.rejects(createAdministrator('another-admin', 'short'), /12/);
        await exec(db, "UPDATE Users SET username='renamed-admin', isActive=0; UPDATE Profiles SET bio='preserve-profile';");
        const renamed = await all(db, 'SELECT * FROM Users');
        await init();
        assert.deepEqual(await all(db, 'SELECT * FROM Users'), renamed);
        assert.deepEqual(await all(db, 'SELECT userID,bio FROM Profiles'), [{ userID: id, bio: 'preserve-profile' }]);
        await close(db);
    `);
});

test('existing Template migration preserves synthetic records and completes before initialization returns', () => {
    passes(`
        const db = open('main.db');
        await exec(db, "CREATE TABLE Template(templateID INTEGER PRIMARY KEY, templateName TEXT NOT NULL, evaluatorID INTEGER NOT NULL); INSERT INTO Template VALUES(7,'preserve-template',42);");
        await close(db);
        await init(); await init();
        const migrated = open('main.db');
        assert.deepEqual(await all(migrated, 'SELECT * FROM Template'), [{ templateID: 7, templateName: 'preserve-template', evaluatorID: 42, isArchived: 0 }]);
        await close(migrated);
    `);
});

test('HTTP starts with ready schemas; login preserves browser fields without returning or logging credentials', () => {
    passes(`
        const password = 'Synthetic testing password 2026';
        await createAdministrator('http-admin', password);
        const db = open('main.db');
        const [record] = await all(db, 'SELECT * FROM Users');
        await close(db);
        const logs = [];
        const originalLog = console.log;
        console.log = (...args) => logs.push(args.join(' '));
        const server = await require('./server')();
        const { once } = require('node:events');
        if (!server.listening) await once(server, 'listening');
        try {
            const root = await fetch('http://127.0.0.1:8080/api/');
            assert.equal(await root.text(), 'api route working');
            const response = await fetch('http://127.0.0.1:8080/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://unrelated.example' }, body: JSON.stringify({ username: 'http-admin', password: record.password }) });
            assert.equal(response.status, 200);
            const { user } = await response.json();
            assert.equal(user.username, 'http-admin'); assert.equal(user.type, 'admin');
            assert.equal('password' in user, false); assert.equal('salt' in user, false);
            assert.equal(response.headers.get('access-control-allow-origin'), null);
            assert.equal(logs.some(line => line.includes(password) || line.includes(record.password) || line.includes(record.salt)), false);
        } finally {
            console.log = originalLog;
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
        // Controllers retain connections by design; the subprocess has completed its checks.
        process.exit(0);
    `);
});
