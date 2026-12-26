import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { applyTheme, DEFAULT_THEME } from './lib/theme'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [workspace, setWorkspace] = useState(undefined) // {member, salon, theme} | null
  const [recovering, setRecovering] = useState(false)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)
  const userId = session?.user?.id

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    if (!userId) return
    setError(null)
    const { data, error } = await supabase.from('salon_members')
      .select('role, permissions, salons(*, salon_themes(*))')
      .eq('user_id', userId).eq('active', true).limit(1).maybeSingle()
    if (error) return setError(error)
    if (!data) {
      const joined = await supabase.rpc('join_salon')
      if (joined.error && joined.error.code !== 'PGRST202') return setError(joined.error)
      if (joined.data === 'joined') return reload()
      return setWorkspace(joined.data === 'inactive' ? 'inactive' : null)
    }
    const { salon_themes, ...salon } = data.salons
    const theme = (Array.isArray(salon_themes) ? salon_themes[0] : salon_themes) || DEFAULT_THEME
    const acc = await supabase.rpc('my_access', { s: salon.id })
    // PGRST202: banco ainda sem a migração 0004
    if (acc.error && acc.error.code !== 'PGRST202') return setError(acc.error)
    const access = acc.data || { active: true }
    applyTheme(theme)
    setWorkspace({ access, member: { role: data.role, permissions: data.permissions }, salon, theme })
  }, [userId])

  useEffect(() => {
    if (userId) reload()
    else { setWorkspace(undefined); applyTheme(DEFAULT_THEME) }
  }, [userId, reload])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const can = perms => {
    if (perms?.includes('__admin')) return !!workspace?.access.admin
    if (perms?.includes('__owner')) return workspace?.member.role === 'owner'
    return !perms?.length || workspace?.member.role === 'owner' || perms.some(p => workspace?.member.permissions.includes(p))
  }
  const notify = (text, type = 'ok') => setToast({ text, type })

  return (
    <Ctx.Provider value={{ session, workspace, recovering, setRecovering, error, reload, can, notify }}>
      {children}
      {toast && <div className={`toast ${toast.type}`} role="status">{toast.text}</div>}
    </Ctx.Provider>
  )
}
