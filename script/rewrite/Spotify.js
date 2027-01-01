// Spotify.js — Spotify 去广告脚本
// 删除配置请求中的 if-none-match 头，使响应不走缓存。
// 对 gabo 接口直接返回空的成功响应。
// 移除首页信息流中的广告区块、搜索和浏览页中的赞助块、滚动信息流中的广告块。

const AD_NAME = /\|(?:brand-ad|hpto|[a-z0-9-]*-ad)$/;
const AD_FIELDS = new Set([20, 21]);
const UNKNOWN_FIELD = 1000;
const MAX_DEPTH = 3;

function readVarint(buf, pos) {
  let value = 0;
  let shift = 0;
  for (;;) {
    if (pos >= buf.length) throw new Error("truncated varint");
    const byte = buf[pos++];
    value += (byte & 0x7f) * Math.pow(2, shift);
    if ((byte & 0x80) === 0) return { value, pos };
    shift += 7;
  }
}

function writeVarint(value) {
  const out = [];
  while (value >= 0x80) {
    out.push((value % 0x80) | 0x80);
    value = Math.floor(value / 0x80);
  }
  out.push(value);
  return out;
}

function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function parseFields(buf) {
  const fields = [];
  let pos = 0;
  while (pos < buf.length) {
    const start = pos;
    const key = readVarint(buf, pos);
    const no = Math.floor(key.value / 8);
    const wire = key.value % 8;
    pos = key.pos;
    let payloadStart = -1;
    let payloadEnd = -1;
    if (wire === 0) pos = readVarint(buf, pos).pos;
    else if (wire === 1) pos += 8;
    else if (wire === 5) pos += 4;
    else if (wire === 2) {
      const len = readVarint(buf, pos);
      payloadStart = len.pos;
      payloadEnd = len.pos + len.value;
      pos = payloadEnd;
    } else throw new Error("unsupported wire type " + wire);
    if (pos > buf.length) throw new Error("truncated field");
    fields.push({ no, wire, raw: buf.subarray(start, pos), payloadStart, payloadEnd });
  }
  return fields;
}

function wrap(no, payload) {
  return concat([Uint8Array.from(writeVarint(no * 8 + 2)), Uint8Array.from(writeVarint(payload.length)), payload]);
}

function renameField(buf, depth, matches) {
  const fields = parseFields(buf);
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f.wire !== 2) continue;
    const payload = buf.subarray(f.payloadStart, f.payloadEnd);
    let replacement = null;
    if (matches(f, payload)) replacement = wrap(UNKNOWN_FIELD, payload);
    else if (depth < MAX_DEPTH) {
      let inner = null;
      try {
        inner = renameField(payload, depth + 1, matches);
      } catch (e) {
        inner = null; // 载荷不是消息（是字符串或字节）
      }
      if (inner) replacement = wrap(f.no, inner);
    }
    if (replacement) {
      const parts = fields.map((g, j) => (j === i ? replacement : g.raw));
      return concat(parts);
    }
  }
  return null;
}

function describeSection(section) {
  let r = readVarint(section, 0);
  if (r.value !== 0x0a) return null; // 标题头必须是字段 1，且为长度分隔类型
  r = readVarint(section, r.pos);
  const headerEnd = r.pos + r.value;
  const header = section.subarray(r.pos, headerEnd);
  let name = "";
  for (let i = 0; i < header.length; i++) name += String.fromCharCode(header[i]);
  let contentField = -1;
  if (headerEnd < section.length) {
    const key = readVarint(section, headerEnd);
    contentField = Math.floor(key.value / 8);
  }
  return { name, contentField };
}

function isAd(info) {
  return info !== null && (AD_NAME.test(info.name) || AD_FIELDS.has(info.contentField));
}

function stripAds(body) {
  let r = readVarint(body, 0);
  if (r.value !== 0x0a) return null;
  r = readVarint(body, r.pos);
  const listStart = r.pos;
  const listEnd = listStart + r.value;
  if (listEnd > body.length) return null;

  const kept = [];
  let removed = 0;
  let pos = listStart;
  while (pos < listEnd) {
    const itemStart = pos;
    const key = readVarint(body, pos);
    if ((key.value & 7) !== 2) return null;
    const len = readVarint(body, key.pos);
    const dataStart = len.pos;
    const itemEnd = dataStart + len.value;
    if (itemEnd > listEnd) return null;
    const item = body.subarray(itemStart, itemEnd);
    const info = key.value === 0x0a ? describeSection(body.subarray(dataStart, itemEnd)) : null;
    if (isAd(info)) {
      removed++;
      console.log(`Spotify Home: removed section ${info.name.slice(info.name.indexOf("|") + 1)}`);
    } else {
      kept.push(item);
    }
    pos = itemEnd;
  }
  if (removed === 0) return null;

  const newListLen = kept.reduce((n, item) => n + item.length, 0);
  const prefix = [0x0a].concat(writeVarint(newListLen));
  const tail = body.subarray(listEnd);
  const out = new Uint8Array(prefix.length + newListLen + tail.length);
  out.set(prefix, 0);
  let off = prefix.length;
  for (const item of kept) {
    out.set(item, off);
    off += item.length;
  }
  out.set(tail, off);
  return out;
}

const isQuantumultX = typeof $prefs !== "undefined" && typeof $task !== "undefined";

function doneBytes(out) {
  if (isQuantumultX) {
    $done({ bodyBytes: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) });
  } else {
    $done({ body: out });
  }
}

const url = ($request && $request.url) || "";

if (typeof $response === "undefined") {
  if (/\/gabo-receiver-service/.test(url)) {
    console.log("Auto-generated gabo response");
    const gaboHeaders = {
      "cache-control": "no-cache",
      "content-length": "0",
      "server-timing": "edge;dur=666",
      "strict-transport-security": "max-age=31536000",
      "x-content-type-options": "nosniff",
      "alt-svc": 'h3=":443"; ma=2592000,h3-29=":443"; ma=2592000',
      "date": new Date().toUTCString(),
      "server": "envoy",
      "via": "HTTP/2 edgeproxy, 1.1 google"
    };
    if (isQuantumultX) {
      $done({ status: "HTTP/1.1 200 OK", headers: gaboHeaders, body: "" });
    } else {
      $done({ response: { status: 200, headers: gaboHeaders, body: "" } });
    }
  } else {
    const headers = $request.headers || {};
    for (const name of Object.keys(headers)) {
      if (name.toLowerCase() === "if-none-match") delete headers[name];
    }
    $done({ headers });
  }
} else {
  try {
    const rawBody = $response.bodyBytes || $response.body;
    const bytes = rawBody instanceof Uint8Array ? rawBody : new Uint8Array(rawBody);
    let out = null;
    let label = "";
    if (/\/browsita\/v.\/browse/.test(url)) {
      out = renameField(bytes, 0, (f, payload) => f.no === 6 && payload.length > 12000);
      label = "Spotify search: sponsored block hidden";
    } else if (/\/casita\/v.\/home\//.test(url)) {
      out = stripAds(bytes);
      label = "Spotify Home: no ad section found";
    } else if (/\/scrollsita\/v.\/scroll\/spotify/.test(url)) {
      out = renameField(bytes, 0, (f) => f.no === 30);
      label = "Spotify scroll: ad block hidden";
    }
    if (out) {
      if (!/\/casita\//.test(url)) console.log(label);
      doneBytes(out);
    } else {
      if (/\/casita\//.test(url)) console.log(label);
      $done({});
    }
  } catch (e) {
    console.log(`Spotify: response left unchanged (${e})`);
    $done({});
  }
}
