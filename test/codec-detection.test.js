'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFrames, readHevcFrames, isKeyframe, joinMidGroup } = require('./support/clip');
const { detectStreamFormat } = require('../src/stream/video-codec');

const nal = (header, second = 0x01) => Buffer.from([0, 0, 0, 1, header, second, 0x80, 0x11]);

function firstDetectedFormat(frames) {
    return frames.map((frame) => detectStreamFormat(frame)).find(Boolean);
}

test('an HEVC stream joined between keyframes is detected as HEVC', () => {
    const frames = joinMidGroup(makeFrames({ codec: 'hevc', size: '320x180', seconds: 4 }), 'hevc');
    assert.equal(isKeyframe(frames[0], 'hevc'), false);
    assert.equal(detectStreamFormat(frames[0]), null);
    assert.equal(firstDetectedFormat(frames), 'hevc');
});

test('H.264 parameter sets and keyframes are detected as H.264', () => {
    for (const header of [0x67, 0x68, 0x65, 0x27, 0x25]) {
        assert.equal(detectStreamFormat(nal(header)), 'h264', `header 0x${header.toString(16)}`);
    }
});

test('an H.264 P slice does not decide the format', () => {
    assert.equal(detectStreamFormat(nal(0x41, 0x9a)), null);
});

const recording = process.env.UBOX_TEST_RECORDING;
test('a real recording is detected as HEVC', { skip: !recording && 'set UBOX_TEST_RECORDING to a raw .hevc file' }, () => {
    assert.equal(firstDetectedFormat(readHevcFrames(recording)), 'hevc');
});
