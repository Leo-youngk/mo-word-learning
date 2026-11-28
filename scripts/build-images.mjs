#!/usr/bin/env node
/**
 * 生成词图清单 public/data/images.json
 *
 * 输入：
 *   --deck <dir>   top4348_vol1 的 anki_data/palabras_*.txt（TSV）
 *   --paths <file> 图片路径清单（每行一条，例如 media/img/0601-0700/xxx.avif）
 *   --books cet6  参与匹配的词库（逗号分隔，默认 cet4,cet6,toefl）
 *
 * 输出：{ source, license, base, items: { word: [id, path, confidence] } }
 *
 * 只写清单，不下载图片 —— 图片走 CDN，仓库里只留这份 100KB 左右的映射。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

const deckDir = arg('deck');
const pathsFile = arg('paths');
const books = (arg('books', 'cet6')).split(',').map(s => s.trim()).filter(Boolean);

if (!deckDir || !pathsFile) {
  console.error('usage: node scripts/build-images.mjs --deck <dir> --paths <file> [--books cet4,cet6]');
  process.exit(1);
}

const STOP = new Set(`a an the to of in on at for with and or but is are was were be been being it its this that
these those he she they we you i his her their our your as by from into about than then so do does did not no
if when while which who whom whose what how`.split(/\s+/));

const tokens = text => new Set((String(text || '').toLowerCase().match(/[a-z']+/g) || [])
  .filter(w => w.length > 1 && !STOP.has(w)));

const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
};

// 词性归一：词库里是 n./vt./vi./adj.，牌组里是 [Noun]/[Verb]/[Preposition]
function posOf(token) {
  const t = String(token || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!t) return '';
  if (t.startsWith('prep')) return 'preposition';
  if (t.startsWith('pron')) return 'pronoun';
  if (t.startsWith('conj')) return 'conjunction';
  if (t.startsWith('adj')) return 'adjective';
  if (t.startsWith('adv')) return 'adverb';
  if (t.startsWith('n')) return 'noun';
  if (t.startsWith('v')) return 'verb';   // v / vt / vi 全部归为 verb
  return '';
}

// ---- 读牌组 ----
const deck = new Map();
for (const file of fs.readdirSync(deckDir)) {
  if (!/^palabras_\d+_\d+\.txt$/.test(file)) continue;
  for (const line of fs.readFileSync(path.join(deckDir, file), 'utf8').split('\n')) {
    const c = line.split('\t');
    if (c.length < 5 || !c[0]) continue;
    const m = /^\s*\[([A-Za-z]+)\]/.exec(c[4]);
    deck.set(c[0].toLowerCase(), {
      id: c[0],
      word: c[1].trim().toLowerCase(),
      pos: m ? posOf(m[1]) : '',
      tokens: tokens(c[3]),
    });
  }
}

// ---- 读图片路径：按义项 ID 归组 ----
const byId = new Map();
for (const raw of fs.readFileSync(pathsFile, 'utf8').split('\n')) {
  const p = raw.trim();
  if (!p) continue;
  const parts = p.split('/').pop().toLowerCase().split('_');
  const id = parts.slice(0, 3).find(t => deck.has(t));
  if (!id) continue;
  if (!byId.has(id)) byId.set(id, p);
}

const byWord = new Map();
for (const [id, meta] of deck) {
  if (!byId.has(id)) continue;
  if (!byWord.has(meta.word)) byWord.set(meta.word, []);
  byWord.get(meta.word).push(id);
}

// ---- 逐词选义项 ----
const items = {};
for (const book of books) {
  const file = path.join(ROOT, 'public/data', `${book}.json`);
  if (!fs.existsSync(file)) continue;
  for (const entry of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    const word = entry.word.toLowerCase();
    if (items[word]) continue;
    const ids = byWord.get(word);
    if (!ids) continue;

    const ourPos = new Set((entry.translations || [])
      .map(t => posOf(t.type)).filter(Boolean));
    const ourTokens = tokens(entry.example?.en);

    let best = null;
    for (const id of ids) {
      const meta = deck.get(id);
      const posHit = meta.pos && ourPos.has(meta.pos) ? 1 : 0;
      const sim = jaccard(ourTokens, meta.tokens);
      const score = posHit * 0.5 + sim * 0.5;
      if (!best || score > best.score) best = { id, posHit, sim, score };
    }
    if (!best) continue;

    const confidence = best.sim >= 0.25 || (best.posHit && best.sim >= 0.12)
      ? 'high'
      : best.posHit || ids.length === 1 ? 'mid' : 'low';
    if (confidence === 'low') continue;

    items[word] = [deck.get(best.id).id, byId.get(best.id), confidence];
  }
}

const out = {
  source: 'andrewphilip6mg-debug/top4348_vol1',
  license: 'MIT (repo)',
  base: 'https://raw.githubusercontent.com/andrewphilip6mg-debug/top4348_vol1/HEAD/',
  items,
};

const target = path.join(ROOT, 'public/data/images.json');
fs.writeFileSync(target, JSON.stringify(out));
console.log(`写出 ${target}：${Object.keys(items).length} 个词，${(fs.statSync(target).size / 1024).toFixed(0)} KB`);
