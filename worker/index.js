/**
 * Cloudflare Worker 入口
 * - /api/* 交给现有的 Vercel Serverless 处理函数（用一层适配器把 Request 转成 req/res）
 * - 其余请求交给静态资源（dist/），未知路径回落到 index.html（SPA）
 */
import authHandler from '../api/auth.js';
import dataHandler from '../api/data.js';
import syncHandler from '../api/sync.js';

const ROUTES = {
  '/api/auth': authHandler,
  '/api/data': dataHandler,
  '/api/sync': syncHandler,
};

function createResponseCollector() {
  const headers = new Headers();
  let status = 200;
  const chunks = [];

  const res = {
    setHeader(name, value) {
      if (Array.isArray(value)) value.forEach(v => headers.append(name, String(v)));
      else headers.set(name, String(value));
    },
    getHeader(name) { return headers.get(name); },
    get statusCode() { return status; },
    set statusCode(value) { status = value; },
    end(body) { if (body !== undefined && body !== null) chunks.push(body); },
    write(body) { if (body !== undefined && body !== null) chunks.push(body); },
    json(payload) { this.setHeader('Content-Type', 'application/json; charset=utf-8'); this.end(JSON.stringify(payload)); },
  };

  return {
    res,
    build() {
      return new Response(chunks.join(''), { status, headers });
    },
  };
}

function toNodeRequest(request, url) {
  const headers = {};
  request.headers.forEach((value, key) => { headers[key] = value; });

  const req = {
    method: request.method,
    url: request.url,
    headers,
    query: Object.fromEntries(url.searchParams.entries()),
    body: request.body,
  };

  // 现有 readJson() 用 for await 读取请求体
  req[Symbol.asyncIterator] = async function* iterate() {
    if (!request.body) return;
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  };

  return req;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const handler = ROUTES[url.pathname];

    if (handler) {
      const { res, build } = createResponseCollector();
      try {
        await handler(toNodeRequest(request, url), res);
      } catch (error) {
        // 处理函数自己应该 catch；这里兜底，避免整个请求崩掉
        console.error('[worker] unhandled', error);
        return new Response(JSON.stringify({ error: '服务器开小差了' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
      return build();
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: '接口不存在' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
