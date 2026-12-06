const sqlite3 = require('sqlite3').verbose();
const { auditDatabasePath } = require('./paths');
function ConnectToAudit() {
    const db = new sqlite3.Database(auditDatabasePath,
        sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, error => {
            if (error) {
                console.error('Cannot open audit database:', error.message);
                process.exit(1);
            }
        });
    db.configure('busyTimeout', 5000);
    db.run('PRAGMA foreign_keys = ON');
    return db;
}
// Awaited startup owns schema creation; importing this factory never creates tables.
module.exports = ConnectToAudit;
