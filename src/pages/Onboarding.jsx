import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { errorText } from '../lib/format'
import { Button, Field } from '../components/ui'

export default function Onboarding() {
  const { session, reload, notify } = useApp()
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const name = new FormData(e.target).get('name').trim()
    if (name.length < 2) return notify('Informe o nome do salão.', 'err')
    setBusy(true)
    const { error } = await supabase.rpc('create_salon', { salon_name: name })
    if (error) { setBusy(false); return notify(errorText(error), 'err') }
    await reload()
  }
  return (
    <div className="center">
      <form className="card narrow" onSubmit={submit}>
        <p className="eyebrow">Primeiro passo</p>
        <h1>Seu salão</h1>
        <Field label="Nome do salão" name="name" maxLength="80" required />
        <Button loading={busy}>Começar</Button>
        <p className="muted small">É funcionária? Não crie um salão. Peça à proprietária para adicionar {session.user.email} e toque abaixo.</p>
        <button type="button" className="link" onClick={reload}>Verificar convite</button>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
      </form>
    </div>
  )
}
