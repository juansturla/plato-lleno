import { useEffect } from 'react'
import type { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import { takeMergeToken } from './merge'

/** Back from the sign-in link of an existing account: move the anonymous session's applications to it. */
export function useFinishMerge({ loading, signedIn, anonymous, reload }: ReturnType<typeof useSession>) {
  useEffect(() => {
    if (loading || !signedIn || anonymous) return
    const token = takeMergeToken()
    if (!token) return
    void (async () => {
      await supabase.rpc('finish_merge', { p_token: token })
      await reload()
      window.location.replace('#/me')
    })()
  }, [loading, signedIn, anonymous, reload])
}
