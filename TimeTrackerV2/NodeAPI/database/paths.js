const fs = require('node:fs');
const path = require('node:path');
const configured = process.env.DATA_DIR;
if (process.env.NODE_ENV === 'production' && !configured) {
    throw new Error('DATA_DIR is required in production; mount the database directory there.');
}
if (configured && !path.isAbsolute(configured)) {
    throw new Error('DATA_DIR must be an absolute directory path.');
}
// Configured mounts must exist: a typo must not silently create an empty store.
const dataDirectory = configured || __dirname;
if (!fs.statSync(dataDirectory).isDirectory()) throw new Error('DATA_DIR must be an existing directory.');
fs.accessSync(dataDirectory, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
module.exports = {
    dataDirectory,
    mainDatabasePath: path.join(dataDirectory, 'main.db'),
    auditDatabasePath: path.join(dataDirectory, 'Audit_Log.db'),
};
