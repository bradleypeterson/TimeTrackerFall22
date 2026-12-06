const express = require('express');
const http = require('node:http');
const initializeDatabases = require('./database/seed');
async function start() {
    process.umask(0o077);
    await initializeDatabases();
    const app = express();
    app.use(express.json());
    app.get('/', (req, res) => res.send('Hello World'));
    // nginx serves the UI and proxies /api on the same browser origin.
    app.use('/api', require('./routes/routes'));
    app.use((error, req, res, next) => {
        console.error('Request failed:', error.code || error.name || 'Error');
        res.status(500).send('There was an Error');
    });
    const server = http.createServer(app);
    const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : (process.env.NODE_HOST || '127.0.0.1');
    server.listen(8080, host, () => {
        console.log('Node API ready on internal HTTP port 8080; databases initialized.');
    });
    for (const signal of ['SIGTERM', 'SIGINT']) {
        process.once(signal, () => {
            server.close(() => process.exit(0));
            setTimeout(() => process.exit(1), 10000).unref();
        });
    }
    return server;
}
module.exports = start;
if (require.main === module) {
    start().catch(error => {
        console.error('Startup failed:', error.message);
        process.exit(1);
    });
}
