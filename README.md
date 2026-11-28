# 默 (Mo) · 英语背单词 PWA

> 安静地记单词。黑白极简，一次只做一件事。

React 18 + TypeScript + Vite，离线优先，IndexedDB 本地存储，Supabase 做账户与云端进度。

## 快速开始

```bash
npm install
npm run dev        # 本地开发
npm run typecheck  # 类型检查
npm test           # 单元测试（vitest）
npm run build      # 生产构建
```

环境变量见 `.env.example`。部署到 Vercel 时至少需要 `SUPABASE_URL`、
`SUPABASE_SERVICE_ROLE_KEY`、`SESSION_SECRET`；前端需要 `VITE_SUPABASE_URL`、
`VITE_SUPABASE_ANON_KEY`。数据库结构见 `supabase/schema.sql`（在 Supabase SQL Editor 里整段执行）。

## 部署

### Cloudflare（Workers + 静态资源）

```bash
npm run build
npx wrangler deploy
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put SESSION_SECRET      # 随机 32 字节以上
```

`worker/index.js` 把 `/api/*` 交给现有的 `api/` 处理函数（一层 Request↔req/res 适配），
其余请求走 `dist/` 静态资源，未知路径回落 `index.html`。

### Vercel

`vercel.json` 已就绪，导入仓库即可；环境变量同上（不要加 `SESSION_SECRET` 以外的自定义项）。

## 学习流程（v2）

```
REVIEW（复习） → ROUND_1（新词） → SUMMARY
```

- **复习**：先看中文，点「查看答案」揭晓；三档判定 —— 忘了 / 模糊 / 会了。
  也可以直接滑：左滑忘了、上滑模糊、右滑会了。没揭晓时右滑会被弹回（防止自欺）。
- **新词**：只给一个「下一个」，另有低调的「明天再考」（标为顽固词，明天优先复习）。
  第一次见一个词就问「模糊还是已掌握」没有信息量，所以删掉了这个判断。
- **撤销**：任何判定后 5 秒内可撤销。判定会延迟 5 秒落库，撤销即取消写入。
- **进度**：只在顶部显示 `12 / 25` 和一条细线，不再用三层进度。

## 间隔重复

| 阶段 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 间隔 | 1 天 | 2 天 | 4 天 | 7 天 | 15 天 |

- 会了 → 阶段 +1；模糊 → 保持阶段、按当前间隔重排；忘了 → 退回阶段 1，连续两次标为顽固词
- 阶段 5 视为毕业，但**不永久移除**：仍按 30 天抽查一次

入口在 `src/lib/scheduler.ts` 的 `applyVerdict()`，有对应单测（`scheduler.test.ts`）。

## 词图

`public/data/images.json` 是「单词 → 图片路径」清单（约 1200 个 CET6 词）。
图片本体**不进仓库**（否则几百 MB），运行时按需加载：

```bash
VITE_IMAGE_BASE=https://your-cdn.example.com/wordimg/   # 留空则用清单里的默认前缀
```

默认前缀指向开源项目 `andrewphilip6mg-debug/top4348_vol1`（MIT，4348 高频词、7200 张图）。
要完全离线，把图片压到 512px（AVIF/WebP，单张约 10–15 KB）后放进 `public/wordimg/`，
该目录已在 `.gitignore` 里——建议上传到 R2/CDN 而不是提交进 git。

生成清单与义项对齐：

```bash
node scripts/build-images.mjs --deck /path/to/palabras_dir --out public/data/images.json
```

**注意**：图对的是"词"不一定对"义项"（`tank` 的图是加油枪，而卡片释义是「水箱」）。
所以清单里带 `confidence`，只有 high/mid 才会被渲染。

## 目录

```
api/          Vercel Serverless：auth / data / sync（server.js 为公共库）
public/data/  词库与词图清单
scripts/      词库处理、词图清单生成
src/lib/      调度算法、IndexedDB、云同步、音效、AI
src/services/ 进度 / 会话 / 设置 / 每日活动
src/hooks/    学习状态机、词库、词图
supabase/     数据库结构
```

## 已知限制

1. Web Speech API 在部分浏览器/系统上不支持离线发音
2. 图片与部分词义项可能对不上（见上文 confidence）
3. 「放弃本次进度」目前等价于保存后退出，不会回滚已写入的记录
