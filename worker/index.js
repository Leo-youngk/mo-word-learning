/**
 * 静态站点 + 词图（R2）
 * - /img/<key> 从 R2 读取，长缓存
 * - 其余走 dist 静态资源，未知路径回落 index.html
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/img/')) {
      const key = decodeURIComponent(url.pathname.slice('/img/'.length));
      const object = await env.IMG.get(key);
      if (!object) return new Response('not found', { status: 404 });
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set('etag', object.httpEtag);
      headers.set('cache-control', 'public, max-age=31536000, immutable');
      headers.set('access-control-allow-origin', '*');
      return new Response(object.body, { headers });
    }

    return env.ASSETS.fetch(request);
  },
};
