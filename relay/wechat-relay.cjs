'use strict';
/**
 * Local relay for obsidian-notion-style task reminders.
 * It reads the already-linked MiniMax Code WeChat bot binding, mirrors that binding
 * into its own private directory without writing to MiniMax Code state, keeps its
 * own inbound cursor/context token, and sends plain-text reminders over the official
 * iLink Bot API. Bind to loopback only.
 */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const SERVICE = 'obsidian-notion-style-wechat-relay';
const VERSION = '1.1.0';
const MAX_BODY = 32 * 1024;
const MAX_TEXT = 1800;
const hdrVersion = String((2 << 16) | (4 << 8) | 6);
const baseInfo = { channel_version: '2.4.6', bot_agent: 'Mavis/2.4.6' };

function localBaseDir() {
  return process.env.WECHAT_RELAY_HOME || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ObsidianNotionStyleWechatRelay');
}
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return undefined; } }
function writePrivateJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch {}
}
function defaultMcDir() {
  const copied = path.join(localBaseDir(), 'mcode');
  for (const dir of [process.env.WECHAT_RELAY_MCODE_DIR, process.env.MCODE_DATA_DIR, copied, path.join(os.homedir(), '.minimax')]) {
    if (dir && fs.existsSync(path.join(dir, 'wechat-channel.yaml'))) return dir;
  }
  return copied;
}
function config() {
  const baseDir = localBaseDir();
  const configPath = process.env.WECHAT_RELAY_CONFIG || path.join(baseDir, 'config.json');
  const saved = readJson(configPath) || {};
  const resolve = value => value && path.isAbsolute(value) ? value : value ? path.resolve(path.dirname(configPath), value) : undefined;
  const envToken = process.env.WECHAT_RELAY_TOKEN_FILE ? path.resolve(process.env.WECHAT_RELAY_TOKEN_FILE) : undefined;
  const envState = process.env.WECHAT_RELAY_STATE_FILE ? path.resolve(process.env.WECHAT_RELAY_STATE_FILE) : undefined;
  const envSource = process.env.WECHAT_RELAY_SOURCE_FILE ? path.resolve(process.env.WECHAT_RELAY_SOURCE_FILE) : undefined;
  return {
    baseDir,
    configPath,
    host: '127.0.0.1',
    port: Number(process.env.WECHAT_RELAY_PORT || saved.port || 19347),
    agent: process.env.WECHAT_RELAY_AGENT || saved.agent || 'mavis',
    mcodeDataDir: process.env.WECHAT_RELAY_MCODE_DIR || resolve(saved.mcodeDir || saved.mcodeDataDir) || defaultMcDir(),
    sourceFile: envSource || resolve(saved.sourceFile),
    tokenFile: envToken || resolve(saved.tokenFile) || path.join(baseDir, 'token.txt'),
    stateFile: envState || resolve(saved.stateFile) || path.join(baseDir, 'state.json'),
    maxOutboundPerContext: Number(saved.maxOutboundPerContext || 10),
  };
}
const CFG = config();
fs.mkdirSync(CFG.baseDir, { recursive: true });

function loadToken() {
  try {
    const existing = fs.readFileSync(CFG.tokenFile, 'utf8').trim();
    if (existing) return existing;
  } catch {}
  fs.mkdirSync(path.dirname(CFG.tokenFile), { recursive: true });
  const token = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(CFG.tokenFile, token + '\n', { mode: 0o600 });
  try { fs.chmodSync(CFG.tokenFile, 0o600); } catch {}
  return token;
}
const RELAY_TOKEN = loadToken();

