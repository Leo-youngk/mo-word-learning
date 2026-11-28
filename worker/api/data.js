// 数据接口：settings / progress / session / activity，全部落在 D1
import { json, fail, uuid } from '../lib/crypto.js';
import { getSessionUser } from '../lib/session.js';

const DEFAULT_SETTINGS = {
  currentBookId: 'cet6',
  dailyMinNewWords: 25,
  currentWordIndexByBook: {},
  streakCount: 0,
  lastStudyDate: '',
  themeMode: 'zen',
  motionLevel: 'standard',
};

const parse = value => {
  try { return JSON.parse(value); } catch { return null; }
};

// ---------- settings ----------
async function settingsGet(db, userId) {
  const row = await db.prepare('select data from settings where user_id = ?').bind(userId).first();
  return { ...DEFAULT_SETTINGS, ...(row ? parse(row.data) || {} : {}) };
}

async function settingsSave(db, userId, settings) {
  await db.prepare('insert into settings (user_id, data, updated_at) values (?, ?, ?) on conflict(user_id) do update set data = excluded.data, updated_at = excluded.updated_at')
    .bind(userId, JSON.stringify(settings), Date.now()).run();
  return settings;
}

// ---------- progress ----------
function progressColumns(record) {
  return {
    id: record.wordId,
    bookId: record.bookId ?? null,
    status: record.status ?? null,
    graduated: record.graduated ? 1 : 0,
    nextReviewDate: record.nextReviewDate ?? null,
  };
}

async function progressSave(db, userId, record) {
  const c = progressColumns(record);
  await db.prepare(`insert into progress (user_id, id, book_id, status, graduated, next_review_date, data, updated_at)
    values (?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(user_id, id) do update set book_id = excluded.book_id, status = excluded.status,
      graduated = excluded.graduated, next_review_date = excluded.next_review_date,
      data = excluded.data, updated_at = excluded.updated_at`)
    .bind(userId, c.id, c.bookId, c.status, c.graduated, c.nextReviewDate, JSON.stringify(record), Date.now()).run();
  return { ok: true };
}

const rowsToItems = rows => rows.map(row => parse(row.data)).filter(Boolean);

// ---------- sessions ----------
async function sessionGetActive(db, userId, date) {
  const row = await db.prepare(`select data from sessions where user_id = ? and date = ? and status = 'active'
    order by batch_index desc limit 1`).bind(userId, date).first();
  return row ? parse(row.data) : null;
}

async function sessionSave(db, userId, session) {
  const id = session.id || uuid();
  const payload = { ...session, id, status: session.status || 'active' };
  await db.prepare(`insert into sessions (id, user_id, date, status, batch_index, data, updated_at)
    values (?, ?, ?, ?, ?, ?, ?)
    on conflict(id) do update set status = excluded.status, batch_index = excluded.batch_index,
      data = excluded.data, updated_at = excluded.updated_at`)
    .bind(id, userId, payload.date, payload.status, Number(payload.batchIndex ?? 0), JSON.stringify(payload), Date.now()).run();
  return payload;
}

async function sessionCreateExtra(db, userId, payload) {
  const date = payload.date;
  const maxRow = await db.prepare('select max(batch_index) as maxBatch from sessions where user_id = ? and date = ?')
    .bind(userId, date).first();
  const batchIndex = Number(maxRow?.maxBatch ?? 0) + 1;

  const session = {
    id: uuid(),
    date,
    bookId: payload.bookId,
    sessionType: 'extra',
    batchIndex,
    status: 'active',
    phase: 'review',
    currentIndex: 0,
    reviewWordIds: payload.reviewWordIds || [],
    newWordIds: payload.newWordIds || [],
    completedWordIds: [],
    wordResults: {},
    plannedNextWordIndex: payload.plannedNextWordIndex ?? 0,
  };

  await db.prepare(`insert into sessions (id, user_id, date, status, batch_index, data, updated_at)
    values (?, ?, ?, ?, ?, ?, ?)`)
    .bind(session.id, userId, date, 'active', batchIndex, JSON.stringify(session), Date.now()).run();
  return session;
}

// ---------- activity ----------
async function activityGet(db, userId, date) {
  const row = await db.prepare('select * from activities where user_id = ? and date = ?').bind(userId, date).first();
  if (!row) return null;
  return {
    date: row.date,
    bookId: row.book_id,
    newWordsCount: row.new_words_count,
    reviewWordsCount: row.review_words_count,
    totalWordsStudied: row.total_words_studied,
  };
}

async function activityUpsert(db, userId, activity) {
  await db.prepare(`insert into activities (user_id, date, book_id, new_words_count, review_words_count, total_words_studied, updated_at)
    values (?, ?, ?, ?, ?, ?, ?)
    on conflict(user_id, date) do update set book_id = excluded.book_id,
      new_words_count = excluded.new_words_count, review_words_count = excluded.review_words_count,
      total_words_studied = excluded.total_words_studied, updated_at = excluded.updated_at`)
    .bind(userId, activity.date, activity.bookId ?? null, activity.newWordsCount ?? 0,
      activity.reviewWordsCount ?? 0, activity.totalWordsStudied ?? 0, Date.now()).run();
  return activity;
}

