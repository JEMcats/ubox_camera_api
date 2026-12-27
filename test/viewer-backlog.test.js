'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const { PassThrough } = require('node:stream');
const { UBoxLiveStreamManager, UBoxLiveStreamSession } = require('../src/stream/ubox-live-stream');

const START_CODE = [0, 0, 0, 1];
const nal = (...bytes) => Buffer.from([...START_CODE, ...bytes, 0x80, 0x11, 0x22, 0x33]);

const H264 = { sps: nal(0x67, 0x64, 0x00, 0x16), pps: nal(0x68, 0xee), keyframe: nal(0x65, 0x88), inter: nal(0x41, 0x9a) };
const HEVC = { vps: nal(0x40, 0x01), sps: nal(0x42, 0x01), pps: nal(0x44, 0x01), keyframe: nal(0x26, 0x01), inter: nal(0x02, 0x01) };

function startSession(t) {
    const manager = new UBoxLiveStreamManager({ dumpDir: os.tmpdir(), logDir: os.tmpdir(), enableSessionLogs: false, enableDumpFiles: false });
    const session = new UBoxLiveStreamSession({ identity: { uid: 'TEST', streamIndex: 0 }, manager, dumpFile: null, options: {} });
    t.after(() => session.socket.close());
    return session;
}

/** Everything a viewer is sent on joining, before any new frame arrives. */
function joinStream(session, options) {
    const res = new PassThrough();
    res.writeHead = (status, headers) => { res.headers = headers; return res; };
    session.addH264Client(res, 'primary', options);
    return { headers: res.headers, bytes: res.read() ?? Buffer.alloc(0) };
}

const layouts = [
    { name: 'H.264, headers in the keyframe', group: [Buffer.concat([H264.sps, H264.pps, H264.keyframe]), H264.inter] },
    { name: 'H.264, headers sent separately', group: [H264.sps, H264.pps, H264.keyframe, H264.inter] },
    { name: 'HEVC, headers in the keyframe', group: [Buffer.concat([HEVC.vps, HEVC.sps, HEVC.pps, HEVC.keyframe]), HEVC.inter] },
    { name: 'HEVC, headers sent separately', group: [HEVC.vps, HEVC.sps, HEVC.pps, HEVC.keyframe, HEVC.inter] }
];

for (const { name, group } of layouts) {
    test(`a late viewer gets only the latest keyframe group (${name})`, (t) => {
        const session = startSession(t);
        for (let i = 0; i < 3; i++) group.forEach((frame) => session.processVideoPayload(frame));

        assert.deepEqual(joinStream(session, { raw: true }).bytes, Buffer.concat(group));
    });
}

test('viewers that do not ask for raw still get length-prefixed frames', (t) => {
    const session = startSession(t);
    const keyframe = layouts[0].group[0];
    session.processVideoPayload(keyframe);

    const viewer = joinStream(session);
    assert.equal(viewer.headers['x-stream-format'], 'uint32be-length-prefixed-annexb-h264');
    assert.equal(viewer.bytes.readUInt32BE(0), keyframe.length);
    assert.deepEqual(viewer.bytes.subarray(4), keyframe);
});
