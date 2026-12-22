// Minimal, zero-dependency WebM (EBML) muxer for deterministic 1080p 60fps VideoEncoder output
(() => {
  "use strict";

  function u32be(n) {
    return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  }

  function u16be(n) {
    return [(n >>> 8) & 0xff, n & 0xff];
  }

  function uintBytes(n) {
    if (n === 0) return [0];
    const out = [];
    let v = n;
    while (v > 0) {
      out.unshift(v & 0xff);
      v = Math.floor(v / 256);
    }
    return out;
  }

  function f64be(val) {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, val, false);
    return Array.from(new Uint8Array(buf));
  }

  function strBytes(s) {
    const out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
    return out;
  }

  function vintSize4(n) {
    return [
      0x10 | ((n >>> 24) & 0x0f),
      (n >>> 16) & 0xff,
      (n >>> 8) & 0xff,
      n & 0xff
    ];
  }

  function vintSize8(n) {
    const hi = Math.floor(n / 0x100000000);
    const lo = n >>> 0;
    return [
      0x01,
      (hi >>> 16) & 0xff,
      (hi >>> 8) & 0xff,
      hi & 0xff,
      (lo >>> 24) & 0xff,
      (lo >>> 16) & 0xff,
      (lo >>> 8) & 0xff,
      lo & 0xff
    ];
  }

  function el(idBytes, dataBytes) {
    return new Uint8Array([...idBytes, ...vintSize4(dataBytes.length), ...dataBytes]);
  }

  function concat(arrays) {
    let total = 0;
    for (let i = 0; i < arrays.length; i++) total += arrays[i].length;
    const out = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < arrays.length; i++) {
      out.set(arrays[i], off);
      off += arrays[i].length;
    }
    return out;
  }

  class SimpleWebMMuxer {
    constructor({ width, height, fps = 60, codec = "V_VP9" }) {
      this.width = width;
      this.height = height;
      this.fps = fps;
      this.codec = codec;
      this.clusters = [];
      this.curClusterFrames = [];
      this.curClusterTime = 0;
      this.lastTimestampMs = 0;
    }

    addFrame(encodedChunk) {
      const data = new Uint8Array(encodedChunk.byteLength);
      encodedChunk.copyTo(data);
      const timeMs = Math.round((encodedChunk.timestamp || 0) / 1000);
      if (timeMs > this.lastTimestampMs) this.lastTimestampMs = timeMs;
      const isKey = encodedChunk.type === "key";

      // Start a fresh cluster on keyframes (or if cluster spans > 2s)
      if (
        this.curClusterFrames.length > 0 &&
        ((isKey && timeMs - this.curClusterTime >= 500) || timeMs - this.curClusterTime >= 2000)
      ) {
        this._flushCluster();
        this.curClusterTime = timeMs;
      } else if (this.curClusterFrames.length === 0) {
        this.curClusterTime = timeMs;
      }

      const rel = Math.max(0, Math.min(32767, timeMs - this.curClusterTime));
      const blockHeader = [0x81, (rel >>> 8) & 0xff, rel & 0xff, isKey ? 0x80 : 0x00];
      const blockPayloadLen = blockHeader.length + data.length;
      const simpleBlock = new Uint8Array([
        0xa3,
        ...vintSize4(blockPayloadLen),
        ...blockHeader,
        ...data
      ]);

      this.curClusterFrames.push(simpleBlock);
    }

    _flushCluster() {
      if (!this.curClusterFrames.length) return;
      const timecodeEl = el([0xe7], uintBytes(this.curClusterTime));
      const body = concat([timecodeEl, ...this.curClusterFrames]);
      this.clusters.push(el([0x1f, 0x43, 0xb6, 0x75], body));
      this.curClusterFrames = [];
    }

    finish(durationMs) {
      this._flushCluster();
      const totalDur = Math.max(durationMs || 0, this.lastTimestampMs + Math.round(1000 / this.fps));

      // EBML Header
      const ebml = el([0x1a, 0x45, 0xdf, 0xa3], concat([
        el([0x42, 0x86], [1]),
        el([0x42, 0xf7], [1]),
        el([0x42, 0xf2], [4]),
        el([0x42, 0xf3], [8]),
        el([0x42, 0x82], strBytes("webm")),
        el([0x42, 0x87], [4]),
        el([0x42, 0x85], [2])
      ]));

      // Segment Info
      const info = el([0x15, 0x49, 0xa9, 0x66], concat([
        el([0x2a, 0xd7, 0xb1], u32be(1000000)), // 1 ms timecode scale
        el([0x4d, 0x80], strBytes("LoveLetter")),
        el([0x57, 0x41], strBytes("LoveLetter")),
        el([0x44, 0x89], f64be(totalDur))
      ]));

      // Tracks
      const defaultDurNs = Math.round(1_000_000_000 / this.fps);
      const videoSettings = el([0xe0], concat([
        el([0xb0], uintBytes(this.width)),
        el([0xba], uintBytes(this.height))
      ]));
      const trackEntry = el([0xae], concat([
        el([0xd7], [1]),
        el([0x73, 0xc5], [1]),
        el([0x83], [1]), // video
        el([0x9c], [0]), // FlagLacing = 0
        el([0x86], strBytes(this.codec)),
        el([0x23, 0xe3, 0x83], uintBytes(defaultDurNs)),
        videoSettings
      ]));
      const tracks = el([0x16, 0x54, 0xae, 0x6b], trackEntry);

      const segmentBody = concat([info, tracks, ...this.clusters]);
      const segmentHeader = new Uint8Array([0x18, 0x53, 0x80, 0x67, ...vintSize8(segmentBody.length)]);

      return new Blob([ebml, segmentHeader, segmentBody], { type: "video/webm" });
    }
  }

  window.SimpleWebMMuxer = SimpleWebMMuxer;
})();
