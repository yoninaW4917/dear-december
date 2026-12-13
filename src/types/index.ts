import type { ColorKey, FinishKey, OrnamentKind, Signature } from '../../supabase/functions/_shared/catalog';

export type { ColorKey, FinishKey, OrnamentKind, Signature };

export interface PublicOrnament {
  id: string;
  season_id: string;
  slot: number;
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  display_name: string | null;
  created_at: string;
  /** Where it hangs in the scene, as stored with the ornament. Absent until it has been saved. */
  pos_x?: number;
  pos_y?: number;
  pos_z?: number;
}

export interface Season {
  id: string;
  year: number;
  title: string;
  unlock_at: string;
  timezone: string;
}

export type LightStyle = 'warm' | 'champagne' | 'vintage';
export type TopperStyle = 'star' | 'north-star' | 'finial';
export type SnowStyle = 'still' | 'gentle' | 'flurry';
export type SceneMode = 'night' | 'day';

export interface Appearance {
  lights: LightStyle;
  topper: TopperStyle;
  garland: boolean;
  snow: SnowStyle;
  scene: SceneMode;
}

export interface TreeSettings {
  owner_name: string;
  submissions_open: boolean;
  appearance: Appearance;
  current_season_id: string;
}

export interface TreeSnapshot {
  settings: TreeSettings;
  season: Season;
  ornaments: PublicOrnament[];
  server_time: string;
}

export interface SubmissionDraft {
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  message: string;
  name: string;
  signature: Signature;
}

export interface SubmitPayload {
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  message: string;
  name: string | null;
  signature: Signature;
  slots: number[];
  composeMs: number;
  website: string;
  turnstileToken?: string;
}

export interface Letter {
  ornament_id: string;
  slot: number;
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  created_at: string;
  sender_name: string | null;
  signature: Signature;
  body: string;
}

export interface OwnerOrnament extends PublicOrnament {
  signature: Signature;
  sender_name: string | null;
  message_length: number;
  message: string | null;
  client_summary: string | null;
}

export interface OwnerSeason extends Season {
  archived_at: string | null;
  created_at: string;
  is_current: boolean;
  unlocked: boolean;
  ornament_count: number;
}

export interface OwnerOverview {
  settings: TreeSettings & { updated_at?: string };
  season: Season & { archived_at: string | null };
  unlocked: boolean;
  server_time: string;
  total: number;
  last_24h: number;
  signed: number;
  anonymous: number;
}

export interface OwnerOrnamentList {
  season: Season;
  unlocked: boolean;
  ornaments: OwnerOrnament[];
}

export const DEFAULT_APPEARANCE: Appearance = {
  lights: 'warm',
  topper: 'star',
  garland: true,
  snow: 'gentle',
  scene: 'night',
};
