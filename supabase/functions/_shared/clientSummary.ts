/**
 * Reduces a User-Agent string to a coarse "Browser · OS" label for the owner's
 * moderation view. The full User-Agent is never stored.
 */
export function summarizeUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const os =
    /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Windows/.test(ua) ? 'Windows'
    : /CrOS/.test(ua) ? 'ChromeOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'Other';
  const app =
    /Instagram/.test(ua) ? 'Instagram'
    : /FBAN|FBAV/.test(ua) ? 'Facebook'
    : /Snapchat/.test(ua) ? 'Snapchat'
    : /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS/.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Browser';
  return `${app} · ${os}`;
}
