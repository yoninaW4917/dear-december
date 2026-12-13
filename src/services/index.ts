import { DEMO_ALLOWED, isDemoMode } from '../config/env';
import { supabase } from '../lib/supabase';
import { demoOwnerService, demoTreeService } from './demoServices';
import { createSupabaseOwnerService, createSupabaseTreeService } from './supabaseServices';
import type { OwnerService, TreeService } from './types';
import { unavailableOwnerService, unavailableTreeService } from './unavailableServices';

// The demo is only ever chosen in development (see DEMO_ALLOWED). A production
// site that can't reach its database says so; it never shows sample ornaments.
const demo = DEMO_ALLOWED && isDemoMode;

export const treeService: TreeService = supabase
  ? createSupabaseTreeService(supabase)
  : DEMO_ALLOWED && demo
    ? demoTreeService
    : unavailableTreeService;

export const ownerService: OwnerService = supabase
  ? createSupabaseOwnerService(supabase)
  : DEMO_ALLOWED && demo
    ? demoOwnerService
    : unavailableOwnerService;

export type { OwnerService, TreeService } from './types';
export { FriendlyError, toFriendlyError } from './errors';
