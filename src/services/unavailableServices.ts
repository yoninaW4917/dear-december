/** Used when the site was built without valid Supabase settings: everything fails with a clear message. */
import { FriendlyError } from './errors';
import type { OwnerService, TreeService } from './types';

const unavailable = async (): Promise<never> => {
  throw new FriendlyError('This tree isn’t connected to its database yet, so ornaments can’t be shown or saved.', 'not_connected');
};

export const unavailableTreeService: TreeService = {
  mode: 'live',
  loadTree: unavailable,
  subscribe(events) {
    events.onStatus?.('offline');
    return () => {};
  },
  submit: unavailable,
};

export const unavailableOwnerService: OwnerService = {
  mode: 'live',
  getSession: async () => null,
  onAuthChange: () => () => {},
  signInWithPassword: unavailable,
  sendMagicLink: unavailable,
  signOut: async () => {},
  isOwner: async () => false,
  overview: unavailable,
  listOrnaments: unavailable,
  readLetters: unavailable,
  removeOrnament: unavailable,
  updateSettings: unavailable,
  setUnlock: unavailable,
  startSeason: unavailable,
  listSeasons: unavailable,
};