function unquote(value) {
  const v = String(value || '').trim();
  if (v.length >= 2 && ((v[0] === '"' && v.at(-1) === '"') || (v[0] === "'" && v.at(-1) === "'"))) return v.slice(1, -1);
  return v;
}
function bindingFile() {
  const copy = path.join(CFG.baseDir, 'mcode', 'wechat-channel.yaml');
  const sources = [];
  if (CFG.sourceFile) sources.push(CFG.sourceFile);
  if (CFG.mcodeDataDir) sources.push(path.join(CFG.mcodeDataDir, 'wechat-channel.yaml'));
  for (const source of sources) {
    try {
      const full = path.resolve(source);
      if (full === path.resolve(copy)) return copy;
      if (!fs.existsSync(full)) continue;
      const stat = fs.statSync(full);
      let stale = true;
      try {
        const current = fs.statSync(copy);
        stale = stat.mtimeMs > current.mtimeMs || stat.size !== current.size;
      } catch {}
      if (stale) {
        fs.mkdirSync(path.dirname(copy), { recursive: true });
        const tmp = copy + '.' + process.pid + '.tmp';
        fs.copyFileSync(full, tmp);
        try { fs.chmodSync(tmp, 0o600); } catch {}
        fs.renameSync(tmp, copy);
        try { fs.chmodSync(copy, 0o600); } catch {}
      }
      return copy;
    } catch {}
  }
  return fs.existsSync(copy) ? copy : path.join(CFG.mcodeDataDir || CFG.baseDir, 'wechat-channel.yaml');
}
function loadBinding() {
  const file = bindingFile();
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const key = 'wechat:' + CFG.agent;
  const start = lines.findIndex(line => line.trim() === key + ':' && /^\s{2}\S/.test(line));
  if (start < 0) return undefined;
  const values = {}, creator = {};
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const indent = /^ */.exec(line)[0].length;
    if (indent <= 2) break;
    const m = /^\s+([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    if (indent === 4) {
      if (m[1] === 'registrationCreator') continue;
      values[m[1]] = unquote(m[2]);
    } else if (indent >= 6) creator[m[1]] = unquote(m[2]);
  }
  if (!values.botToken || values.enabled !== 'true' || values.connected !== 'true' || values.mode !== 'polling') return undefined;
  return {
    clientId: values.clientId || key,
    agentName: values.agentName || CFG.agent,
    botToken: values.botToken,
    baseUrl: values.baseUrl || 'https://ilinkai.weixin.qq.com',
    creator: creator.userId ? creator : undefined,
  };
}

function loadState() {
  const s = readJson(CFG.stateFile) || {};
  return {
    cursor: typeof s.cursor === 'string' ? s.cursor : '',
    chatId: typeof s.chatId === 'string' ? s.chatId : '',
    contextToken: typeof s.contextToken === 'string' ? s.contextToken : '',
    contextReceivedAt: Number(s.contextReceivedAt || 0),
    sentCount: Number(s.sentCount || 0),
  };
}
let state = loadState();
function saveState() { writePrivateJson(CFG.stateFile, state); }

function requestJson(binding, endpoint, payload, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u = new URL(endpoint, binding.baseUrl.endsWith('/') ? binding.baseUrl : binding.baseUrl + '/');
    const lib = u.protocol === 'http:' ? http : https;
    const raw = JSON.stringify(payload);
    const uin = Buffer.from(String(crypto.randomBytes(4).readUInt32BE(0)), 'utf8').toString('base64');
    const req = lib.request(u, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(raw),
        AuthorizationType: 'ilink_bot_token',
        'X-WECHAT-UIN': uin,
        'iLink-App-Id': 'bot',
        'iLink-App-ClientVersion': hdrVersion,
        Authorization: 'Bearer ' + binding.botToken.trim(),
      },
    }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => {
        let data = {};
        try { data = text ? JSON.parse(text) : {}; } catch {}
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const err = new Error('wechat_http_' + res.statusCode);
          err.httpStatus = res.statusCode;
          return reject(err);
        }
        if ((typeof data.ret === 'number' && data.ret !== 0) || (typeof data.errcode === 'number' && data.errcode !== 0)) {
          const err = new Error('wechat_business_error');
          err.ilinkRet = data.ret ?? data.errcode;
          err.businessMessage = String(data.errmsg || '');
          return reject(err);
        }
        resolve(data);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(Object.assign(new Error('wechat_timeout'), { code: 'WECHAT_TIMEOUT' })));
    req.on('error', reject);
    req.end(raw);
  });
}

let stopped = false;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function pollLoop() {
  while (!stopped) {
    let binding;
    try { binding = loadBinding(); } catch { binding = undefined; }
    if (!binding) { await sleep(2000); continue; }
    try {
      const data = await requestJson(binding, 'ilink/bot/getupdates', { get_updates_buf: state.cursor, base_info: baseInfo }, 35000);
      if (typeof data.get_updates_buf === 'string' && data.get_updates_buf) state.cursor = data.get_updates_buf;
      const msgs = Array.isArray(data.msgs) ? data.msgs : [];
      let changed = false;
      for (const msg of msgs) {
        if (!msg || typeof msg.context_token !== 'string' || !msg.context_token) continue;
        if (!msg.from_user_id || typeof msg.from_user_id !== 'string') continue;
        if (binding.creator?.userId && msg.from_user_id !== binding.creator.userId) continue;
        state.chatId = msg.from_user_id;
        state.contextToken = msg.context_token;
        state.contextReceivedAt = Date.now();
        state.sentCount = 0;
        changed = true;
      }
      if (changed || data.get_updates_buf) saveState();
    } catch (error) {
      if (!stopped) await sleep(1200);
    }
  }
}

