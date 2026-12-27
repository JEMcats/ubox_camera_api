'use strict';

// Loaded into the server under test with --require. Sends every TLS connection to
// the fake UBox server, with certificate checks untouched, and reports each port
// the server listens on.
const http = require('http');
const net = require('net');
const tls = require('tls');

const connect = tls.connect;
tls.connect = (options, ...rest) => connect({ ...options, host: '127.0.0.1', port: Number(process.env.FAKE_UBOX_PORT) }, ...rest);

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
    this.once('listening', () => process.send({ listening: { ...this.address(), http: this instanceof http.Server } }));
    return listen.apply(this, args);
};

const { UBoxLiveStreamManager } = require('../../src/stream/ubox-live-stream');
UBoxLiveStreamManager.prototype.addH264Client = (res, track, options) => res.end(JSON.stringify({ track, ...options }));
