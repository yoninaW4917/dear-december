import { describe, expect, it } from 'vitest';
import { ORNAMENTS, SLOT_COUNT } from '../supabase/functions/_shared/catalog';
import { summarizeUserAgent } from '../supabase/functions/_shared/clientSummary';
import { sanitizeText, validateSubmission } from '../supabase/functions/_shared/validation';
import { currentSeasonYear, defaultUnlockFor } from '../src/config/season';
import { nearestFreeSlot, slotPreferences } from '../src/flow/slots';
import { csvCell, toCsv } from '../src/lib/csv';
import {
  countdownTo,
  parseLocalInputValue,
  toLocalInputValue,
  unlockPhrase,
  wallClockIn,
  zonedTimeToUtc,
} from '../src/lib/time';
import { getSlots } from '../src/tree/shape';

describe('unlock time', () => {
  it('defaults to midnight on Christmas Day in Toronto (EST, UTC-5)', () => {
    expect(defaultUnlockFor(2026).toISOString()).toBe('2026-12-25T05:00:00.000Z');
    expect(defaultUnlockFor(2030).toISOString()).toBe('2030-12-25T05:00:00.000Z');
  });

  it('converts wall-clock times on both sides of a DST change', () => {
    // Summer in Toronto is EDT (UTC-4).
    expect(zonedTimeToUtc({ year: 2026, month: 7, day: 1, hour: 0, minute: 0 }, 'America/Toronto').toISOString()).toBe(
      '2026-07-01T04:00:00.000Z',
    );
    // Sydney is on daylight time (UTC+11) at Christmas.
    expect(zonedTimeToUtc({ year: 2026, month: 12, day: 25, hour: 0, minute: 0 }, 'Australia/Sydney').toISOString()).toBe(
      '2026-12-24T13:00:00.000Z',
    );
    // The day after Toronto springs forward (8 March 2026).
    expect(zonedTimeToUtc({ year: 2026, month: 3, day: 9, hour: 9, minute: 30 }, 'America/Toronto').toISOString()).toBe(
      '2026-03-09T13:30:00.000Z',
    );
  });

  it('round-trips the dashboard datetime-local value in the season zone', () => {
    const at = defaultUnlockFor(2026);
    expect(toLocalInputValue(at, 'America/Toronto')).toBe('2026-12-25T00:00');
    const wall = parseLocalInputValue('2026-12-25T00:00');
    expect(wall).toEqual({ year: 2026, month: 12, day: 25, hour: 0, minute: 0 });
    expect(zonedTimeToUtc(wall!, 'America/Toronto').getTime()).toBe(at.getTime());
    expect(parseLocalInputValue('25/12/2026')).toBeNull();
  });

  it('reads wall-clock fields in a zone', () => {
    expect(wallClockIn(new Date('2026-12-25T05:00:00Z'), 'America/Toronto')).toMatchObject({ year: 2026, month: 12, day: 25, hour: 0 });
  });

  it('describes the unlock moment in words', () => {
    expect(unlockPhrase(defaultUnlockFor(2026), 'America/Toronto')).toBe('midnight on Friday, December 25');
    expect(unlockPhrase(new Date('2026-12-25T23:00:00Z'), 'America/Toronto')).toBe('Friday, December 25 at 6:00 PM');
  });

  it('counts down and stops at zero', () => {
    const target = new Date('2026-12-25T05:00:00Z');
    expect(countdownTo(target, new Date('2026-12-24T03:58:57Z'))).toMatchObject({ done: false, days: 1, hours: 1, minutes: 1, seconds: 3 });
    expect(countdownTo(target, new Date('2026-12-26T00:00:00Z'))).toMatchObject({ done: true, totalMs: 0 });
  });

  it('rolls the season over after Boxing Day', () => {
    expect(currentSeasonYear(new Date(2026, 11, 12))).toBe(2026);
    expect(currentSeasonYear(new Date(2026, 11, 27))).toBe(2027);
  });
});

describe('submission validation (shared with the edge function)', () => {
  const kind = 'glass-bauble';
  const valid = {
    kind,
    color: ORNAMENTS[kind].colors[0],
    finish: ORNAMENTS[kind].finishes[0],
    slots: [12, 13],
    message: 'Merry Christmas!',
    name: 'Maya',
    signature: 'signed',
  };

  it('accepts a well-formed ornament', () => {
    const r = validateSubmission(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ displayName: 'Maya', senderName: 'Maya', slots: [12, 13] });
  });

  it('keeps secret names private and drops anonymous ones', () => {
    const secret = validateSubmission({ ...valid, signature: 'secret' });
    expect(secret.ok && secret.value.displayName).toBe(null);
    expect(secret.ok && secret.value.senderName).toBe('Maya');
    const anon = validateSubmission({ ...valid, signature: 'anonymous', name: 'Ignored' });
    expect(anon.ok && anon.value.senderName).toBe(null);
  });

  it('strips control and bidi-override characters', () => {
    expect(sanitizeText('he‮llo\u0000 there​', false)).toBe('hello there');
    expect(sanitizeText('a\r\n\r\n\r\n\r\nb   c', true)).toBe('a\n\nb c');
  });

  it.each([
    [{ kind: 'nope' }, 'kind'],
    [{ color: 'neon' }, 'color'],
    [{ slots: [] }, 'slots'],
    [{ slots: [SLOT_COUNT] }, 'slots'],
    [{ slots: [1.5] }, 'slots'],
    [{ message: '   ' }, 'message'],
    [{ message: 'x'.repeat(1001) }, 'message'],
    [{ message: 'a https://a.co b https://b.co c https://c.co' }, 'message'],
    [{ message: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }, 'message'],
    [{ signature: 'royal' }, 'signature'],
    [{ name: '  ' }, 'name'],
    [{ name: 'n'.repeat(41) }, 'name'],
  ])('rejects %o', (patch, field) => {
    const r = validateSubmission({ ...valid, ...patch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe(field);
  });

  it('rejects non-objects', () => {
    expect(validateSubmission(null).ok).toBe(false);
    expect(validateSubmission([valid]).ok).toBe(false);
  });
});

describe('CSV export', () => {
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@sum')).toBe("'@sum");
  });

  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(42)).toBe('42');
  });

  it('writes a UTF-8 BOM and CRLF rows', () => {
    const csv = toCsv([{ a: 'x', b: 'y' }], [
      { key: 'a', label: 'A' },
      { key: 'b', label: 'B' },
    ]);
    expect(csv).toBe('﻿A,B\r\nx,y\r\n');
  });
});

describe('user-agent summary', () => {
  it('reduces a User-Agent to browser and OS only', () => {
    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0',
      ),
    ).toBe('Instagram · iOS');
    expect(summarizeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe(
      'Edge · Windows',
    );
    expect(summarizeUserAgent(null)).toBe(null);
  });
});

describe('slot picking', () => {
  const slots = getSlots();

  it('never suggests a taken spot', () => {
    const target = slots[40];
    const taken = new Set([40]);
    const viewer = { x: target.x * 5, y: target.y, z: target.z * 5 };
    const pick = nearestFreeSlot(target, taken, viewer);
    expect(pick).not.toBeNull();
    expect(pick).not.toBe(40);
  });

  it('sends the chosen spot first, then the nearest free fallbacks', () => {
    const taken = new Set([41, 42]);
    const prefs = slotPreferences(40, taken);
    expect(prefs[0]).toBe(40);
    expect(prefs).toHaveLength(8);
    expect(prefs.some((id) => taken.has(id))).toBe(false);
  });
});
