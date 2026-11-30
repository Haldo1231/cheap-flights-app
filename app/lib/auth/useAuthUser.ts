'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { browserAuth } from './browser'
import { AUTH_ENABLED } from './config'

/** The signed-in visitor in the browser: undefined while checking, null when signed out (or sign-in is off). For what to
 * SHOW only; every write is checked again on the server. */
export function useAuthUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(() => (AUTH_ENABLED ? undefined : null))
  useEffect(() => {
    const loading = browserAuth()
    if (!loading) return
    let live = true
    let unsubscribe: (() => void) | null = null
    loading
      .then((auth) => {
        if (!live) return
        auth.auth.getSession().then(({ data }) => {
          if (live) setUser(data.session?.user ?? null)
        })
        const { data } = auth.auth.onAuthStateChange((_event, session) => {
          if (live) setUser(session?.user ?? null)
        })
        unsubscribe = () => data.subscription.unsubscribe()
      })
      .catch(() => {
        if (live) setUser(null)
      })
    return () => {
      live = false
      unsubscribe?.()
    }
  }, [])
  return user
}

/** The name to show for a visitor (Google's full name, else the part of the e-mail before @). */
export function displayName(user: User): string {
  const meta = user.user_metadata as Record<string, unknown> | undefined
  const name = (typeof meta?.full_name === 'string' && meta.full_name) || (typeof meta?.name === 'string' && meta.name) || ''
  return name || (user.email ? user.email.split('@')[0] : 'Signed in')
}

/** Google's profile picture, when there is one. */
export function avatarUrl(user: User): string | null {
  const meta = user.user_metadata as Record<string, unknown> | undefined
  const url = (typeof meta?.avatar_url === 'string' && meta.avatar_url) || (typeof meta?.picture === 'string' && meta.picture) || ''
  return url.startsWith('https://') ? url : null
}
