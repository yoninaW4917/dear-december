import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SLOT_COUNT } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { isDemoMode } from '../config/env';
import { shareTree } from '../lib/share';
import { href } from '../lib/router';
import { zoom } from '../flow/view';
import { useExperience } from '../state/experienceStore';
import { usePreferences } from '../state/preferences';
import { useTreeStore } from '../state/treeStore';
import type { SceneMode } from '../types';
import { Countdown } from './Countdown';
import { MenuIcon, MinusIcon, MoonIcon, MusicIcon, PlusIcon, ShareIcon, SoundIcon, StarIcon, SunIcon } from './icons';

interface Props {
  sceneMode: SceneMode;
  unlocked: boolean;
  isOwner: boolean;
  is3D: boolean;
  onToggleLite(): void;
}

const lettersWaiting = (count: number) => {
  if (count === 0) return 'No letters came this year.';
  return count === 1 ? 'One letter is waiting for you.' : `${count} letters are waiting for you.`;
};

export function Hud({ sceneMode, unlocked, isOwner, is3D, onToggleLite }: Props) {
  const settings = useTreeStore((s) => s.settings);
  const season = useTreeStore((s) => s.season);
  const count = useTreeStore((s) => s.ornaments.length);
  const realtime = useTreeStore((s) => s.realtime);
  const phase = useExperience((s) => s.phase);
  const introDone = useExperience((s) => s.introDone);
  const revealMode = useExperience((s) => s.revealMode);
  const { sound, music, setSound, setMusic } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [menuOpen]);

  if (!settings || !season) return null;
  const owner = settings.owner_name;
  const full = count >= SLOT_COUNT;
  const exploring = phase === 'explore';

  const onShare = async () => {
    audio.play('click');
    const result = await shareTree(owner);
    if (result === 'copied') useExperience.getState().showToast({ title: 'Link copied', body: 'Send it to someone who should hang an ornament.' });
    if (result === 'failed') useExperience.getState().showToast({ title: 'Couldn’t copy the link', body: window.location.href, tone: 'error' });
  };

  let cta: ReactNode;
  if (unlocked) {
    cta = isOwner ? (
      <>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            audio.play('open');
            useExperience.getState().setRevealMode(!revealMode);
          }}
        >
          {revealMode ? 'Back to the tree' : 'Open your letters'}
        </button>
        <span className="hud__cta-note">{revealMode ? 'Tap any ornament to unwrap its letter.' : lettersWaiting(count)}</span>
      </>
    ) : (
      <span className="hud__cta-note">Merry Christmas. Every letter on this tree has found its way to {owner}.</span>
    );
  } else if (!settings.submissions_open) {
    cta = <span className="hud__cta-note">The tree is resting for now — new ornaments are paused.</span>;
  } else if (full) {
    cta = <span className="hud__cta-note">The tree is completely full. What a lot of love.</span>;
  } else {
    cta = (
      <>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            audio.unlock();
            audio.play('open');
            useExperience.getState().openBox();
          }}
        >
          <StarIcon width={14} height={14} /> Hang an ornament
        </button>
        {isOwner && (
          <span className="hud__cta-note">
            Letters stay sealed until{' '}
            {new Intl.DateTimeFormat('en-CA', { month: 'long', day: 'numeric', timeZone: season.timezone }).format(new Date(season.unlock_at))}.
          </span>
        )}
      </>
    );
  }

  return (
    <AnimatePresence>
      {introDone && exploring && (
        <motion.div className="hud" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
          <a className="brand" href={href('/')} aria-label={`Dear December — ${owner}’s tree`}>
            <span className="brand__mark eyebrow">
              <StarIcon /> Dear December
            </span>
            <span className="brand__owner">{owner}’s tree</span>
          </a>

          <div className="hud__controls" ref={menuRef}>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={sound}
              aria-label={sound ? 'Mute sound effects' : 'Turn on sound effects'}
              title={sound ? 'Sound on' : 'Sound off'}
              onClick={() => {
                setSound(!sound);
                audio.setSfx(!sound);
                if (!sound) {
                  audio.unlock();
                  audio.play('select');
                }
              }}
            >
              <SoundIcon muted={!sound} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={music}
              aria-label={music ? 'Stop the music box' : 'Play the music box (carols)'}
              title={music ? 'Music on' : 'Music off'}
              onClick={() => {
                setMusic(!music);
                audio.setMusic(!music);
              }}
            >
              <MusicIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={sceneMode === 'night' ? 'Switch to a winter afternoon' : 'Switch to night'}
              title={sceneMode === 'night' ? 'Day' : 'Night'}
              onClick={() => {
                audio.play('click');
                useExperience.getState().toggleScene(sceneMode);
              }}
            >
              {sceneMode === 'night' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button type="button" className="icon-btn" aria-label="Share this tree" title="Share" onClick={onShare}>
              <ShareIcon />
            </button>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="icon-btn"
                aria-label="More options"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <MenuIcon />
              </button>
              {menuOpen && (
                <div className="menu" role="menu">
                  <button type="button" role="menuitem" className="menu__item" onClick={() => (setMenuOpen(false), onToggleLite())}>
                    {is3D ? 'Lighter view' : 'Full 3D tree'}
                    <small>{is3D ? 'Saves battery' : 'Needs a newer device'}</small>
                  </button>
                  <a role="menuitem" className="menu__item" href={href('/owner')}>
                    {isOwner ? 'Owner dashboard' : `For ${owner}`}
                    <small>{isOwner ? 'Manage the tree' : 'Owner sign-in'}</small>
                  </a>
                  {isDemoMode && (
                    <div className="menu__item" style={{ cursor: 'default' }}>
                      Demo mode<small>Not saved</small>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="hud__bottom">
            <div className="hud__stats">
              <Countdown unlockAt={season.unlock_at} timeZone={season.timezone} />
              <p className="counter" aria-live="polite">
                {realtime === 'live' && <span className="counter__live" aria-hidden />}
                {count === 0 ? (
                  unlocked ? 'A quiet tree this year' : 'Waiting for its first ornament'
                ) : (
                  <>
                    <strong>{count}</strong> {count === 1 ? 'ornament' : 'ornaments'} hung with love
                  </>
                )}
              </p>
            </div>
            <div className="hud__cta">{cta}</div>
            <div className="hud__right">
              {is3D && (
                <>
                  <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoom(0.85)}>
                    <PlusIcon />
                  </button>
                  <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoom(1.18)}>
                    <MinusIcon />
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
