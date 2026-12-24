import type { Store } from './store-types';
import { localStore } from './local-store';
import { supabaseStore } from './supabase-store';

export function getStore(): Store {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return supabaseStore;
  return localStore;
}

export function storeMode(): 'supabase' | 'local' {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'supabase' : 'local';
}
