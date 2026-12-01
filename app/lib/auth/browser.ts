'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { AUTH_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from './config'

let client: Promise<SupabaseClient> | null = null

/** The one browser Supabase client for sign-in (session in cookies, shared with the server). null when sign-in is off.
 * Loaded on first use, NOT with the page: the Supabase library is the largest script on the site (~70 kB compressed), and as
 * part of the first scripts it held back every screen (the results waited ~0.5 s longer for their first price on a phone). */
export function browserAuth(): Promise<SupabaseClient> | null {
  if (!AUTH_ENABLED) return null
  client ??= import('@supabase/ssr').then(({ createBrowserClient }) => createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY))
  return client
}

/** Opens Google's sign-in. After it, the visitor lands on `next` (this page by default); `save` = a search to save right then. */
export async function signInWithGoogle(options: { next?: string; save?: string } = {}): Promise<string | null> {
  const auth = await browserAuth()
  if (!auth) return 'Sign-in is not available.'
  const callback = new URL('/auth/callback', window.location.origin)
  callback.searchParams.set('next', options.next ?? `${window.location.pathname}${window.location.search}`)
  if (options.save) callback.searchParams.set('save', options.save)
  const { error } = await auth.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback.toString() } })
  return error ? 'Could not open Google sign-in. Please try again.' : null
}
