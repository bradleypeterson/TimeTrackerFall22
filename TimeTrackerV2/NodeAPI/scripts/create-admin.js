#!/usr/bin/env node
const fs = require('node:fs');
const crypto = require('node:crypto');
const initializeDatabases = require('../database/seed');
const ConnectToDB = require('../database/DBConnection');

// Match the browser’s current password hash. Use server-side verification before real-user access.
function passwordFields(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    return { salt, password: crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha256').toString('hex') };
}

async function createAdministrator(username, password) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$/.test(username || '')) {
        throw new Error('Supply a username of 1–64 letters, digits, dots, underscores, @ or hyphens.');
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 1024 || /[\r\n]/.test(password)) {
        throw new Error('Supply one password line of 12–1024 characters through stdin.');
    }
    process.umask(0o077);
    await initializeDatabases();
    const fields = passwordFields(password);
    const db = ConnectToDB();
    try {
        return await new Promise((resolve, reject) => {
            // INSERT only: UNIQUE username also protects concurrent attempts.
            db.run(`INSERT INTO Users
                (username, password, firstName, lastName, type, isApproved, isActive, salt)
                VALUES (?, ?, ?, ?, 'admin', 1, 1, ?)`,
            [username, fields.password, username, 'Administrator', fields.salt], function (error) {
                if (error) {
                    reject(new Error(error.code === 'SQLITE_CONSTRAINT'
                        ? 'Username already exists; no account was changed.'
                        : 'Database rejected administrator creation.'));
                } else resolve(this.lastID);
            });
        });
    } finally {
        await new Promise((resolve, reject) => db.close(error => error ? reject(error) : resolve()));
    }
}

module.exports = { createAdministrator, passwordFields };
if (require.main === module) {
    if (process.stdin.isTTY || process.argv.length !== 3) {
        console.error('Usage: supply password via stdin to node scripts/create-admin.js USERNAME');
        process.exitCode = 1;
    } else {
        const password = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
        createAdministrator(process.argv[2], password)
            .then(() => console.log('Administrator created; no existing user was changed.'))
            .catch(error => { console.error(error.message); process.exitCode = 1; });
    }
}
