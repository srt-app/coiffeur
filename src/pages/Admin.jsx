import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { date, fromISO } from '../lib/format'
import { whatsapp } from '../lib/whatsapp'
import { Button, Empty, Failed, Field, Header, Splash } from '../components/ui'

const situation = s => s.status === 'pendente' ? 'Pendente' : s.status === 'bloqueado' ? 'Bloqueado'
  : !s.active ? 'Vencido' : s.paid_until ? `Ativo até ${date(fromISO(s.paid_until))}` : 'Ativo sem prazo'

export default function Admin() {
  const { workspace } = useApp()
  const [busy, run] = useAction()
  const { data, error, reload } = useLoad(() => q(supabase.rpc('admin_salons')), [])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />

  const set = (salon, action, message) => {
    if (action === 'bloquear' && !confirm(`Bloquear o acesso de ${salon.name}?`)) return
    run(async () => { await q(supabase.rpc('admin_set_access', { s: salon.id, action })); reload() }, message)
  }
  const saveContact = e => {
    e.preventDefault()
    const phone = new FormData(e.target).get('phone').trim()
    run(() => q(supabase.rpc('admin_set_contact', { phone })), 'WhatsApp salvo.')
  }

  return (
    <>
      <Header title="Liberação de salões" />
      {data.length === 0 && <Empty>Nenhum salão cadastrado.</Empty>}
      {data.map(s => {
        const link = whatsapp(s.phone)
        return <section key={s.id} className="card">
          <div className="line"><span>{s.name}<small>{s.email}</small><small>Cadastro em {date(s.created_at)}</small></span>
            <em className={`badge ${s.active ? 'ok' : ''}`}>{situation(s)}</em></div>
          {s.id === workspace.salon.id ? <p className="muted small">Este é o seu salão.</p> : <div className="row">
            <Button disabled={busy} onClick={() => set(s, 'dias30', 'Liberado por mais 30 dias.')}>+ 30 dias</Button>
            <Button variant="ghost" disabled={busy} onClick={() => set(s, 'sem_prazo', 'Liberado sem prazo.')}>Sem prazo</Button>
          </div>}
          {s.id !== workspace.salon.id && s.status !== 'bloqueado' && <button className="link danger" disabled={busy} onClick={() => set(s, 'bloquear', 'Salão bloqueado.')}>Bloquear</button>}
          {link && <a className="link" href={link} target="_blank" rel="noreferrer">Abrir WhatsApp</a>}
        </section>
      })}
      <form className="card" onSubmit={saveContact}>
        <h2>Meu WhatsApp</h2>
        <p className="muted small">Aparece para quem está aguardando liberação.</p>
        <Field label="Número com DDD" name="phone" type="tel" defaultValue={workspace.access.contact || ''} />
        <Button variant="ghost" loading={busy}>Salvar</Button>
      </form>
    </>
  )
}
