/** Turns backend error codes into gentle, human sentences. */
const FRIENDLY: Record<string, string> = {
  not_owner: 'This account isn’t the owner of this tree.',
  letters_sealed: 'The letters are still sealed until the unlock time.',
  season_not_found: 'That season could not be found.',
  unlock_too_early: 'Letters can’t open before midnight on December 25 (Toronto time). Pick that moment or later.',
  invalid_timezone: 'Please choose a valid time zone and date.',
  invalid_appearance: 'Those appearance settings aren’t valid.',
  season_exists: 'A season for that year already exists.',
  'Invalid login credentials': 'That email and password don’t match.',
  'Email not confirmed': 'Please confirm your email address first.',
  'Signups not allowed for otp': 'No owner account exists for that email.',
  'Failed to fetch': 'Couldn’t reach the tree. Check your connection and try again.',
  'JWT expired': 'Your session expired. Please sign in again.',
};

export class FriendlyError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'FriendlyError';
    this.code = code;
  }
}

export function toFriendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): FriendlyError {
  if (error instanceof FriendlyError) return error;
  const message =
    typeof error === 'object' && error !== null && 'message' in error ? String((error as { message: unknown }).message) : String(error ?? '');
  for (const [key, friendly] of Object.entries(FRIENDLY)) {
    if (message.includes(key)) return new FriendlyError(friendly, key);
  }
  return new FriendlyError(fallback);
}
