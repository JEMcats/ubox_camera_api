'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const { PassThrough } = require('node:stream');
const { makeFrames, isKeyframe, joinMidGroup } = require('./support/clip');
const { UBoxLiveStreamManager, UBoxLiveStreamSession } = require('../src/stream/ubox-live-stream');

function fakeResponse() {
    const res = new PassThrough();
    res.writeHead = () => res;
    return res;
}

test('a viewer connected before the first keyframe is sent nothing until it arrives', (t) => {
    const manager = new UBoxLiveStreamManager({ dumpDir: os.tmpdir(), logDir: os.tmpdir(), enableSessionLogs: false, enableDumpFiles: false });
    const session = new UBoxLiveStreamSession({ identity: { uid: 'TEST', streamIndex: 0 }, manager, dumpFile: null, options: {} });
    t.after(() => session.socket.close());
    const frames = joinMidGroup(makeFrames({ codec: 'hevc', size: '320x180', seconds: 4 }), 'hevc');
    const firstKeyframe = frames.findIndex((frame) => isKeyframe(frame, 'hevc'));

    const viewer = fakeResponse();
    session.addH264Client(viewer, 'primary', { raw: true });
    frames.slice(0, firstKeyframe).forEach((frame) => session.processVideoPayload(frame));
    assert.equal(viewer.read(), null);

    session.processVideoPayload(frames[firstKeyframe]);
    assert.equal(isKeyframe(viewer.read(), 'hevc'), true);
});
