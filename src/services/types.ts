import type {
  Letter,
  OwnerOrnamentList,
  OwnerOverview,
  OwnerSeason,
  PublicOrnament,
  Season,
  SubmitPayload,
  TreeSettings,
  TreeSnapshot,
  Appearance,
} from '../types';

export type RealtimeStatus = 'connecting' | 'live' | 'offline';

export interface TreeEvents {
  onInsert(ornament: PublicOrnament): void;
  onDelete(id: string): void;
  onSettings(settings: TreeSettings): void;
  onSeason(season: Season): void;
  onStatus?(status: RealtimeStatus): void;
}

/** Everything a visitor's browser can do. */
export interface TreeService {
  readonly mode: 'live' | 'demo';
  loadTree(): Promise<TreeSnapshot>;
  subscribe(events: TreeEvents): () => void;
  submit(payload: SubmitPayload): Promise<PublicOrnament>;
}

export interface OwnerSession {
  userId: string;
  email: string | null;
}

/** Owner-only operations. Every call is re-authorised by the database. */
export interface OwnerService {
  readonly mode: 'live' | 'demo';
  getSession(): Promise<OwnerSession | null>;
  onAuthChange(callback: (session: OwnerSession | null) => void): () => void;
  signInWithPassword(email: string, password: string): Promise<void>;
  sendMagicLink(email: string): Promise<void>;
  signOut(): Promise<void>;
  isOwner(): Promise<boolean>;
  overview(): Promise<OwnerOverview>;
  listOrnaments(seasonId?: string): Promise<OwnerOrnamentList>;
  readLetters(seasonId?: string): Promise<Letter[]>;
  removeOrnament(id: string): Promise<void>;
  updateSettings(patch: { ownerName?: string; submissionsOpen?: boolean; appearance?: Appearance }): Promise<void>;
  setUnlock(localTime: string, timeZone: string, seasonId?: string, title?: string): Promise<void>;
  startSeason(year: number, localUnlock: string, timeZone: string, title?: string): Promise<void>;
  listSeasons(): Promise<OwnerSeason[]>;
}
