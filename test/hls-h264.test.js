'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames } = require('./support/clip');
const { replayToHls } = require('./support/hls-replay');

test('an H.264 stream is passed through to HLS at its own size', async () => {
    const frames = makeFrames({ codec: 'h264', size: '640x360', seconds: 14 });
    const result = await replayToHls(frames, { framesBeforeViewer: 1 });

    assert.equal(result.codec, 'h264');
    assert.equal(result.frames[0].size, '640x360');
    assert.ok(result.frames[0].spread > 20);
});
