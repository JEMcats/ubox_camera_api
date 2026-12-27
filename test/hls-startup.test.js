'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames } = require('./support/clip');
const { replayToHls } = require('./support/hls-replay');

const MAX_STARTUP_MS = 2500;
const FRAMES_PER_GROUP = 30;

test('a viewer joining a running stream gets HLS quickly, starting at the latest keyframe', async () => {
    const frames = makeFrames({ codec: 'hevc', size: '640x360', seconds: 14 });
    const result = await replayToHls(frames, { framesBeforeViewer: 100 });

    assert.ok(result.startupMs < MAX_STARTUP_MS, `took ${result.startupMs} ms`);
    assert.ok(result.backlog <= FRAMES_PER_GROUP, `backlog holds ${result.backlog} frames`);
    assert.ok(result.frames[0].spread > 20);
    assert.equal(result.fps, 15);
});
