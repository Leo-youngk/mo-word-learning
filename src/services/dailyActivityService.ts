import type { StoredBookId } from '../types';

export interface DailyActivity {
  date: string;
  bookId: StoredBookId;
  newWordsCount: number;
  reviewWordsCount: number;
  totalWordsStudied: number;
}

const STORAGE_KEY = 'mo:activities';

function readAll(): Record<string, DailyActivity> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeAll(map: Record<string, DailyActivity>) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export async function getDailyActivity(date: string): Promise<DailyActivity | null> {
  return readAll()[date] ?? null;
}

export async function getRecentActivities(days: number = 7): Promise<DailyActivity[]> {
  return Object.values(readAll())
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, Math.max(1, Math.min(days, 60)));
}

export async function upsertDailyActivity(activity: DailyActivity): Promise<void> {
  const map = readAll();
  map[activity.date] = activity;
  writeAll(map);
}

export async function incrementDailyCounts(date: string, bookId: StoredBookId, isNew: boolean): Promise<void> {
  const map = readAll();
  const current = map[date] ?? {
    date, bookId, newWordsCount: 0, reviewWordsCount: 0, totalWordsStudied: 0,
  };
  map[date] = {
    ...current,
    bookId: current.bookId || bookId,
    newWordsCount: current.newWordsCount + (isNew ? 1 : 0),
    reviewWordsCount: current.reviewWordsCount + (isNew ? 0 : 1),
    totalWordsStudied: current.totalWordsStudied + 1,
  };
  writeAll(map);
}
