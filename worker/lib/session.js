// 会话 cookie：payload.signature，HMAC-SHA256 签名，HttpOnly + SameSite=Lax
import { b64url, fromB64url, hmac, safeEqual } from './crypto.js';

const COOKIE = 'mo_session';
const TTL_SECONDS = 60 * 60 * 24 * 30;

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export async function createSessionCookie(user, env, url) {
  const payload = b64url(JSON.stringify({
    uid: user.id,
    em: user.email ?? null,
    exp: Math.floor(Date.now() / 1000) + TTL_SECONDS,
  }));
  const token = `${payload}.${await hmac(payload, env.SESSION_SECRET)}`;
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_SECONDS}${secure}`;
}

export function clearSessionCookie(url) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function getSessionUser(request, env) {
  const raw = parseCookies(request.headers.get('cookie'))[COOKIE];
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;

  const payload = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  const expected = await hmac(payload, env.SESSION_SECRET);
  if (!safeEqual(signature, expected)) return null;

  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    if (!data?.uid) return null;
    if (typeof data.exp === 'number' && data.exp * 1000 < Date.now()) return null;
    return { id: data.uid, email: data.em ?? null };
  } catch {
    return null;
  }
}

export function requireUser(user) {
  if (!user) {
    const error = new Error('未登录或登录已过期');
    error.statusCode = 401;
    throw error;
  }
  return user;
}
