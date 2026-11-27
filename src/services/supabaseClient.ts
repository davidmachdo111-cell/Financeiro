import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
const rawHouseholdId = (import.meta.env.VITE_HOUSEHOLD_ID ?? 'david-ana').trim();

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeHouseholdId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.length >= 2 && cleaned.length <= 64 ? cleaned : 'david-ana';
}

export const HOUSEHOLD_ID: string = sanitizeHouseholdId(rawHouseholdId);

export const isSupabaseConfigured: boolean =
  Boolean(rawUrl && rawAnonKey) && isValidHttpUrl(rawUrl);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;
