'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames, readHevcFrames, joinMidGroup } = require('./support/clip');
const { replayToHls } = require('./support/hls-replay');

// Set to a raw .hevc camera recording to run this against real data.
const recording = process.env.UBOX_TEST_RECORDING;

test('a 2304x1296 HEVC stream plays as H.264 over HLS', async () => {
    const frames = recording
        ? readHevcFrames(recording)
        : joinMidGroup(makeFrames({ codec: 'hevc', size: '2304x1296', seconds: 12 }), 'hevc');
    const result = await replayToHls(frames, { framesBeforeViewer: 1 });

    assert.equal(result.session.streamFormat, 'hevc');
    assert.match(result.session.streamCodec, /^hvc1\./);
    assert.equal(result.codec, 'h264');
    assert.equal(result.frames[0].size, '1280x720'); // the canvas set by the test
    assert.ok(result.frames[0].spread > 20);
});
