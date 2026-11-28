// 本机数据备份：导出/导入一份完整快照（进度、设置、每日统计、未完成的会话）
import * as db from './db';
import type { ExportPayload } from '../types';

const ACTIVITY_KEY = 'mo:activities';

export interface BackupFile extends ExportPayload {
  version: 2;
  activities: Record<string, unknown>;
  session: unknown | null;
}

export async function exportBackup(): Promise<BackupFile> {
  const base = await db.exportData();
  let activities: Record<string, unknown> = {};
  try {
    activities = JSON.parse(window.localStorage.getItem(ACTIVITY_KEY) || '{}') || {};
  } catch {
    activities = {};
  }
  return {
    ...base,
    version: 2,
    activities,
    session: (await db.getSession()) ?? null,
  };
}

function assertArray<T>(value: unknown, name: string): T[] {
  if (!Array.isArray(value)) throw new Error(`备份文件缺少 ${name}`);
  return value as T[];
}

export async function importBackup(raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') throw new Error('备份文件格式不对');

  const file = raw as Partial<BackupFile>;
  const progress = assertArray<ExportPayload['progress'][number]>(file.progress, 'progress');
  const dailyLog = assertArray<ExportPayload['dailyLog'][number]>(file.dailyLog, 'dailyLog');

  await db.importData({
    progress,
    dailyLog,
    settings: (file.settings ?? null) as ExportPayload['settings'],
    exportDate: file.exportDate ?? new Date().toISOString(),
  });

  if (file.activities && typeof file.activities === 'object') {
    window.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(file.activities));
  }

  if (file.session) {
    await db.saveSession(file.session as Parameters<typeof db.saveSession>[0]);
  }
}

export function downloadBackup(file: BackupFile): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
