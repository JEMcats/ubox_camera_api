'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames, joinMidGroup } = require('./support/clip');
const { replayToHls } = require('./support/hls-replay');

const MIN_PICTURE_SPREAD = 20; // a grey or blank frame is below 10

test('the first HLS segment shows a picture from its first frame', async () => {
    const frames = joinMidGroup(makeFrames({ codec: 'hevc', size: '640x360', seconds: 14 }), 'hevc');
    const result = await replayToHls(frames, { framesBeforeViewer: 1 });

    assert.ok(result.frames.length > 0);
    for (const [index, frame] of result.frames.entries()) {
        assert.ok(frame.spread > MIN_PICTURE_SPREAD, `frame ${index} is blank (spread ${frame.spread})`);
    }
});
