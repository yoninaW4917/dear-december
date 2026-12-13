import { env } from '../config/env';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Native share sheet where available (most phones), copy-link otherwise. */
export async function shareTree(ownerName: string): Promise<ShareResult> {
  const url = env.siteUrl;
  const data = {
    title: `Dear December — ${ownerName}’s tree`,
    text: `Hang an ornament with a little Christmas letter on ${ownerName}’s tree.`,
    url,
  };
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error) {
      if ((error as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  return copyText(url);
}

export async function copyText(text: string): Promise<ShareResult> {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    // Older Safari / in-app browsers.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok ? 'copied' : 'failed';
  }
}
