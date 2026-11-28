// ============================================================
// 服务端公共库：会话 cookie、Supabase admin、请求解析
// 说明：此文件曾被 .gitignore 意外排除，导致 /api/auth、/api/data 在
// 任何新克隆上都因模块缺失而 500。现在纳入版本库。
// 依赖环境变量：SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SESSION_SECRET
// ============================================================
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const COOKIE_NAME = 'mo_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 天
const MAX_BODY_BYTES = 256 * 1024;             // 请求体上限，防超大 payload

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function send(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function sendError(res, error) {
  const statusCode = error?.statusCode || 500;
  // 只在 5xx 记录堆栈；4xx 是客户端问题，不必污染日志
  if (statusCode >= 500) {
    console.error('[api]', error?.stack || error);
  }
  const message = statusCode >= 500
    ? '服务器开小差了，请稍后重试。'
    : (error?.message || '请求失败');
  send(res, statusCode, { error: message });
}

export async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('请求体过大');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('请求体不是合法 JSON');
    error.statusCode = 400;
    throw error;
  }
}

let cachedClient = null;

export function getSupabaseAdmin() {
  if (cachedClient) return cachedClient;
  cachedClient = createClient(
    requireEnv('SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return cachedClient;
}

// ---- 会话 cookie：payload.signature，签名用 HMAC-SHA256 ----

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function sign(payload) {
  return crypto
    .createHmac('sha256', requireEnv('SESSION_SECRET'))
    .update(payload)
    .digest('base64url');
}

function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value; // 非法百分号编码不该让整个请求 500
      }
    }
  }
  return out;
}

export function setSessionCookie(res, req, user) {
  const payload = b64url(JSON.stringify({
    uid: user.id,
    em: user.email ?? null,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  }));
  const token = `${payload}.${sign(payload)}`;
  const secure = (req?.headers?.['x-forwarded-proto'] || 'https') === 'https';
  const cookie = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ');
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res, req) {
  const secure = (req?.headers?.['x-forwarded-proto'] || 'https') === 'https';
  res.setHeader('Set-Cookie', [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; '));
}

export function getSessionUser(req) {
  const raw = parseCookies(req?.headers?.cookie)[COOKIE_NAME];
  if (!raw) return null;

  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;

  const payload = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  const expected = sign(payload);
  // 定长比较，避免时序侧信道
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.uid) return null;
    if (typeof data.exp === 'number' && data.exp * 1000 < Date.now()) return null;
    return { id: data.uid, email: data.em ?? null };
  } catch {
    return null;
  }
}

export function requireSessionUser(req) {
  const user = getSessionUser(req);
  if (!user) {
    const error = new Error('未登录或登录已过期');
    error.statusCode = 401;
    throw error;
  }
  return user;
}
