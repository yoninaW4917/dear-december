import { useMemo, useState } from 'react';
import { defaultUnlockFor } from '../config/season';
import { href } from '../lib/router';
import { formatDateTime, formatShortDate, toLocalInputValue } from '../lib/time';
import { ownerService } from '../services';
import type { Appearance, OwnerOverview, OwnerSeason } from '../types';
import type { OpenLetters } from './Dashboard';
import { exportSeason, fail, timeZones, toast, type ConfirmState } from './helpers';

export function AppearanceSection({ overview, reload }: { overview: OwnerOverview; reload(): Promise<void> }) {
  const [name, setName] = useState(overview.settings.owner_name);
  const [look, setLook] = useState<Appearance>(overview.settings.appearance);
  const [busy, setBusy] = useState(false);
  const dirty = name !== overview.settings.owner_name || JSON.stringify(look) !== JSON.stringify(overview.settings.appearance);
  const set = <K extends keyof Appearance>(key: K, value: Appearance[K]) => setLook((l) => ({ ...l, [key]: value }));

  return (
    <>
      <header>
        <h1>Appearance</h1>
        <p className="owner__lede">How the tree greets visitors. Changes reach every open screen in real time.</p>
      </header>
      <form
        className="section"
        style={{ borderTop: 0, paddingTop: 0 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) {
            toast('Add a name', 'The tree needs to know whose it is.', 'error');
            return;
          }
          setBusy(true);
          try {
            await ownerService.updateSettings({ ownerName: name.trim(), appearance: look });
            await reload();
            toast('Saved', 'The tree has been redecorated.', 'magic');
          } catch (err) {
            fail(err);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label className="field">
            <span>Your name on the tree</span>
            <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Fairy lights</span>
            <select className="select" value={look.lights} onChange={(e) => set('lights', e.target.value as Appearance['lights'])}>
              <option value="warm">Warm candlelight</option>
              <option value="champagne">Champagne</option>
              <option value="vintage">Vintage colours</option>
            </select>
          </label>
          <label className="field">
            <span>Topper</span>
            <select className="select" value={look.topper} onChange={(e) => set('topper', e.target.value as Appearance['topper'])}>
              <option value="star">Gilded star</option>
              <option value="north-star">North star</option>
              <option value="finial">Glass finial</option>
            </select>
          </label>
          <label className="field">
            <span>Snowfall</span>
            <select className="select" value={look.snow} onChange={(e) => set('snow', e.target.value as Appearance['snow'])}>
              <option value="still">Still night</option>
              <option value="gentle">Gentle</option>
              <option value="flurry">Flurry</option>
            </select>
          </label>
          <label className="field">
            <span>First impression</span>
            <select className="select" value={look.scene} onChange={(e) => set('scene', e.target.value as Appearance['scene'])}>
              <option value="night">Night</option>
              <option value="day">Winter afternoon</option>
            </select>
          </label>
        </div>
        <label className="switch">
          <input type="checkbox" checked={look.garland} onChange={(e) => set('garland', e.target.checked)} />
          <span className="switch__track" aria-hidden />
          <span>Gold bead garland</span>
        </label>
        <div className="row">
          <button type="submit" className="btn btn--primary" disabled={!dirty || busy}>
            {busy ? 'Saving…' : 'Save appearance'}
          </button>
          <a className="btn btn--ghost" href={href('/')}>
            See the tree
          </a>
        </div>
      </form>
    </>
  );
}

function ZoneSelect({ value, onChange, zones }: { value: string; onChange(v: string): void; zones: string[] }) {
  const list = zones.includes(value) ? zones : [value, ...zones];
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((z) => (
        <option key={z} value={z}>
          {z.replace(/_/g, ' ')}
        </option>
      ))}
    </select>
  );
}

