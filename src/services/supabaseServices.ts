import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import type { Letter, OwnerOrnamentList, OwnerOverview, OwnerSeason, PublicOrnament, Season, TreeSettings, TreeSnapshot } from '../types';
import { FriendlyError, toFriendlyError } from './errors';
import type { OwnerService, OwnerSession, TreeService } from './types';

export function createSupabaseTreeService(client: SupabaseClient): TreeService {
  return {
    mode: 'live',

    async loadTree() {
      const { data, error } = await client.rpc('get_tree');
      if (error) throw toFriendlyError(error, 'Couldn’t load the tree. Please refresh.');
      const snapshot = data as TreeSnapshot | null;
      if (!snapshot?.settings || !snapshot.season) {
        throw new FriendlyError('The tree hasn’t been planted yet. Its database still needs setting up.');
      }
      return snapshot;
    },

    subscribe(events) {
      events.onStatus?.('connecting');
      const channel = client
        // "wait": only report a live connection once changes really are flowing.
        .channel('dear-december-tree', { config: { postgres_changes_options: { wait: true } } })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ornaments' }, (p) =>
          events.onInsert(p.new as PublicOrnament),
        )
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ornaments' }, (p) => {
          const id = (p.old as { id?: string }).id;
          if (id) events.onDelete(id);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tree_settings' }, (p) =>
          events.onSettings(p.new as TreeSettings),
        )
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'seasons' }, (p) => events.onSeason(p.new as Season))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') events.onStatus?.('live');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') events.onStatus?.('offline');
        });
      return () => {
        void client.removeChannel(channel);
      };
    },

    async submit(payload) {
      const { data, error } = await client.functions.invoke<{ ornament: PublicOrnament }>('submit-ornament', { body: payload });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          let message = 'The ornament slipped. Please try again.';
          let code: string | undefined;
          try {
            const body = (await error.context.json()) as { error?: string; code?: string };
            if (body.error) message = body.error;
            code = body.code;
          } catch {
            /* keep the default */
          }
          throw new FriendlyError(message, code);
        }
        throw toFriendlyError(error, 'Couldn’t reach the tree. Check your connection and try again.');
      }
      if (!data?.ornament) throw new FriendlyError('The ornament slipped. Please try again.');
      return data.ornament;
    },
  };
}

export function createSupabaseOwnerService(client: SupabaseClient): OwnerService {
  async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw toFriendlyError(error);
    return data as T;
  }

  const toSession = (s: { user: { id: string; email?: string | null } } | null): OwnerSession | null =>
    s ? { userId: s.user.id, email: s.user.email ?? null } : null;

  return {
    mode: 'live',

    async getSession() {
      const { data } = await client.auth.getSession();
      return toSession(data.session);
    },

    onAuthChange(callback) {
      const { data } = client.auth.onAuthStateChange((_event, session) => callback(toSession(session)));
      return () => data.subscription.unsubscribe();
    },

    async signInWithPassword(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw toFriendlyError(error, 'Couldn’t sign in.');
    },

    async sendMagicLink(email) {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: `${env.siteUrl}#/owner` },
      });
      if (error) throw toFriendlyError(error, 'Couldn’t send the sign-in link.');
    },

    async signOut() {
      await client.auth.signOut();
    },

    async isOwner() {
      const who = await rpc<{ is_owner: boolean }>('owner_whoami');
      return who.is_owner === true;
    },

    overview: () => rpc<OwnerOverview>('owner_overview'),
    listOrnaments: (seasonId) => rpc<OwnerOrnamentList>('owner_list_ornaments', { p_season_id: seasonId ?? null }),
    readLetters: (seasonId) => rpc<Letter[]>('owner_read_letters', { p_season_id: seasonId ?? null }),

    async removeOrnament(id) {
      const removed = await rpc<boolean>('owner_remove_ornament', { p_ornament_id: id });
      if (!removed) throw new FriendlyError('That ornament was already removed.');
    },

    async updateSettings(patch) {
      await rpc('owner_update_settings', {
        p_owner_name: patch.ownerName ?? null,
        p_submissions_open: patch.submissionsOpen ?? null,
        p_appearance: patch.appearance ?? null,
      });
    },

    async setUnlock(localTime, timeZone, seasonId, title) {
      await rpc('owner_set_unlock', {
        p_local_time: localTime,
        p_timezone: timeZone,
        p_season_id: seasonId ?? null,
        p_title: title ?? null,
      });
    },

    async startSeason(year, localUnlock, timeZone, title) {
      await rpc('owner_start_season', { p_year: year, p_local_unlock: localUnlock, p_timezone: timeZone, p_title: title ?? null });
    },

    listSeasons: () => rpc<OwnerSeason[]>('owner_list_seasons'),
  };
}
