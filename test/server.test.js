'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { runServer } = require('./support/server-process');

test('the live stream route passes the track and raw options on', async (t) => {
    const { listeners } = await runServer(t, { hostname: 'portal.ubianet.com', trustCertificate: true });
    const { port } = listeners.find((listener) => listener.http);
    const liveUrl = `http://127.0.0.1:${port}/api/stream/live.h264`;

    assert.deepEqual(await (await fetch(`${liveUrl}?raw=1&track=secondary`)).json(), { track: 'secondary', raw: true });
    assert.deepEqual(await (await fetch(liveUrl)).json(), { track: 'primary', raw: false });
});
