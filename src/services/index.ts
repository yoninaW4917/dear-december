import { supabase } from '../lib/supabase';
import { demoOwnerService, demoTreeService } from './demoServices';
import { createSupabaseOwnerService, createSupabaseTreeService } from './supabaseServices';
import type { OwnerService, TreeService } from './types';

export const treeService: TreeService = supabase ? createSupabaseTreeService(supabase) : demoTreeService;
export const ownerService: OwnerService = supabase ? createSupabaseOwnerService(supabase) : demoOwnerService;

export type { OwnerService, TreeService } from './types';
export { FriendlyError, toFriendlyError } from './errors';
