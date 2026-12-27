'use strict';

const fs = require('fs');
const { execFileSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { scanAnnexBNals } = require('../../src/stream/video-codec');

const CODECS = {
    hevc: {
        encoder: ['-c:v', 'libx265', '-x265-params', 'keyint=30:min-keyint=30:scenecut=0:bframes=0:repeat-headers=1:slices=1:log-level=error'],
        isSlice: (nal) => nal.hevcType < 32,
        isKeyframe: (nal) => nal.hevcType >= 19 && nal.hevcType <= 21
    },
    h264: {
        encoder: ['-c:v', 'libx264', '-x264-params', 'keyint=30:min-keyint=30:scenecut=0:bframes=0:repeat-headers=1:slices=1:threads=1'],
        isSlice: (nal) => nal.h264Type >= 1 && nal.h264Type <= 5,
        isKeyframe: (nal) => nal.h264Type === 5
    }
};

// Splits an Annex-B file into frames, each with the parameter sets and SEI that
// precede it, the way the camera sends them.
function splitFrames(bytes, codec) {
    const frames = [];
    let start = 0;
    let hasSlice = false;
    for (const nal of scanAnnexBNals(bytes)) {
        if (hasSlice) {
            frames.push(bytes.subarray(start, nal.offset));
            start = nal.offset;
            hasSlice = false;
        }
        if (CODECS[codec].isSlice(nal)) hasSlice = true;
    }
    frames.push(bytes.subarray(start));
    return frames;
}

/** Test pattern in the camera's format: 15 fps, a keyframe every 2 s, one slice per frame. */
function makeFrames({ codec, size, seconds }) {
    const bytes = execFileSync(ffmpegPath, [
        '-loglevel', 'error',
        '-f', 'lavfi', '-i', `testsrc=size=${size}:rate=15:duration=${seconds}`,
        ...CODECS[codec].encoder, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-f', codec, 'pipe:1'
    ], { maxBuffer: 256 * 1024 * 1024 });
    return splitFrames(bytes, codec);
}

/** Frames of a local camera recording (raw .hevc), for checking against real data. */
function readHevcFrames(file) {
    return splitFrames(fs.readFileSync(file), 'hevc');
}

function isKeyframe(frame, codec) {
    return scanAnnexBNals(frame).some(CODECS[codec].isKeyframe);
}

/** Drops the leading keyframe, so the stream is joined five frames before the next one. */
function joinMidGroup(frames, codec) {
    const next = frames.findIndex((frame, index) => index > 5 && isKeyframe(frame, codec));
    return frames.slice(next - 5);
}

module.exports = { makeFrames, readHevcFrames, isKeyframe, joinMidGroup };
