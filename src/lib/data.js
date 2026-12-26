import { useCallback, useEffect, useState } from 'react'

// Executa uma consulta do Supabase e devolve os dados ou lança o erro
export async function q(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

export function useLoad(fn, deps) {
  const [state, setState] = useState({ data: null, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    fn().then(data => live && setState({ data, error: null })).catch(error => live && setState(s => ({ ...s, error })))
    return () => { live = false }
  }, [...deps, tick])
  return { ...state, reload: useCallback(() => setTick(t => t + 1), []) }
}

// Lê e remove um parâmetro da URL (atalhos como ?novo=1)
export function takeParam(name) {
  const value = new URLSearchParams(location.search).get(name)
  if (value) history.replaceState(null, '', location.pathname)
  return value
}
