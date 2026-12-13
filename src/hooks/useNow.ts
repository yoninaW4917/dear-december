import { useEffect, useState } from 'react';
import { now } from '../state/treeStore';

/** Current (server-corrected) time, ticking every `interval` ms. */
export function useNow(interval = 1000): Date {
  const [date, setDate] = useState(() => now());
  useEffect(() => {
    const id = window.setInterval(() => setDate(now()), interval);
    return () => window.clearInterval(id);
  }, [interval]);
  return date;
}
