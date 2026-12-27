'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { execFileSync, fork } = require('child_process');

const SERVER = path.join(__dirname, '../../server.js');
const PRELOAD = path.join(__dirname, 'server-preload.js');
const PORTS_OPENED_BY_SERVER = 3; // HTTP API, RTSP viewer, RTSP publish

function makeCertificate(dir, hostname) {
    const key = path.join(dir, 'key.pem');
    const cert = path.join(dir, 'cert.pem');
    execFileSync('openssl', [
        'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${hostname}`,
        '-addext', `subjectAltName=DNS:${hostname}`, '-keyout', key, '-out', cert
    ], { stdio: 'ignore' });
    return { key, cert };
}

/**
 * Runs the real server.js in an empty folder, with a made-up login, against a fake
 * UBox server on this machine. Resolves once it is listening or has exited.
 */
async function runServer(t, { hostname, trustCertificate }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ubox-server-'));
    const { key, cert } = makeCertificate(dir, hostname);
    const requests = [];
    const fakeUbox = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
        requests.push(req.url);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ code: 0, data: { Token: 'test-token', token_valid_hours: 1 } }));
    });
    await new Promise((resolve) => fakeUbox.listen(0, '127.0.0.1', resolve));

    const env = {
        PATH: process.env.PATH, TMPDIR: dir, FAKE_UBOX_PORT: String(fakeUbox.address().port),
        email: 'test@example.com', password: 'test', debug_mode: 'false',
        server_port: '0', rtsp_port: '0', rtsp_publish_port: '0'
    };
    if (trustCertificate) env.NODE_EXTRA_CA_CERTS = cert;
    const server = fork(SERVER, { cwd: dir, env, execArgv: ['--require', PRELOAD], silent: true });
    const exited = new Promise((resolve) => server.once('exit', resolve));
    t.after(async () => {
        server.kill();
        await exited;
        fakeUbox.closeAllConnections();
        fakeUbox.close();
        fs.rmSync(dir, { recursive: true });
    });

    const listeners = [];
    const listening = new Promise((resolve) => {
        server.on('message', (message) => {
            listeners.push(message.listening);
            if (listeners.length === PORTS_OPENED_BY_SERVER) resolve(null);
        });
    });
    const exitCode = await Promise.race([exited, listening]);
    return { exitCode, listeners, requests };
}

module.exports = { runServer };
