'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { runServer } = require('./support/server-process');

const UBOX_HOST = 'portal.ubianet.com';

test('the server logs in to a server with a valid certificate', async (t) => {
    const { exitCode, requests } = await runServer(t, { hostname: UBOX_HOST, trustCertificate: true });
    assert.equal(exitCode, null);
    assert.equal(requests[0], '/api/v3/login');
});

test('no login is sent to a server with an untrusted certificate', async (t) => {
    const { exitCode, requests } = await runServer(t, { hostname: UBOX_HOST, trustCertificate: false });
    assert.equal(exitCode, 1);
    assert.deepEqual(requests, []);
});

test('no login is sent to a server with a certificate for another host', async (t) => {
    const { exitCode, requests } = await runServer(t, { hostname: 'example.com', trustCertificate: true });
    assert.equal(exitCode, 1);
    assert.deepEqual(requests, []);
});
