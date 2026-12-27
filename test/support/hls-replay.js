'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFile } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const FRAME_INTERVAL_MS = 1000 / 15;

// Run in an empty folder: the modules read .env and use the temp folder on load.
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ubox-test-'));
process.chdir(workDir);
Object.assign(process.env, { TMPDIR: workDir, debug_mode: 'false', hls_canvas_width: '1280', hls_canvas_height: '720' });

function listen(handler) {
    const server = http.createServer(handler);
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function get(url) {
    return new Promise((resolve, reject) => {
        http.get(url, { agent: false }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
        }).on('error', reject);
    });
}

/** Luma mean and spread of each frame. A grey or blank frame has a spread close to 0. */
function measureFrames(segment) {
    return new Promise((resolve, reject) => {
        const proc = execFile(ffmpegPath, ['-hide_banner', '-i', 'pipe:0', '-vf', 'showinfo', '-f', 'null', '-'], (err, stdout, stderr) => {
            if (err) return reject(err);
            const frames = [...stderr.matchAll(/ s:(\d+x\d+) .*?stdev:\[([\d.]+)/g)].map((match) => ({ size: match[1], spread: Number(match[2]) }));
            const codec = stderr.match(/Video: (\w+)/)?.[1];
            const fps = Number(stderr.match(/([\d.]+) fps/)?.[1]);
            return resolve({ codec, fps, frames });
        });
        proc.stdin.on('error', () => {}); // ffmpeg may stop reading before the end
        proc.stdin.end(segment);
    });
}

/**
 * Plays frames into a real session at the camera's pace, with no network traffic
 * to a camera, and requests the first HLS segment the way a browser does.
 */
async function replayToHls(frames, { framesBeforeViewer, formatKnown = true }) {
    const { UBoxLiveStreamManager, UBoxLiveStreamSession } = require('../../src/stream/ubox-live-stream');
    const manager = new UBoxLiveStreamManager({ dumpDir: workDir, logDir: workDir, enableSessionLogs: false, enableDumpFiles: false });
    const session = new UBoxLiveStreamSession({ identity: { uid: 'TEST', streamIndex: 0 }, manager, dumpFile: null, options: {} });
    manager.session = session;
    global.liveStreams = formatKnown ? manager : null;

    let hls;
    const server = await listen((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname === '/api/stream/live.h264') return manager.addH264Client(res, url.searchParams.get('track'), { raw: url.searchParams.get('raw') === '1' });
        return hls.handleHlsRequest(req, res, url);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    process.env.server_port = String(server.address().port);
    hls = require('../../src/main/h264-hls');

    let sent = 0;
    const sendFrame = () => { if (sent < frames.length) session.processVideoPayload(frames[sent++]); };
    while (sent < framesBeforeViewer) sendFrame();
    const camera = setInterval(sendFrame, FRAME_INTERVAL_MS);

    try {
        const startedAt = Date.now();
        const playlist = await get(`${origin}/api/stream/live.m3u8?track=primary`);
        const startupMs = Date.now() - startedAt;
        const segmentPath = playlist.body.toString().split('\n').find((line) => line.startsWith('/'));
        if (!segmentPath) throw new Error(`no segment in playlist (${playlist.status}): ${playlist.body}`);
        const segment = await get(origin + segmentPath);
        return { startupMs, session: session.summary(), backlog: session.h264Track('primary').backlog.length, ...await measureFrames(segment.body) };
    } finally {
        clearInterval(camera);
        hls.disableHls();
        server.closeAllConnections();
        server.close();
        session.socket.close();
    }
}

module.exports = { replayToHls };
