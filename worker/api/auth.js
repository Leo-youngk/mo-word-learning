// 认证：邮箱 + 密码（PBKDF2），会话用签名 cookie
import { hashPassword, safeEqual, uuid, json, fail } from '../lib/crypto.js';
import { createSessionCookie, clearSessionCookie, getSessionUser } from '../lib/session.js';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// 简单的内存级限流：同一 isolate 内，同一邮箱 10 分钟内 10 次
const attempts = new Map();
function tooMany(email) {
  const now = Date.now();
  const key = email;
  const record = attempts.get(key);
  if (!record || now - record.start > 10 * 60 * 1000) {
    attempts.set(key, { start: now, count: 1 });
    return false;
  }
  record.count += 1;
  return record.count > 10;
}

async function findUser(db, email) {
  return db.prepare('select id, email, pass_hash, salt from users where email = ?').bind(email).first();
}

export async function handleAuth(request, env) {
  const url = new URL(request.url);

  if (request.method === 'GET') {
    const user = await getSessionUser(request, env);
    return json({ user });
  }
  if (request.method !== 'POST') return fail(405, 'Method not allowed');

  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, '请求体不是合法 JSON');
  }

  const action = body.action;
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (action === 'logout') {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': clearSessionCookie(url),
      },
    });
  }

  if (action === 'resetPassword') {
    return fail(501, '暂不支持邮件重置，请直接用「登录 / 注册」创建新账号');
  }

  if (!email || !password) return fail(400, '邮箱和密码不能为空');
  if (!EMAIL_RE.test(email)) return fail(400, '邮箱格式不正确');
  if (password.length < 6) return fail(400, '密码至少 6 位');
  if (tooMany(email)) return fail(429, '尝试太频繁，请 10 分钟后再试');

  const db = env.DB;

  const signup = async () => {
    const { hash, salt } = await hashPassword(password);
    const user = { id: uuid(), email };
    try {
      await db.prepare('insert into users (id, email, pass_hash, salt, created_at) values (?, ?, ?, ?, ?)')
        .bind(user.id, email, hash, salt, Date.now()).run();
    } catch (error) {
      if (String(error.message || '').includes('UNIQUE')) return { error: '这个邮箱已经注册过了，直接登录吧' };
      throw error;
    }
    return { user };
  };

  const login = async () => {
    const row = await findUser(db, email);
    if (!row) return { error: '账号不存在' };
    const { hash } = await hashPassword(password, row.salt);
    if (!safeEqual(hash, row.pass_hash)) return { error: '密码不正确' };
    return { user: { id: row.id, email: row.email } };
  };

  let result;
  if (action === 'signup') {
    result = await signup();
  } else if (action === 'login') {
    result = await login();
  } else if (action === 'auto') {
    const row = await findUser(db, email);
    result = row ? await login() : await signup();
    if (result.error === '账号不存在') result = await signup();
  } else {
    return fail(400, '不支持的登录操作');
  }

  if (result.error) return fail(400, result.error);

  return new Response(JSON.stringify({ user: result.user }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Set-Cookie': await createSessionCookie(result.user, env, url),
    },
  });
}