export function SeasonSection({
  overview,
  seasons,
  reload,
  setConfirm,
  openLetters,
}: {
  overview: OwnerOverview;
  seasons: OwnerSeason[];
  reload(): Promise<void>;
  setConfirm(c: ConfirmState): void;
  openLetters: OpenLetters;
}) {
  const zones = useMemo(() => timeZones(), []);
  const { season } = overview;
  const [title, setTitle] = useState(season.title);
  const [tz, setTz] = useState(season.timezone);
  const [local, setLocal] = useState(toLocalInputValue(new Date(season.unlock_at), season.timezone));
  const [busy, setBusy] = useState(false);

  const nextYear = Math.max(season.year + 1, ...seasons.map((s) => s.year + 1));
  const [newYear, setNewYear] = useState(nextYear);
  const [newTz, setNewTz] = useState(season.timezone);
  const [newLocal, setNewLocal] = useState(toLocalInputValue(defaultUnlockFor(nextYear), season.timezone));

  return (
    <>
      <header>
        <h1>Season &amp; archive</h1>
        <p className="owner__lede">When the letters open, and what happens after Christmas.</p>
      </header>

      <form
        className="section"
        style={{ borderTop: 0, paddingTop: 0 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await ownerService.setUnlock(local, tz, season.id, title.trim() || undefined);
            await reload();
            toast('Unlock time saved', `Letters open ${local.replace('T', ' at ')} (${tz.replace(/_/g, ' ')}).`);
          } catch (err) {
            fail(err);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>This season</h2>
        <div className="form-grid">
          <label className="field">
            <span>Title</span>
            <input className="input" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Letters unlock at</span>
            <input className="input" type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} required />
          </label>
          <label className="field">
            <span>Time zone</span>
            <ZoneSelect value={tz} onChange={setTz} zones={zones} />
          </label>
        </div>
        <p style={{ margin: 0, color: 'var(--text-faint)', fontSize: 13 }}>
          Currently {formatDateTime(new Date(season.unlock_at), season.timezone)}. New ornaments stop automatically once letters unlock. You can move the opening later, but never earlier than
          midnight on December 25 in Toronto: the database refuses.
        </p>
        <div>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save unlock time'}
          </button>
        </div>
      </form>

      <section className="section" aria-labelledby="next-h">
        <h2 id="next-h">Start a new season</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', maxWidth: '62ch' }}>
          Archives {season.title}: its ornaments leave the public tree and the tree starts bare again. Every letter stays in your archive below.
        </p>
        <div className="form-grid">
          <label className="field">
            <span>Year</span>
            <input
              className="input"
              type="number"
              min={2024}
              max={2100}
              value={newYear}
              onChange={(e) => {
                const y = Number(e.target.value);
                setNewYear(y);
                if (y >= 2024 && y <= 2100) setNewLocal(toLocalInputValue(defaultUnlockFor(y), newTz));
              }}
            />
          </label>
          <label className="field">
            <span>Letters unlock at</span>
            <input className="input" type="datetime-local" value={newLocal} onChange={(e) => setNewLocal(e.target.value)} />
          </label>
          <label className="field">
            <span>Time zone</span>
            <ZoneSelect value={newTz} onChange={setNewTz} zones={zones} />
          </label>
        </div>
        <div>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!Number.isInteger(newYear) || newYear < 2024 || newYear > 2100 || !newLocal}
            onClick={() =>
              setConfirm({
                title: `Start Christmas ${newYear}?`,
                body: (
                  <>
                    {season.title} will be archived and its {overview.total} ornaments taken off the public tree. The letters stay safe in your archive, and visitors
                    see a fresh tree straight away.
                  </>
                ),
                action: `Start ${newYear}`,
                run: async () => {
                  await ownerService.startSeason(newYear, newLocal, newTz, `Christmas ${newYear}`);
                  await reload();
                  toast(`Christmas ${newYear} has begun`, 'A bare tree, waiting for its first ornament.', 'magic');
                },
              })
            }
          >
            Archive and start {newYear}
          </button>
        </div>
      </section>

      <section className="section" aria-labelledby="archive-h">
        <h2 id="archive-h">All seasons</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Season</th>
                <th scope="col">Ornaments</th>
                <th scope="col">Letters</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {seasons.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="serif" style={{ fontSize: 18 }}>
                      {s.title}
                    </div>
                    <span className={`tag ${s.is_current ? 'tag--gold' : ''}`}>
                      {s.is_current ? 'Current' : s.archived_at ? `Archived ${formatShortDate(new Date(s.archived_at))}` : 'Past'}
                    </span>
                  </td>
                  <td>{s.ornament_count}</td>
                  <td className="muted">{s.unlocked ? 'Open' : `Sealed until ${formatShortDate(new Date(s.unlock_at), s.timezone)}`}</td>
                  <td>
                    <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      {s.unlocked && s.ornament_count > 0 && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            try {
                              const letters = [...(await ownerService.readLetters(s.id))].sort((a, b) => a.created_at.localeCompare(b.created_at));
                              if (letters.length) openLetters(letters, 0, s.timezone);
                              else toast('No letters', `${s.title} has no letters left.`);
                            } catch (err) {
                              fail(err);
                            }
                          }}
                        >
                          Read letters
                        </button>
                      )}
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => exportSeason(s.id, 'json').catch(fail)}>
                        JSON
                      </button>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => exportSeason(s.id, 'csv').catch(fail)}>
                        CSV
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function ExportSection({ seasons }: { seasons: OwnerSeason[] }) {
  const [seasonId, setSeasonId] = useState(seasons.find((s) => s.is_current)?.id ?? seasons[0]?.id);
  const [busy, setBusy] = useState(false);
  const chosen = seasons.find((s) => s.id === seasonId);
  const run = async (format: 'json' | 'csv') => {
    if (!seasonId) return;
    setBusy(true);
    try {
      await exportSeason(seasonId, format);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <header>
        <h1>Export</h1>
        <p className="owner__lede">Keep a copy of everything — a keepsake, or a backup.</p>
      </header>
      <div className="form-grid" style={{ maxWidth: 520 }}>
        <label className="field">
          <span>Season</span>
          <select className="select" value={seasonId} onChange={(e) => setSeasonId(e.target.value)}>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {chosen && !chosen.unlocked && (
        <div className="notice">
          Letters for {chosen.title} are still sealed, so the export has ornaments and metadata only. Export again after the unlock to include the letters.
        </div>
      )}
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={busy || !seasonId} onClick={() => run('json')}>
          Download JSON
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy || !seasonId} onClick={() => run('csv')}>
          Download CSV
        </button>
      </div>
    </>
  );
}
