import { useState } from 'react'
import { useApp } from '../context'
import { errorText } from './format'

// Ação com indicador de carregamento e aviso de sucesso ou erro
export function useAction() {
  const { notify } = useApp()
  const [busy, setBusy] = useState(false)
  async function run(task, message) {
    setBusy(true)
    try { await task(); if (message) notify(message); return true }
    catch (e) { notify(errorText(e), 'err'); return false }
    finally { setBusy(false) }
  }
  return [busy, run]
}
