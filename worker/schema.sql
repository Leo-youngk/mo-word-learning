-- 默 Mo · Cloudflare D1 结构
create table if not exists users (
  id          text primary key,
  email       text not null unique,
  pass_hash   text not null,
  salt        text not null,
  created_at  integer not null
);

create table if not exists settings (
  user_id     text primary key,
  data        text not null,
  updated_at  integer not null
);

create table if not exists progress (
  user_id          text not null,
  id               text not null,          -- wordId
  book_id          text,
  status           text,                   -- fuzzy | mastered
  graduated        integer not null default 0,
  next_review_date text,
  data             text not null,
  updated_at       integer not null,
  primary key (user_id, id)
);

create index if not exists idx_progress_user_book on progress (user_id, book_id);
create index if not exists idx_progress_due on progress (user_id, next_review_date);

create table if not exists sessions (
  id          text primary key,
  user_id     text not null,
  date        text not null,
  status      text not null default 'active',
  batch_index integer not null default 0,
  data        text not null,
  updated_at  integer not null
);

create unique index if not exists idx_sessions_user_date_batch on sessions (user_id, date, batch_index);
create index if not exists idx_sessions_user_date_status on sessions (user_id, date, status);

create table if not exists activities (
  user_id            text not null,
  date               text not null,
  book_id            text,
  new_words_count    integer not null default 0,
  review_words_count integer not null default 0,
  total_words_studied integer not null default 0,
  updated_at         integer not null,
  primary key (user_id, date)
);
