import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { TEMPLATES } from '../lib/whatsapp'
import { Button, Field } from './ui'

export default function Messages() {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const { data } = useLoad(() => q(supabase.from('salon_settings').select('*').eq('salon_id', salon).maybeSingle()), [salon])
  if (!data) return null

  function save(e) {
    e.preventDefault()
    const messages = Object.fromEntries(new FormData(e.target))
    run(() => q(supabase.from('salon_settings').update({ messages }).eq('salon_id', salon).select().single()), 'Mensagens salvas.')
  }
  return (
    <form className="card" onSubmit={save}>
      <h2>Mensagens de WhatsApp</h2>
      <p className="muted small">Use {'{nome}'}, {'{data}'}, {'{hora}'}, {'{servicos}'}, {'{profissional}'}, {'{salao}'} e {'{endereco}'}. No aniversário valem apenas nome, salão e endereço.</p>
      {Object.entries(TEMPLATES).map(([k, t]) => <Field key={k} label={t.label} name={k} multiline rows="5" required defaultValue={data.messages?.[k] || t.text} />)}
      <Button loading={busy}>Salvar mensagens</Button>
    </form>
  )
}
