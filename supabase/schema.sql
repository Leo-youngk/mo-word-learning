-- ============================================================
-- 默 Mo · 数据库结构（Supabase / PostgreSQL）
-- 说明：本文件此前被 .gitignore 排除，导致仓库无法复现表结构。
-- 表与字段全部对齐 api/data.js、api/sync.js 中的读写代码。
-- 用法：在 Supabase SQL Editor 里整段执行即可。
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- 用户设置 ----------
create table if not exists momo_user_settings (
  user_id                  uuid primary key,
  id                       text not null default 'settings',
  current_book_id          text not null default 'cet6',
  daily_min_new_words      integer not null default 25,
  current_word_index_by_book jsonb not null default '{}'::jsonb,
  streak_count             integer not null default 0,
  last_study_date          date,
  theme_mode               text not null default 'zen',
  motion_level             text not null default 'standard',
  updated_at               timestamptz not null default now()
);

-- ---------- 单词进度 ----------
create table if not exists momo_word_progress (
  user_id             uuid not null,
  id                  text not null,          -- wordId，如 cet6-abuse
  word                text not null,
  book_id             text,
  status              text,                   -- fuzzy | mastered
  stage               integer,
  next_review_date    date,
  last_review_date    date,
  first_seen_date     date,
  first_learn_date    date,
  last_marked_date    date,
  fuzzy_count         integer not null default 0,
  review_count        integer not null default 0,
  consecutive_correct integer not null default 0,
  consecutive_wrong   integer not null default 0,
  total_reviews       integer not null default 0,
  total_correct       integer not null default 0,
  is_stubborn         boolean not null default false,
  graduated           boolean not null default false,
  updated_at          timestamptz not null default now(),
  primary key (user_id, id)                   -- 对应 onConflict: 'user_id,id'
);

create index if not exists idx_momo_word_progress_user_book
  on momo_word_progress (user_id, book_id);

-- ---------- 学习会话 ----------
create table if not exists momo_learning_sessions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null,
  date                   date not null,
  book_id                text not null,
  session_type           text not null default 'daily',   -- daily | extra
  batch_index            integer not null default 0,
  status                 text not null default 'active',  -- active | completed
  phase                  text not null,                   -- review|round1|round2|round3|round4|summary
  current_index          integer not null default 0,
  review_word_ids        jsonb not null default '[]'::jsonb,
  new_word_ids           jsonb not null default '[]'::jsonb,
  completed_word_ids     jsonb not null default '[]'::jsonb,
  word_results           jsonb not null default '{}'::jsonb,
  planned_next_word_index integer,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- 代码里 createExtraSessionRecord 会捕获 23505 并匹配这个索引名，改名会破坏重试逻辑
create unique index if not exists idx_momo_learning_sessions_user_date_batch
  on momo_learning_sessions (user_id, date, batch_index);

create index if not exists idx_momo_learning_sessions_user_date_status
  on momo_learning_sessions (user_id, date, status);

-- ---------- 每日活动 ----------
create table if not exists momo_daily_activities (
  user_id            uuid not null,
  date               date not null,
  book_id            text,
  new_words_count    integer not null default 0,
  review_words_count integer not null default 0,
  total_words_studied integer not null default 0,
  updated_at         timestamptz not null default now(),
  primary key (user_id, date)                 -- 对应 onConflict: 'user_id,date'
);

-- ---------- 旧版云同步镜像（/api/sync 使用） ----------
create table if not exists mo_sync_items (
  entity            text not null,            -- settings | progress | dailyLog
  entity_id         text not null,
  operation         text not null default 'upsert',
  payload           jsonb,
  device_id         text,
  client_updated_at timestamptz,
  updated_at        timestamptz not null default now(),
  primary key (entity, entity_id)             -- 对应 onConflict: 'entity,entity_id'
);

-- ============================================================
-- 行级安全：所有访问都经过带 service_role 的服务端，前端不直连。
-- 因此开启 RLS 且不建任何 policy —— 除 service_role 外一律拒绝。
-- ============================================================
alter table momo_user_settings    enable row level security;
alter table momo_word_progress    enable row level security;
alter table momo_learning_sessions enable row level security;
alter table momo_daily_activities enable row level security;
alter table mo_sync_items         enable row level security;
