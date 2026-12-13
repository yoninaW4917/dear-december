import { zonedTimeToUtc } from '../lib/time';

/**
 * Default Christmas unlock moment. The live value is stored per season in the
 * database and can be changed from the owner dashboard; this is used for the
 * demo and to pre-fill "start next season".
 */
export const DEFAULT_UNLOCK = {
  month: 12,
  day: 25,
  hour: 0,
  minute: 0,
  timeZone: 'America/Toronto',
} as const;

export function defaultUnlockFor(year: number): Date {
  const { month, day, hour, minute, timeZone } = DEFAULT_UNLOCK;
  return zonedTimeToUtc({ year, month, day, hour, minute }, timeZone);
}

/** The season year a visitor arriving "now" belongs to. */
export function currentSeasonYear(now = new Date()): number {
  return now.getMonth() === 11 && now.getDate() > 26 ? now.getFullYear() + 1 : now.getFullYear();
}
