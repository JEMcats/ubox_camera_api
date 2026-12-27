'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames } = require('./support/clip');
const { replayToHls } = require('./support/hls-replay');

test('HLS falls back to probing when the live session cannot report the format', async () => {
    const frames = makeFrames({ codec: 'hevc', size: '640x360', seconds: 14 });
    const result = await replayToHls(frames, { framesBeforeViewer: 1, formatKnown: false });

    assert.equal(result.codec, 'h264');
    assert.ok(result.frames[0].spread > 20);
});
