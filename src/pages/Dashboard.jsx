import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { errorText, isoDate, time } from '../lib/format'
import { isLow } from './Stock'
import { messageLink } from '../lib/whatsapp'
import { Button, Splash } from '../components/ui'
import { navigate } from '../lib/router'

async function load(salonId, can) {
  const now = new Date()
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const month = new Date(now.getFullYear(), now.getMonth(), 1)
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const q = async query => { const { data, error } = await query; if (error) throw error; return data }
  const agenda = can(['agenda', 'agenda_propria'])

  const [appointments, lost, birthdays, products] = await Promise.all([
    agenda ? q(supabase.from('appointments').select('id, starts_at, status, clients(name), professionals(name)')
      .eq('salon_id', salonId).gte('starts_at', day.toISOString()).lt('starts_at', nextDay.toISOString()).order('starts_at')) : null,
    agenda ? q(supabase.from('appointments').select('status').eq('salon_id', salonId).in('status', ['cancelado', 'nao_compareceu'])
      .gte('starts_at', month.toISOString()).lt('starts_at', nextMonth.toISOString())) : null,
    can(['clientes', 'agenda']) ? q(supabase.rpc('birthdays', { s: salonId, d: isoDate(now) })) : null,
    can(['estoque']) ? q(supabase.from('products').select('*').eq('salon_id', salonId).order('name')) : null,
  ])
  const settings = await q(supabase.from('salon_settings').select('*').eq('salon_id', salonId).maybeSingle())
  return { appointments, lost, birthdays, low: (products || []).filter(isLow), messages: settings?.messages }
}

const Stat = ({ label, value }) => <div className="card stat"><span>{label}</span><strong>{value}</strong></div>

export default function Dashboard() {
  const { workspace, can } = useApp()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setError(null)
    load(workspace.salon.id, can).then(d => live && setData(d)).catch(e => live && setError(e))
    return () => { live = false }
  }, [workspace.salon.id, attempt])

  if (error) return <div className="card"><p>{errorText(error)}</p><Button onClick={() => setAttempt(a => a + 1)}>Tentar novamente</Button></div>
  if (!data) return <Splash />

  const { appointments, lost, birthdays, messages, low } = data
  const upcoming = appointments?.filter(a => new Date(a.starts_at) >= new Date() && !['cancelado', 'nao_compareceu', 'concluido'].includes(a.status))

  return (
    <>
      <header>
        <p className="eyebrow">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{workspace.salon.name}</h1>
      </header>
      <div className="row">
        {can(['agenda_incluir']) && <Button onClick={() => navigate('/agenda?novo=1')}>Novo agendamento</Button>}
        {can(['clientes_incluir']) && <Button variant="ghost" onClick={() => navigate('/clientes?novo=1')}>Nova cliente</Button>}
      </div>
      <section className="stats">
        {appointments && <>
          <Stat label="Agendamentos hoje" value={appointments.filter(a => a.status !== 'cancelado').length} />
          <Stat label="Clientes atendidas hoje" value={appointments.filter(a => a.status === 'concluido').length} />
          <Stat label="Cancelamentos no mês" value={lost.filter(a => a.status === 'cancelado').length} />
          <Stat label="Faltas no mês" value={lost.filter(a => a.status === 'nao_compareceu').length} />
        </>}
      </section>
      {upcoming && <section className="card">
        <h2>Próximos atendimentos</h2>
        {upcoming.length === 0 ? <p className="muted">Nenhum atendimento pendente para hoje.</p>
          : <ul className="list">{upcoming.map(a => <li key={a.id}><time>{time(a.starts_at)}</time><span>{a.clients?.name}<small>{a.professionals?.name}</small></span></li>)}</ul>}
      </section>}
      {low.length > 0 && <section className="card">
        <h2>Repor estoque</h2>
        <ul className="list">{low.map(p => <li key={p.id} className="line"><span>{p.name}</span><b>{Number(p.quantity).toLocaleString('pt-BR')}</b></li>)}</ul>
      </section>}
      {birthdays && <section className="card">
        <h2>Aniversariantes</h2>
        {birthdays.length === 0 ? <p className="muted">Ninguém faz aniversário hoje.</p>
          : <ul className="list">{birthdays.map(c => {
            const link = messageLink('aniversario', c.phone, messages, { client: c.name, salon: workspace.salon })
            return <li key={c.id} className="line"><span>{c.name}<small>{c.phone}</small></span>
              {link && <a className="btn ghost" href={link} target="_blank" rel="noreferrer">Dar parabéns</a>}</li>
          })}</ul>}
      </section>}
    </>
  )
}
