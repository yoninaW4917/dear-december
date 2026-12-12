import { useCallback, useEffect, useMemo, useState } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { Countdown } from '../components/Countdown';
import { EnvelopeIcon, LinkIcon, WaxSeal } from '../components/icons';
import { env, isDemoMode } from '../config/env';
import { copyText } from '../lib/share';
import { formatDateTime, formatShortDate, relativeTime } from '../lib/time';
import { COLORS, FINISHES } from '../ornaments/palette';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { ownerService, toFriendlyError } from '../services';
import type { Letter, OwnerOrnamentList, OwnerOverview } from '../types';
import type { OpenLetters } from './Dashboard';
import { fail, greeting, signatureLabel, toast, type ConfirmState } from './helpers';
import { Stat } from './shared';

export function OverviewSection({ overview, list, reload }: { overview: OwnerOverview; list: OwnerOrnamentList; reload(): Promise<void> }) {
  const { settings, season } = overview;
  const [busy, setBusy] = useState(false);
  const recent = list.ornaments.slice(0, 6);
  const secret = Math.max(0, overview.total - overview.signed - overview.anonymous);

  return (
    <>
      <header>
        <p className="eyebrow">{season.title}</p>
        <h1>
          {greeting()}, {settings.owner_name}.
        </h1>
        <p className="owner__lede">
          {overview.unlocked
            ? 'Merry Christmas — your letters are open.'
            : `Your letters stay sealed until ${formatDateTime(new Date(season.unlock_at), season.timezone)}.`}
        </p>
      </header>

      <div className="stats">
        <Stat value={overview.total} label="Ornaments" />
        <Stat value={overview.last_24h} label="Last 24 hours" />
        <Stat value={overview.signed} label="Signed" />
        <Stat value={secret} label="Secret" />
        <Stat value={overview.anonymous} label="Anonymous" />
      </div>

      {!overview.unlocked && <Countdown unlockAt={season.unlock_at} timeZone={season.timezone} />}

      <section className="section" aria-labelledby="visitors-h">
        <div>
          <h2 id="visitors-h">Visitors</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Share the link anywhere — an Instagram story works beautifully. No one needs an account.</p>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={settings.submissions_open && !overview.unlocked}
            disabled={busy || overview.unlocked}
            onChange={async (e) => {
              const open = e.target.checked;
              setBusy(true);
              try {
                await ownerService.updateSettings({ submissionsOpen: open });
                await reload();
                toast(open ? 'The tree is open' : 'The tree is resting', open ? 'Visitors can hang ornaments again.' : 'New ornaments are paused.');
              } catch (err) {
                fail(err);
              } finally {
                setBusy(false);
              }
            }}
          />
          <span className="switch__track" aria-hidden />
          <span>
            {overview.unlocked
              ? 'Closed for Christmas — new ornaments stop once letters unlock'
              : settings.submissions_open
                ? 'Accepting new ornaments'
                : 'New ornaments paused'}
          </span>
        </label>
        <div className="row">
          <input
            className="input"
            readOnly
            value={env.siteUrl}
            aria-label="Your tree’s link"
            style={{ flex: '1 1 260px', width: 'auto' }}
            onFocus={(e) => e.target.select()}
          />
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={async () => {
              const r = await copyText(env.siteUrl);
              if (r === 'copied') toast('Link copied');
              else toast('Couldn’t copy', env.siteUrl, 'error');
            }}
          >
            <LinkIcon width={15} height={15} /> Copy link
          </button>
        </div>
      </section>

      <section className="section" aria-labelledby="recent-h">
        <h2 id="recent-h">Latest arrivals</h2>
        {recent.length === 0 ? (
          <p className="owner__lede" style={{ marginTop: 0 }}>
            No ornaments yet. The first one is always the most exciting.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
            {recent.map((o) => (
              <li key={o.id} className="row" style={{ gap: 14, flexWrap: 'nowrap' }}>
                <OrnamentSvg kind={o.kind} color={o.color} finish={o.finish} size={30} />
                <span style={{ minWidth: 0 }}>
                  <span className="serif" style={{ fontSize: 18 }}>
                    {ORNAMENTS[o.kind].name}
                  </span>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>{o.signature === 'anonymous' ? 'left anonymously' : `from ${signatureLabel(o, list.unlocked).name.replace(/^A /, 'a ')}`}</span>
                </span>
                <span style={{ marginLeft: 'auto', color: 'var(--text-faint)', fontSize: 13, whiteSpace: 'nowrap' }}>{relativeTime(new Date(o.created_at))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function OrnamentsSection({ list, reload, setConfirm }: { list: OwnerOrnamentList; reload(): Promise<void>; setConfirm(c: ConfirmState): void }) {
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list.ornaments;
    return list.ornaments.filter((o) => [ORNAMENTS[o.kind].name, o.display_name, o.sender_name, o.client_summary, o.message].some((v) => v?.toLowerCase().includes(q)));
  }, [list, filter]);

  return (
    <>
      <header>
        <p className="eyebrow">{list.season.title}</p>
        <h1>Ornaments</h1>
        <p className="owner__lede">
          {list.unlocked
            ? 'Everything hung this season, letters included.'
            : 'Who visited and what they hung. The letters stay sealed until the unlock — the database won’t hand them over early.'}
        </p>
      </header>
      {list.ornaments.length === 0 ? (
        <p className="owner__lede">Nothing hung yet this season.</p>
      ) : (
        <>
          <div className="row row--between">
            <input
              className="input"
              type="search"
              placeholder="Search names, ornaments, devices…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ maxWidth: 360 }}
              aria-label="Search ornaments"
            />
            <span style={{ color: 'var(--text-faint)', fontSize: 13 }}>
              {rows.length} of {list.ornaments.length}
            </span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Preview</span>
                  </th>
                  <th scope="col">Ornament</th>
                  <th scope="col">From</th>
                  <th scope="col">Letter</th>
                  <th scope="col">Hung</th>
                  <th scope="col">Device</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const sig = signatureLabel(o, list.unlocked);
                  return (
                    <tr key={o.id}>
                      <td style={{ width: 44 }}>
                        <OrnamentSvg kind={o.kind} color={o.color} finish={o.finish} size={30} />
                      </td>
                      <td>
                        <div>{ORNAMENTS[o.kind].name}</div>
                        <div className="muted">
                          {COLORS[o.color].label} · {FINISHES[o.finish].label}
                        </div>
                      </td>
                      <td>
                        <div className="serif" style={{ fontSize: 17 }}>
                          {sig.name}
                        </div>
                        <span className={`tag ${o.signature === 'signed' ? 'tag--gold' : ''}`}>{sig.tag}</span>
                      </td>
                      <td className={o.message ? 'message' : 'muted'}>{o.message ?? `Sealed · ${o.message_length} characters`}</td>
                      <td className="muted" title={new Date(o.created_at).toLocaleString()} style={{ whiteSpace: 'nowrap' }}>
                        {relativeTime(new Date(o.created_at))}
                      </td>
                      <td className="muted">{o.client_summary ?? '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          aria-label={`Remove the ${ORNAMENTS[o.kind].name.toLowerCase()} from ${sig.name}`}
                          onClick={() =>
                            setConfirm({
                              title: 'Remove this ornament?',
                              body: (
                                <>
                                  The {ORNAMENTS[o.kind].name.toLowerCase()} from {sig.name} comes off the tree for everyone, and its letter is deleted with it. This
                                  can’t be undone.
                                </>
                              ),
                              action: 'Remove ornament',
                              danger: true,
                              run: async () => {
                                await ownerService.removeOrnament(o.id);
                                await reload();
                                toast('Ornament removed');
                              },
                            })
                          }
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export function LettersSection({ overview, openLetters }: { overview: OwnerOverview; openLetters: OpenLetters }) {
  const { season } = overview;
  const [letters, setLetters] = useState<Letter[] | null>(null);
  const [loading, setLoading] = useState(overview.unlocked);
  const [error, setError] = useState<string | null>(null);

  const fetchLetters = useCallback(
    () =>
      ownerService.readLetters(season.id).then(
        (list) => {
          const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
          setLetters(sorted);
          setError(null);
          setLoading(false);
          return sorted;
        },
        (e: unknown) => {
          setError(toFriendlyError(e).message);
          setLoading(false);
          return null;
        },
      ),
    [season.id],
  );
  const load = () => {
    setLoading(true);
    return fetchLetters();
  };

  useEffect(() => {
    if (overview.unlocked) void fetchLetters();
  }, [overview.unlocked, fetchLetters]);

  if (!overview.unlocked) {
    return (
      <>
        <header>
          <p className="eyebrow">{season.title}</p>
          <h1>Letters</h1>
          <p className="owner__lede">Sealed until {formatDateTime(new Date(season.unlock_at), season.timezone)}.</p>
        </header>
        <div className="row" style={{ gap: 28, alignItems: 'center' }}>
          <div style={{ width: 84 }}>
            <WaxSeal />
          </div>
          <div style={{ display: 'grid', gap: 12, flex: '1 1 300px' }}>
            <Countdown unlockAt={season.unlock_at} timeZone={season.timezone} />
            <p style={{ margin: 0, color: 'var(--text-muted)', maxWidth: '56ch' }}>
              {overview.total} {overview.total === 1 ? 'letter is' : 'letters are'} waiting. Not even this dashboard can open them early: the database refuses to return
              letter text before the unlock moment.
            </p>
          </div>
        </div>
        {isDemoMode && (
          <div className="notice row" style={{ justifyContent: 'space-between' }}>
            <span>
              <strong>Demo only:</strong> preview the Christmas Day reveal with the sample letters.
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={loading}
              onClick={async () => {
                const l = letters ?? (await load());
                if (l?.length) openLetters(l, 0, season.timezone);
              }}
            >
              Preview the reveal
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <header>
        <p className="eyebrow">{season.title}</p>
        <h1>Your letters</h1>
        <p className="owner__lede">Merry Christmas. Take your time — one seal at a time.</p>
      </header>
      {error && (
        <p className="placebar__error" role="alert">
          {error}
        </p>
      )}
      {loading && !letters && <p className="owner__lede">Fetching your letters…</p>}
      {letters && letters.length === 0 && <p className="owner__lede">No letters this season.</p>}
      {letters && letters.length > 0 && (
        <>
          <div>
            <button type="button" className="btn btn--primary" onClick={() => openLetters(letters, 0, season.timezone)}>
              <EnvelopeIcon width={16} height={16} /> Open them in order
            </button>
          </div>
          <div className="envelopes">
            {letters.map((l, i) => (
              <button key={l.ornament_id} type="button" className="envelope-card" onClick={() => openLetters(letters, i, season.timezone)}>
                <OrnamentSvg kind={l.kind} color={l.color} finish={l.finish} size={46} />
                <span className="envelope-card__name">{l.signature === 'anonymous' || !l.sender_name ? 'A friend' : l.sender_name}</span>
                <span className="envelope-card__meta">{formatShortDate(new Date(l.created_at), season.timezone)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
