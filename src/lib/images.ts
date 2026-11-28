// 词图索引：public/data/images.json 由 scripts/build-images.mjs 生成
// 体积大，图片本体不进仓库；运行时按需加载，Service Worker 缓存

type Entry = [id: string, path: string, confidence: string];
interface ImageIndex {
  base: string;
  items: Record<string, Entry>;
}

let cache: Promise<ImageIndex | null> | null = null;

export function loadImageIndex(): Promise<ImageIndex | null> {
  if (!cache) {
    cache = fetch('/data/images.json')
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return cache;
}

const overrideBase = (import.meta.env.VITE_IMAGE_BASE as string | undefined)?.trim();

export async function getWordImage(word: string): Promise<string | null> {
  const index = await loadImageIndex();
  if (!index) return null;
  const entry = index.items[word.trim().toLowerCase()];
  if (!entry || !entry[1]) return null;
  const base = overrideBase || index.base;
  return base.endsWith('/') ? base + entry[1] : `${base}/${entry[1]}`;
}
