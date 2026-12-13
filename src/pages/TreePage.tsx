import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/engine';
import { AccessibleOrnamentList } from '../components/AccessibleOrnamentList';
import { Celebration } from '../components/Celebration';
import { DemoBanner } from '../components/DemoBanner';
import { Hud } from '../components/Hud';
import { Intro } from '../components/Intro';
import { LetterComposer } from '../components/LetterComposer';
import { TreeLetters } from '../components/LetterReveal';
import { OrnamentBox } from '../components/OrnamentBox';
import { PlacementBar } from '../components/PlacementBar';
import { Loader, StateCard } from '../components/StateCard';
import { Toast } from '../components/Toast';
import { useEasterEggs } from '../hooks/useEasterEggs';
import { useNow } from '../hooks/useNow';
import { useOwnerSession } from '../hooks/useOwnerSession';
import { useTreeData } from '../hooks/useTreeData';
import { detectDevice } from '../lib/device';
import { useExperience } from '../state/experienceStore';
import { usePreferences } from '../state/preferences';
import { useTreeStore } from '../state/treeStore';
import { DEFAULT_APPEARANCE } from '../types';

const Scene3D = lazy(() => import('../scene/Scene3D'));
const Experience2D = lazy(() => import('../fallback/Experience2D'));

export default function TreePage() {
  useTreeData();
  useEasterEggs();
  const owner = useOwnerSession();
  const status = useTreeStore((s) => s.status);
  const error = useTreeStore((s) => s.error);
  const settings = useTreeStore((s) => s.settings);
  const season = useTreeStore((s) => s.season);
  const serverOffsetMs = useTreeStore((s) => s.serverOffsetMs);
  const phase = useExperience((s) => s.phase);
  const introDone = useExperience((s) => s.introDone);
  const sceneOverride = useExperience((s) => s.sceneOverride);
  const openLetterId = useExperience((s) => s.openLetterId);
  const { sound, music, quality, setQuality } = usePreferences();
  const [contextLost, setContextLost] = useState(false);

  const device = useMemo(() => detectDevice(quality === 'lite' || contextLost), [quality, contextLost]);
  const is3D = device.tier !== '2d';
  const appearance = settings?.appearance ?? DEFAULT_APPEARANCE;
  const sceneMode = sceneOverride ?? appearance.scene;
  const ownerName = settings?.owner_name ?? 'you';

  const now = useNow(1000);
  const unlocked = season ? now.getTime() + serverOffsetMs >= new Date(season.unlock_at).getTime() : false;
  const paused = phase === 'box' || phase === 'compose' || openLetterId !== null;

  useEffect(() => {
    if (import.meta.env.DEV) console.info(`[dear-december] render tier: ${device.tier} (${device.reason})`);
  }, [device]);

  useEffect(() => audio.setSfx(sound), [sound]);
  useEffect(() => audio.setMusic(music), [music]);

  // The 2D view has no lighting ceremony to wait for.
  useEffect(() => {
    if (is3D || introDone) return;
    const id = window.setTimeout(() => useExperience.getState().finishIntro(), device.reducedMotion ? 300 : 2600);
    return () => window.clearTimeout(id);
  }, [is3D, introDone, device.reducedMotion]);

  // Leaving reveal mode once letters lock again (a new season) or the owner signs out.
  useEffect(() => {
    if (!(owner.isOwner && unlocked)) {
      const exp = useExperience.getState();
      if (exp.revealMode) exp.setRevealMode(false);
      if (exp.openLetterId) exp.openLetter(null);
    }
  }, [owner.isOwner, unlocked]);

  useEffect(() => {
    if (settings) document.title = `${settings.owner_name}’s tree · Dear December`;
  }, [settings]);

  return (
    <main className="stage" data-scene={sceneMode}>
      <Suspense fallback={<Loader />}>
        {is3D ? (
          <Scene3D
            tier={device.tier as 'high' | 'medium' | 'low'}
            reducedMotion={device.reducedMotion}
            appearance={appearance}
            sceneMode={sceneMode}
            paused={paused}
            onContextLost={() => setContextLost(true)}
          />
        ) : (
          <Experience2D appearance={appearance} sceneMode={sceneMode} reducedMotion={device.reducedMotion} paused={paused} />
        )}
      </Suspense>

      {status === 'loading' && introDone && <Loader label="Gathering ornaments…" />}
      {status === 'error' && (
        <StateCard
          title="The tree is hiding in the snow"
          action={
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              Try again
            </button>
          }
        >
          {error ?? 'We couldn’t reach the tree just now.'}
        </StateCard>
      )}

      {status !== 'error' && <Intro ownerName={settings?.owner_name ?? ''} christmas={unlocked} />}

      {status === 'ready' && settings && season && (
        <>
          <Hud
            sceneMode={sceneMode}
            unlocked={unlocked}
            isOwner={owner.isOwner}
            is3D={is3D}
            onToggleLite={() => {
              setContextLost(false);
              setQuality(quality === 'lite' ? 'auto' : 'lite');
            }}
          />
          {introDone && <AccessibleOrnamentList />}
          <AnimatePresence>{phase === 'box' && <OrnamentBox key="box" ownerName={ownerName} allow3D={is3D && device.tier !== 'low'} />}</AnimatePresence>
          <AnimatePresence>{phase === 'compose' && <LetterComposer key="letter" ownerName={ownerName} />}</AnimatePresence>
          <AnimatePresence>{(phase === 'place' || phase === 'hanging') && <PlacementBar key="place" ownerName={ownerName} />}</AnimatePresence>
          <AnimatePresence>{phase === 'delivered' && <Celebration key="done" ownerName={ownerName} confetti={!is3D} />}</AnimatePresence>
          <AnimatePresence>{owner.isOwner && unlocked && openLetterId && <TreeLetters key="letters" ownerName={ownerName} />}</AnimatePresence>
        </>
      )}

      <Toast />
      <DemoBanner />
    </main>
  );
}
