import { useEffect } from 'react';
import { audio } from '../audio/engine';
import { useExperience } from '../state/experienceStore';

/**
 * Small secrets: type "snow" for a flurry, "merry" for a light show,
 * or the old up-up-down-down code for a wish. Plus a note for the curious.
 */
export function useEasterEggs() {
  useEffect(() => {
    console.log(
      '%c✦ Dear December %c\nLittle ornaments. Lovely people. A December to remember.\nPsst — try typing “snow” or “merry” while you look at the tree.',
      'font: italic 20px Georgia, serif; color: #d8b97a;',
      'font: 12px system-ui; color: #a99c84;',
    );
    const words: Record<string, () => void> = {
      snow: () => {
        useExperience.getState().blizzard(10000);
        useExperience.getState().showToast({ title: 'Let it snow', body: 'A little flurry, just for you.', tone: 'magic' });
      },
      merry: () => {
        useExperience.getState().sparkle();
        audio.play('wish');
        useExperience.getState().showToast({ title: 'Merry, merry', body: 'The lights are dancing.', tone: 'magic' });
      },
    };
    const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];
    let typed = '';
    let keys: string[] = [];
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      if (useExperience.getState().phase !== 'explore') return;
      keys = [...keys, e.key].slice(-code.length);
      if (keys.join() === code.join()) {
        keys = [];
        useExperience.getState().sparkle();
        useExperience.getState().blizzard(6000);
        audio.play('wish');
        useExperience.getState().showToast({ title: 'You found the secret', body: 'May every wish you make this year come true.', tone: 'magic' });
      }
      if (e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-8);
        for (const [word, fn] of Object.entries(words)) if (typed.endsWith(word)) fn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
