/**
 * Cloudflare Worker 入口（D1 版，无 Supabase）
 * - /api/auth、/api/data 由 worker/api/* 处理
 * - 其余走静态资源 dist/，未知路径回落 index.html（SPA）
 */
import { handleAuth } from './api/auth.js';
import { handleData } from './api/data.js';
import { json } from './lib/crypto.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === '/api/auth') return await handleAuth(request, env);
      if (url.pathname === '/api/data') return await handleData(request, env);
      if (url.pathname === '/api/sync') return json({ error: '同步接口已停用（改用 /api/data）' }, 410);
      if (url.pathname.startsWith('/api/')) return json({ error: '接口不存在' }, 404);
    } catch (error) {
      console.error('[worker]', error);
      return json({ error: '服务器开小差了' }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};
