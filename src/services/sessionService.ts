import * as db from '../lib/db';
import type { StudyPhase, BookId } from '../types';

export interface SessionData {
  id?: string;
  date: string;
  bookId: BookId;
  sessionType: 'daily' | 'extra';
  batchIndex: number;
  status: 'active' | 'completed';
  phase: StudyPhase;
  currentIndex: number;
  reviewWordIds: string[];
  newWordIds: string[];
  completedWordIds: string[];
  wordResults: Record<string, 'again' | 'fuzzy' | 'easy' | 'next' | 'stubborn'>;
  plannedNextWordIndex: number;
}

const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

// db 里只有一条 'current' 记录，读写时按 SessionData 造型
async function readRaw(): Promise<SessionData | null> {
  const raw = await db.getSession();
  return (raw as unknown as SessionData) ?? null;
}

async function writeRaw(session: SessionData): Promise<SessionData> {
  const next: SessionData = { ...session, id: session.id || newId() };
  await db.saveSession(next as unknown as Parameters<typeof db.saveSession>[0]);
  return next;
}

export async function getActiveSession(date: string): Promise<SessionData | null> {
  const session = await readRaw();
  if (!session || session.date !== date) return null;
  if ((session.status ?? 'active') !== 'active') return null;
  return session;
}

export async function getAllActiveSessions(date: string): Promise<SessionData[]> {
  const session = await getActiveSession(date);
  return session ? [session] : [];
}

export async function saveSession(session: SessionData): Promise<SessionData> {
  return writeRaw(session);
}

export async function completeSession(sessionId: string): Promise<void> {
  const session = await readRaw();
  if (!session) return;
  if (sessionId && session.id && session.id !== sessionId) return;
  await writeRaw({ ...session, status: 'completed' });
}

export async function createExtraSession(
  date: string,
  bookId: BookId,
  reviewWordIds: string[],
  newWordIds: string[],
  plannedNextWordIndex: number,
): Promise<SessionData> {
  const current = await readRaw();
  const batchIndex = (current && current.date === date ? current.batchIndex ?? 0 : 0) + 1;

  return writeRaw({
    id: newId(),
    date,
    bookId,
    sessionType: 'extra',
    batchIndex,
    status: 'active',
    phase: 'review',
    currentIndex: 0,
    reviewWordIds,
    newWordIds,
    completedWordIds: [],
    wordResults: {},
    plannedNextWordIndex,
  });
}
