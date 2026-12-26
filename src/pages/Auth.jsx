import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { errorText } from '../lib/format'
import { Button, Field } from '../components/ui'

const TITLES = { in: 'Bem-vinda de volta', up: 'Crie sua conta', forgot: 'Recuperar senha', reset: 'Nova senha' }

export default function Auth({ reset }) {
  const { notify, setRecovering } = useApp()
  const [mode, setMode] = useState('in')
  const [busy, setBusy] = useState(false)
  const current = reset ? 'reset' : mode
  const [staff, setStaff] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const { email, password } = Object.fromEntries(new FormData(e.target))
    setBusy(true)
    const redirect = location.origin
    const { data, error } = await (
      current === 'in' ? supabase.auth.signInWithPassword({ email, password })
      : current === 'up' ? supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
      : current === 'forgot' ? supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect })
      : supabase.auth.updateUser({ password }))
    setBusy(false)
    if (error) return notify(errorText(error), 'err')
    if (current === 'up' && !data.session) { notify('Enviamos um link de confirmação ao seu e-mail.'); setMode('in') }
    if (current === 'forgot') { notify('Se o e-mail existir, você receberá o link.'); setMode('in') }
    if (current === 'reset') { notify('Senha atualizada.'); setRecovering(false) }
  }

  return (
    <div className="center">
      <form className="card narrow" onSubmit={submit} key={current}>
        <p className="eyebrow">Atelier</p>
        <h1>{current === 'up' && staff ? 'Acesso de funcionária' : TITLES[current]}</h1>
        {current === 'up' && staff && <p className="muted small">Use o mesmo e-mail que a proprietária cadastrou e crie sua própria senha.</p>}
        {current !== 'reset' && <Field label="E-mail" name="email" type="email" autoComplete="email" required />}
        {current !== 'forgot' && <Field label="Senha" name="password" type="password" required minLength={current === 'in' ? undefined : 8}
          autoComplete={current === 'in' ? 'current-password' : 'new-password'} />}
        <Button loading={busy}>{{ in: 'Entrar', up: 'Criar conta', forgot: 'Enviar link', reset: 'Salvar senha' }[current]}</Button>
        {current === 'in' && <>
          <button type="button" className="link" onClick={() => setMode('forgot')}>Esqueci minha senha</button>
          <button type="button" className="link" onClick={() => { setStaff(false); setMode('up') }}>Criar uma conta</button>
          <button type="button" className="link" onClick={() => { setStaff(true); setMode('up') }}>Sou funcionária de um salão</button>
        </>}
        {(current === 'up' || current === 'forgot') && <button type="button" className="link" onClick={() => setMode('in')}>Voltar para entrar</button>}
      </form>
    </div>
  )
}
