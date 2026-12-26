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
    if (!data) return setWorkspace(null)
    const { salon_themes, ...salon } = data.salons
    const theme = (Array.isArray(salon_themes) ? salon_themes[0] : salon_themes) || DEFAULT_THEME
    applyTheme(theme)
    setWorkspace({ member: { role: data.role, permissions: data.permissions }, salon, theme })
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

  const can = perms => !perms?.length || workspace?.member.role === 'owner'
    || perms.some(p => workspace?.member.permissions.includes(p))
  const notify = (text, type = 'ok') => setToast({ text, type })

  return (
    <Ctx.Provider value={{ session, workspace, recovering, setRecovering, error, reload, can, notify }}>
      {children}
      {toast && <div className={`toast ${toast.type}`} role="status">{toast.text}</div>}
    </Ctx.Provider>
  )
}
