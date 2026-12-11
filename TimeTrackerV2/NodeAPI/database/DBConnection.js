const sqlite3 = require('sqlite3').verbose();
const { mainDatabasePath } = require('./paths');
function ConnectToDB() {
    const db = new sqlite3.Database(mainDatabasePath,
        sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, error => {
            if (error) {
                console.error('Cannot open main database:', error.message);
                process.exit(1);
            }
        });
    db.configure('busyTimeout', 5000);
    db.run('PRAGMA foreign_keys = ON');
    return db;
}
module.exports = ConnectToDB;
