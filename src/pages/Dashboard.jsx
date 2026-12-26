import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { brl, errorText, isoDate, time } from '../lib/format'
import { Button, Splash } from '../components/ui'
import { navigate } from '../lib/router'

const sum = rows => rows.reduce((t, r) => t + Number(r.amount), 0)

async function load(salonId, can) {
  const now = new Date()
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const month = new Date(now.getFullYear(), now.getMonth(), 1)
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const q = async query => { const { data, error } = await query; if (error) throw error; return data }
  const agenda = can(['agenda', 'agenda_propria']), money = can(['financeiro'])

  const [appointments, lost, payments, expenses, birthdays] = await Promise.all([
    agenda ? q(supabase.from('appointments').select('id, starts_at, status, clients(name), professionals(name)')
      .eq('salon_id', salonId).gte('starts_at', day.toISOString()).lt('starts_at', nextDay.toISOString()).order('starts_at')) : null,
    agenda ? q(supabase.from('appointments').select('status').eq('salon_id', salonId).in('status', ['cancelado', 'nao_compareceu'])
      .gte('starts_at', month.toISOString()).lt('starts_at', nextMonth.toISOString())) : null,
    money ? q(supabase.from('payments').select('amount, paid_at').eq('salon_id', salonId).eq('status', 'pago')
      .gte('paid_at', month.toISOString()).lt('paid_at', nextMonth.toISOString())) : null,
    money ? q(supabase.from('expenses').select('amount').eq('salon_id', salonId)
      .gte('due_date', isoDate(month)).lt('due_date', isoDate(nextMonth))) : null,
    can(['clientes', 'agenda']) ? q(supabase.rpc('birthdays', { s: salonId, d: isoDate(now) })) : null,
  ])
  return { appointments, lost, payments, expenses, birthdays, dayStart: day }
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

  const { appointments, lost, payments, expenses, birthdays, dayStart } = data
  const upcoming = appointments?.filter(a => new Date(a.starts_at) >= new Date() && !['cancelado', 'nao_compareceu', 'concluido'].includes(a.status))

  return (
    <>
      <header>
        <p className="eyebrow">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{workspace.salon.name}</h1>
      </header>
      <div className="row">
        {can(['agenda', 'agenda_propria']) && <Button onClick={() => navigate('/agenda?novo=1')}>Novo agendamento</Button>}
        {can(['clientes', 'agenda']) && <Button variant="ghost" onClick={() => navigate('/clientes?novo=1')}>Nova cliente</Button>}
      </div>
      <section className="stats">
        {payments && <>
          <Stat label="Faturamento hoje" value={brl(sum(payments.filter(p => new Date(p.paid_at) >= dayStart)))} />
          <Stat label="Faturamento no mês" value={brl(sum(payments))} />
          <Stat label="Despesas no mês" value={brl(sum(expenses))} />
          <Stat label="Lucro estimado" value={brl(sum(payments) - sum(expenses))} />
        </>}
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
      {birthdays && <section className="card">
        <h2>Aniversariantes</h2>
        {birthdays.length === 0 ? <p className="muted">Ninguém faz aniversário hoje.</p>
          : <ul className="list">{birthdays.map(c => <li key={c.id}><span>{c.name}<small>{c.phone}</small></span></li>)}</ul>}
      </section>}
    </>
  )
}