let queue = Promise.resolve();
function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}
function HttpError(status, code, message) { const e = new Error(message); e.status = status; e.code = code; return e; }
async function sendText(text) {
  const binding = loadBinding();
  if (!binding) throw HttpError(503, 'WECHAT_BINDING_UNAVAILABLE', '微信绑定不可用，请在 MiniMax Code 中重新连接微信 Bot。');
  if (!state.contextToken || !state.chatId) throw HttpError(409, 'WECHAT_CONTEXT_REQUIRED', '请先在微信中给机器人发送任意一条消息，然后再试。');
  if (state.sentCount >= CFG.maxOutboundPerContext) {
    state.contextToken = '';
    saveState();
    throw HttpError(429, 'WECHAT_CONTEXT_EXHAUSTED', '请先在微信中给机器人发送一条新消息，以继续接收提醒。');
  }
  const clientId = 'obs-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
  try {
    await requestJson(binding, 'ilink/bot/sendmessage', {
      msg: {
        from_user_id: '',
        to_user_id: state.chatId,
        client_id: clientId,
        message_type: 2,
        message_state: 2,
        item_list: [{ type: 1, text_item: { text } }],
        context_token: state.contextToken,
      },
      base_info: baseInfo,
    }, 15000);
  } catch (error) {
    const business = String(error.businessMessage || '') + ' ' + String(error.ilinkRet ?? '');
    if (/context|token|expired|invalid|session/i.test(business) || error.ilinkRet === -14) {
      state.contextToken = '';
      saveState();
      throw HttpError(409, 'WECHAT_CONTEXT_EXPIRED', '微信提醒上下文已失效，请先在微信中给机器人发送一条新消息。');
    }
    if (error.httpStatus && error.httpStatus >= 400 && error.httpStatus < 500) {
      throw HttpError(409, 'WECHAT_CONTEXT_REJECTED', '微信通道拒绝了当前会话上下文，请先在微信中给机器人发送一条新消息。');
    }
    throw HttpError(502, 'WECHAT_SEND_FAILED', '微信提醒发送失败，请稍后重试。');
  }
  state.sentCount += 1;
  if (state.sentCount >= CFG.maxOutboundPerContext) state.contextToken = '';
  saveState();
  return { ok: true, status: 'sent', messageId: clientId, textLength: text.length };
}

function authorized(req) {
  const given = String(req.headers.authorization || '');
  const expected = 'Bearer ' + RELAY_TOKEN;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
async function handle(req, res) {
  if (req.method === 'GET' && req.url === '/health') {
    let bindingOk = false;
    try { bindingOk = Boolean(loadBinding()); } catch {}
    return sendJson(res, 200, {
      ok: true, service: SERVICE, version: VERSION, platform: 'wechat', bindingAvailable: bindingOk,
      contextReady: Boolean(bindingOk && state.contextToken && state.chatId),
      remainingContext: state.contextToken ? Math.max(0, CFG.maxOutboundPerContext - state.sentCount) : 0,
    });
  }
  if (req.method !== 'POST' || req.url !== '/send') return sendJson(res, 404, { ok: false, code: 'NOT_FOUND' });
  if (!authorized(req)) return sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', message: '访问令牌无效。' });
  let bytes = 0; const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > MAX_BODY) return sendJson(res, 413, { ok: false, code: 'BODY_TOO_LARGE' });
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return sendJson(res, 400, { ok: false, code: 'INVALID_JSON' }); }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text) return sendJson(res, 400, { ok: false, code: 'EMPTY_TEXT', message: '提醒内容不能为空。' });
  if ([...text].length > MAX_TEXT) return sendJson(res, 413, { ok: false, code: 'TEXT_TOO_LONG', message: '提醒内容过长。' });
  try {
    const result = await enqueue(() => sendText(text));
    return sendJson(res, 200, result);
  } catch (error) {
    return sendJson(res, error.status || 502, { ok: false, code: error.code || 'WECHAT_SEND_FAILED', message: error.message || '微信提醒发送失败。' });
  }
}

const server = http.createServer((req, res) => { handle(req, res).catch(() => { if (!res.headersSent) sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR' }); else res.end(); }); });
server.on('error', error => {
  if (error.code === 'EADDRINUSE') { console.log(JSON.stringify({ event: 'already_running', service: SERVICE })); process.exit(0); }
  console.error(JSON.stringify({ event: 'server_error', code: error.code || 'ERROR' }));
  process.exit(1);
});
server.listen(CFG.port, CFG.host, () => {
  console.log(JSON.stringify({ event: 'listening', service: SERVICE, version: VERSION, host: CFG.host, port: CFG.port }));
  void pollLoop();
});
function shutdown() { stopped = true; server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
