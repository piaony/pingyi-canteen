import type { Store } from './store-types';
import { localStore } from './local-store';
import { supabaseStore } from './supabase-store';
import { d1Store } from './d1-store';

export function getStore(): Store {
  if (process.env.CF_ACCOUNT_ID && process.env.CF_D1_DATABASE_ID && process.env.CF_API_TOKEN) return d1Store;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return supabaseStore;
  return localStore;
}

export function storeMode(): 'd1' | 'supabase' | 'local' {
  if (process.env.CF_ACCOUNT_ID && process.env.CF_D1_DATABASE_ID && process.env.CF_API_TOKEN) return 'd1';
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return 'supabase';
  return 'local';
}
