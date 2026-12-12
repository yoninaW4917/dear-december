/** "Sealed until Dec 25" under every ornament until the unlock moment. */
export function sealedLabel(unlockAt: string | undefined, timeZone: string | undefined) {
  if (!unlockAt) return 'Sealed until Christmas';
  const d = new Date(unlockAt);
  if (Date.now() >= d.getTime()) return 'Opened on Christmas';
  return `Sealed until ${new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone }).format(d)}`;
}

export const fromLabel = (displayName: string | null) => (displayName ? `from ${displayName}` : 'from a secret friend');