// ---------- 路由 ----------
export async function handleData(request, env) {
  if (request.method !== 'POST') return fail(405, 'Method not allowed');

  const user = await getSessionUser(request, env);
  if (!user) return fail(401, '未登录或登录已过期');

  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, '请求体不是合法 JSON');
  }

  const { scope, action } = body;
  const payload = body.payload || {};
  const db = env.DB;
  const userId = user.id;

  try {
    if (scope === 'settings') {
      if (action === 'get') return json({ settings: await settingsGet(db, userId) });
      if (action === 'save') return json({ settings: await settingsSave(db, userId, { ...DEFAULT_SETTINGS, ...payload.settings }) });
      if (action === 'updatePartial') {
        const current = await settingsGet(db, userId);
        return json({ settings: await settingsSave(db, userId, { ...current, ...payload.partial }) });
      }
    }

    if (scope === 'progress') {
      if (action === 'getAll') {
        const rows = await db.prepare('select data from progress where user_id = ?').bind(userId).all();
        return json({ items: rowsToItems(rows.results || []) });
      }
      if (action === 'getOne') {
        const row = await db.prepare('select data from progress where user_id = ? and id = ?').bind(userId, payload.wordId).first();
        return json({ item: row ? parse(row.data) : null });
      }
      if (action === 'getByBook') {
        const rows = await db.prepare('select data from progress where user_id = ? and book_id = ?').bind(userId, payload.bookId).all();
        return json({ items: rowsToItems(rows.results || []) });
      }
      if (action === 'getDueWords') {
        const rows = await db.prepare(`select data from progress
          where user_id = ? and book_id = ? and next_review_date is not null and next_review_date <= ?
            and (status = 'fuzzy' or (status = 'mastered' and graduated = 1))`)
          .bind(userId, payload.bookId, payload.today).all();
        return json({ items: rowsToItems(rows.results || []) });
      }
      if (action === 'save') {
        return json(await progressSave(db, userId, payload.record));
      }
      if (action === 'countMastered' || action === 'countFuzzy') {
        const status = action === 'countMastered' ? 'mastered' : 'fuzzy';
        const row = payload.bookId
          ? await db.prepare('select count(*) as n from progress where user_id = ? and status = ? and book_id = ?').bind(userId, status, payload.bookId).first()
          : await db.prepare('select count(*) as n from progress where user_id = ? and status = ?').bind(userId, status).first();
        return json({ count: Number(row?.n ?? 0) });
      }
    }

    if (scope === 'session') {
      if (action === 'getActive') return json({ session: await sessionGetActive(db, userId, payload.date) });
      if (action === 'getAllActive') {
        const rows = await db.prepare(`select data from sessions where user_id = ? and date = ? and status = 'active' order by batch_index asc`)
          .bind(userId, payload.date).all();
        return json({ sessions: (rows.results || []).map(r => parse(r.data)).filter(Boolean) });
      }
      if (action === 'save') return json({ session: await sessionSave(db, userId, payload.session) });
      if (action === 'complete') {
        await db.prepare(`update sessions set status = 'completed', updated_at = ? where id = ? and user_id = ?`)
          .bind(Date.now(), payload.sessionId, userId).run();
        return json({ ok: true });
      }
      if (action === 'createExtra') return json({ session: await sessionCreateExtra(db, userId, payload) });
    }

    if (scope === 'activity') {
      if (action === 'getDaily') return json({ activity: await activityGet(db, userId, payload.date) });
      if (action === 'getRecent') {
        const days = Math.min(Math.max(1, Number(payload.days || 7)), 60);
        const rows = await db.prepare('select * from activities where user_id = ? order by date desc limit ?')
          .bind(userId, days).all();
        return json({
          activities: (rows.results || []).map(row => ({
            date: row.date,
            bookId: row.book_id,
            newWordsCount: row.new_words_count,
            reviewWordsCount: row.review_words_count,
            totalWordsStudied: row.total_words_studied,
          })),
        });
      }
      if (action === 'upsert') return json({ activity: await activityUpsert(db, userId, payload.activity) });
      if (action === 'increment') {
        const current = await activityGet(db, userId, payload.date) || {
          date: payload.date, bookId: payload.bookId, newWordsCount: 0, reviewWordsCount: 0, totalWordsStudied: 0,
        };
        const next = {
          ...current,
          bookId: current.bookId || payload.bookId,
          newWordsCount: current.newWordsCount + (payload.isNew ? 1 : 0),
          reviewWordsCount: current.reviewWordsCount + (payload.isNew ? 0 : 1),
          totalWordsStudied: current.totalWordsStudied + 1,
        };
        return json({ activity: await activityUpsert(db, userId, next) });
      }
    }

    return fail(400, `不支持的操作：${scope}/${action}`);
  } catch (error) {
    console.error('[data]', error);
    return json({ error: '保存失败，请稍后重试' }, 500);
  }
}
