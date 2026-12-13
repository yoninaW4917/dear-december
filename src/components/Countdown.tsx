import { countdownTo } from '../lib/time';
import { useNow } from '../hooks/useNow';

export function Countdown({ unlockAt, timeZone }: { unlockAt: string; timeZone: string }) {
  const now = useNow(1000);
  const target = new Date(unlockAt);
  const c = countdownTo(target, now);
  if (c.done) {
    return (
      <div className="countdown">
        <span className="eyebrow">It’s Christmas</span>
        <span className="countdown__value serif" style={{ fontStyle: 'italic' }}>
          Merry Christmas
        </span>
      </div>
    );
  }
  const units: [number, string][] = [
    [c.days, c.days === 1 ? 'day' : 'days'],
    [c.hours, 'hrs'],
    [c.minutes, 'min'],
    [c.seconds, 'sec'],
  ];
  const label = new Intl.DateTimeFormat('en-CA', { month: 'long', day: 'numeric', timeZone }).format(target);
  return (
    <div className="countdown" role="timer" aria-label={`${c.days} days, ${c.hours} hours and ${c.minutes} minutes until the letters open on ${label}`}>
      <span className="eyebrow">Letters open in</span>
      <div className="countdown__digits" aria-hidden>
        {units.map(([v, l]) => (
          <span className="countdown__unit" key={l}>
            <span className="countdown__value">{String(v).padStart(2, '0')}</span>
            <span className="countdown__label">{l}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
