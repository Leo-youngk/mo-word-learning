import * as db from '../lib/db';
import type { BookId, ThemeMode, MotionLevel, SettingsRecord } from '../types';

const SOUND_ENABLED_STORAGE_KEY = 'mo:sound-enabled';

export interface AppSettings {
  currentBookId: BookId;
  dailyMinNewWords: number;
  currentWordIndexByBook: Record<string, number>;
  streakCount: number;
  lastStudyDate: string;
  themeMode: ThemeMode;
  motionLevel: MotionLevel;
  soundEnabled: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  currentBookId: 'cet6',
  dailyMinNewWords: 25,
  currentWordIndexByBook: {},
  streakCount: 0,
  lastStudyDate: '',
  themeMode: 'zen',
  motionLevel: 'standard',
  soundEnabled: true,
};

function readStoredSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = window.localStorage.getItem(SOUND_ENABLED_STORAGE_KEY);
  if (stored === null) return true;
  return stored === 'true';
}

function persistSoundEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SOUND_ENABLED_STORAGE_KEY, String(enabled));
}

function toAppSettings(record: SettingsRecord | null): AppSettings {
  const base = { ...DEFAULT_SETTINGS, ...(record ?? {}) } as unknown as AppSettings;
  return { ...base, soundEnabled: readStoredSoundEnabled() };
}

function toRecord(settings: AppSettings): SettingsRecord {
  const { soundEnabled: _ignored, ...rest } = settings;
  return { ...DEFAULT_SETTINGS, ...rest } as unknown as SettingsRecord;
}

export async function getSettings(): Promise<AppSettings> {
  const record = await db.getSettings();
  if (!record) {
    const fresh = toRecord({ ...DEFAULT_SETTINGS, soundEnabled: readStoredSoundEnabled() });
    await db.saveSettings(fresh);
    return toAppSettings(fresh);
  }
  return toAppSettings(record);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  persistSoundEnabled(settings.soundEnabled);
  await db.saveSettings(toRecord(settings));
}

export async function updateSettingsPartial(partial: Partial<AppSettings>): Promise<AppSettings> {
  if (typeof partial.soundEnabled === 'boolean') persistSoundEnabled(partial.soundEnabled);
  const current = await getSettings();
  const next: AppSettings = { ...current, ...partial };
  await saveSettings(next);
  return next;
}

export { DEFAULT_SETTINGS };
