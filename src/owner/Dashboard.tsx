import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, StarIcon } from '../components/icons';
import { LetterReveal } from '../components/LetterReveal';
import { Loader, StateCard } from '../components/StateCard';
import { isDemoMode } from '../config/env';
import { href, navigate } from '../lib/router';
import { ownerService, toFriendlyError, treeService } from '../services';
import type { OwnerSession } from '../services/types';
import type { Letter, OwnerOrnamentList, OwnerOverview, OwnerSeason } from '../types';
import { LettersSection, OrnamentsSection, OverviewSection } from './sections';
import { AppearanceSection, ExportSection, SeasonSection } from './settings';
import type { ConfirmState } from './helpers';
import { ConfirmDialog } from './shared';

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'ornaments', label: 'Ornaments' },
  { id: 'letters', label: 'Letters' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'season', label: 'Season & archive' },
  { id: 'export', label: 'Export' },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];

export type OpenLetters = (letters: Letter[], index: number, timeZone: string) => void;

export function Dashboard({ session, section }: { session: OwnerSession; section?: string }) {
  const active: SectionId = SECTIONS.some((s) => s.id === section) ? (section as SectionId) : 'overview';
  const [overview, setOverview] = useState<OwnerOverview | null>(null);
  const [list, setList] = useState<OwnerOrnamentList | null>(null);
  const [seasons, setSeasons] = useState<OwnerSeason[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [reveal, setReveal] = useState<{ letters: Letter[]; index: number; timeZone: string } | null>(null);

  const reload = useCallback(
    () =>
      Promise.all([ownerService.overview(), ownerService.listOrnaments(), ownerService.listSeasons()]).then(
        ([o, l, s]) => {
          setOverview(o);
          setList(l);
          setSeasons(s);
          setError(null);
        },
        (e: unknown) => setError(toFriendlyError(e).message),
      ),
    [],
  );

  // Live: a new ornament or a settings change refreshes the numbers.
  useEffect(() => {
    void reload();
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void reload(), 400);
    };
    const off = treeService.subscribe({ onInsert: soon, onDelete: soon, onSettings: soon, onSeason: soon });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [reload]);

  useEffect(() => {
    document.title = 'Dashboard · Dear December';
  }, []);

  if (error && !overview) {
    return (
      <main className="owner" style={{ position: 'relative', minHeight: '100%' }}>
        <StateCard
          title="The dashboard couldn’t load"
          action={
            <button type="button" className="btn btn--primary" onClick={() => void reload()}>
              Try again
            </button>
          }
        >
          {error}
        </StateCard>
      </main>
    );
  }
  if (!overview || !list || !seasons) {
    return (
      <main className="owner" style={{ position: 'relative', minHeight: '100%' }}>
        <Loader label="Opening the dashboard…" />
      </main>
    );
  }

  const openLetters: OpenLetters = (letters, index, timeZone) => setReveal({ letters, index, timeZone });

  return (
    <main className="owner">
      <header className="owner__top">
        <a className="brand" href={href('/')}>
          <span className="brand__mark eyebrow">
            <StarIcon /> Dear December
          </span>
          <span className="brand__owner" style={{ fontSize: 22 }}>
            Dashboard
          </span>
        </a>
        <div className="row">
          {isDemoMode && <span className="tag tag--gold">Demo · not saved</span>}
          <a className="btn btn--ghost btn--small" href={href('/')}>
            <ArrowLeft width={15} height={15} /> Tree
          </a>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => ownerService.signOut()} title={session.email ?? undefined}>
            Sign out
          </button>
        </div>
      </header>

      <div className="owner__layout">
        <nav className="owner__nav" aria-label="Dashboard sections">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" aria-current={active === s.id ? 'page' : undefined} onClick={() => navigate(`/owner/${s.id}`)}>
              {s.label}
              {s.id === 'ornaments' && <span className="muted">{overview.total}</span>}
            </button>
          ))}
        </nav>
        <div className="owner__main">
          {active === 'overview' && <OverviewSection overview={overview} list={list} reload={reload} />}
          {active === 'ornaments' && <OrnamentsSection list={list} reload={reload} setConfirm={setConfirm} />}
          {active === 'letters' && <LettersSection overview={overview} openLetters={openLetters} />}
          {active === 'appearance' && <AppearanceSection overview={overview} reload={reload} />}
          {active === 'season' && <SeasonSection overview={overview} seasons={seasons} reload={reload} setConfirm={setConfirm} openLetters={openLetters} />}
          {active === 'export' && <ExportSection seasons={seasons} />}
        </div>
      </div>

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
      <AnimatePresence>
        {reveal && (
          <LetterReveal
            key="reveal"
            letters={reveal.letters}
            index={reveal.index}
            timeZone={reveal.timeZone}
            ownerName={overview.settings.owner_name}
            onIndex={(index) => setReveal((r) => (r ? { ...r, index } : r))}
            onClose={() => setReveal(null)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
