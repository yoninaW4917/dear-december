import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { COLORS, FINISHES } from '../ornaments/palette';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { getSlots } from '../tree/shape';

/**
 * The tree for keyboards and screen readers: every ornament as a real button.
 * Focusing one turns the tree towards it and shows its label.
 */
export function AccessibleOrnamentList() {
  const ornaments = useTreeStore((s) => s.ornaments);
  const phase = useExperience((s) => s.phase);
  const revealMode = useExperience((s) => s.revealMode);
  if (phase !== 'explore' || ornaments.length === 0) return null;
  const sorted = [...ornaments].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const slots = getSlots();

  return (
    <nav className="sr-only sr-only-focusable" aria-label="Ornaments on the tree" style={{ bottom: 120, left: 12, zIndex: 30 }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 6, maxWidth: 'min(560px, 90vw)' }}>
        {sorted.map((o, i) => {
          const spec = ORNAMENTS[o.kind];
          const desc = `${COLORS[o.color].label} ${FINISHES[o.finish].label.toLowerCase()} ${spec.name.toLowerCase()}, ${o.display_name ? `from ${o.display_name}` : 'from a secret friend'}`;
          return (
            <li key={o.id}>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-label={revealMode ? `Open the letter with the ${desc}` : desc}
                onFocus={() => {
                  const exp = useExperience.getState();
                  exp.setSelected(o.id);
                  exp.focusOn(slots[o.slot].angle);
                }}
                onBlur={() => {
                  const exp = useExperience.getState();
                  if (exp.selectedId === o.id) exp.setSelected(null);
                }}
                onClick={() => {
                  const exp = useExperience.getState();
                  if (exp.revealMode) exp.openLetter(o.id);
                }}
              >
                {i + 1}. {spec.name}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
