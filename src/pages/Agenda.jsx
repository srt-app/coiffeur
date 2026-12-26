import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, takeParam, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { addDays, brl, date, fromISO, INACTIVE, isoDate, METHODS, number, STATUS, time } from '../lib/format'
import { Button, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'
import AppointmentForm from '../components/AppointmentForm'
import { messageLink, whatsapp } from '../lib/whatsapp'

function range(view, day) {
  const d = fromISO(day)
  if (view === 'day') return [d, addDays(d, 1)]
  if (view === 'week') { const start = addDays(d, -d.getDay()); return [start, addDays(start, 7)] }
  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const start = addDays(first, -first.getDay())
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return [start, addDays(end, 7 - end.getDay())]
}
// "9h" ou "9h30", curto para caber no quadradinho
const shortTime = d => time(d).replace(/^0/, '').replace(':00', 'h').replace(':', 'h')

function MonthCell({ date: d, items, outside, onOpen }) {
  const names = a => (a.clients?.name || '').split(' ')
  return (
    <button className={`${outside ? 'off' : ''} ${isoDate(d) === isoDate(new Date()) ? 'today' : ''}`} onClick={onOpen}
      aria-label={`${date(d)}: ${items.length} agendamentos`}>
      <b>{d.getDate()}</b>
      {items.slice(0, 3).map(a => <span key={a.id}><time>{shortTime(a.starts_at)}</time> {names(a)[0]} <i>{names(a)[1]}</i></span>)}
      {items.length > 2 && <em className="more-sm">+{items.length - 2}</em>}
      {items.length > 3 && <em className="more-lg">+{items.length - 3}</em>}
    </button>
  )
}

function shift(view, day, n) {
  const d = fromISO(day)
  return isoDate(view === 'month' ? new Date(d.getFullYear(), d.getMonth() + n, 1) : addDays(d, n * (view === 'week' ? 7 : 1)))
}

export default function Agenda() {
  const { workspace, can } = useApp()
  const salon = workspace.salon.id
  const [view, setView] = useState('month')
  const [day, setDay] = useState(isoDate(new Date()))
  const [pro, setPro] = useState('all')
  const [form, setForm] = useState(() => (takeParam('novo') && can(['agenda_incluir']) ? {} : null))
  const [selected, setSelected] = useState(null)
  const [blocking, setBlocking] = useState(false)
  const [from, to] = range(view, day)

  const { data, error, reload } = useLoad(async () => {
    const [professionals, appointments, blocks] = await Promise.all([
      q(supabase.from('professionals').select('id, name, active').eq('salon_id', salon).order('name')),
      q(supabase.from('appointments').select('*, clients(name, phone), professionals(name), appointment_services(service_id, price, duration_min, services(name))')
        .eq('salon_id', salon).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()).order('starts_at')),
      q(supabase.from('schedule_blocks').select('*, professionals(name)').eq('salon_id', salon).lt('starts_at', to.toISOString()).gt('ends_at', from.toISOString()).order('starts_at')),
    ])
    return { professionals, appointments, blocks }
  }, [salon, view, day])

  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const mine = r => pro === 'all' || r.professional_id === pro
  const appointments = data.appointments.filter(mine), blocks = data.blocks.filter(mine)
  const onDay = d => r => new Date(r.starts_at) < addDays(d, 1) && new Date(r.ends_at) > d
  const open = appointments.find(a => a.id === selected)
  const title = view === 'month' ? fromISO(day).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    : view === 'week' ? `${date(from)} a ${date(addDays(to, -1))}`
    : fromISO(day).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  const list = d => {
    const items = [...appointments.filter(onDay(d)), ...blocks.filter(onDay(d)).map(b => ({ ...b, block: true }))]
      .sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at))
    return items.map(a => a.block
      ? <div key={a.id} className="slot blocked"><time>{time(a.starts_at)}<small>{time(a.ends_at)}</small></time>
          <span>{a.reason || 'Horário bloqueado'}<small>{a.professionals?.name}</small></span>
          {can(['agenda_alterar']) && <button className="link danger" onClick={async () => { if (confirm('Liberar este período?')) { const { error } = await supabase.from('schedule_blocks').delete().eq('id', a.id); if (error) alert('Não foi possível liberar o período.'); reload() } }}>Liberar</button>}</div>
      : <button key={a.id} className={`slot ${a.status}`} onClick={() => setSelected(a.id)}>
          <time>{time(a.starts_at)}<small>{time(a.ends_at)}</small></time>
          <span>{a.clients?.name}<small>{a.appointment_services.map(s => s.services?.name).join(', ')}</small>
            <small>{a.professionals?.name} · {STATUS[a.status]}</small></span>
        </button>)
  }

  return (
    <>
      <Header title="Agenda" action="Agendar" onAction={can(['agenda_incluir']) ? () => setForm({}) : null} />
      <Chips value={view} onChange={setView} options={[['month', 'Mês'], ['week', 'Semana'], ['day', 'Dia']]} />
      <div className="datenav">
        <button className="link" aria-label="Anterior" onClick={() => setDay(shift(view, day, -1))}>‹</button>
        <label><strong>{title}</strong><input type="date" aria-label="Escolher data" value={day} onChange={e => e.target.value && setDay(e.target.value)} /></label>
        <button className="link" aria-label="Próximo" onClick={() => setDay(shift(view, day, 1))}>›</button>
      </div>
      {data.professionals.length > 1 && <Chips value={pro} onChange={setPro} options={[['all', 'Todo o salão'], ...data.professionals.filter(p => p.active).map(p => [p.id, p.name])]} />}
      {data.professionals.length === 0 && <Empty>Cadastre uma profissional (Mais › Profissionais) antes de agendar.</Empty>}

      {view === 'day' && (list(from).length ? <div className="timeline">{list(from)}</div> : <Empty>Dia livre.</Empty>)}
      {view === 'week' && Array.from({ length: 7 }, (_, i) => addDays(from, i)).map(d => <section key={+d}>
        <button className="link dayhead" onClick={() => { setDay(isoDate(d)); setView('day') }}>{d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</button>
        <div className="timeline">{list(d)}</div></section>)}
      {view === 'month' && <div className="card month">
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => <strong key={d}>{d}</strong>)}
        {Array.from({ length: Math.round((to - from) / 864e5) }, (_, i) => addDays(from, i)).map(d =>
          <MonthCell key={+d} date={d} outside={d.getMonth() !== fromISO(day).getMonth()}
            items={appointments.filter(onDay(d)).filter(a => !INACTIVE.includes(a.status))}
            onOpen={() => { setDay(isoDate(d)); setView('day') }} />)}
      </div>}
      {can(['agenda_alterar']) && <button className="link" onClick={() => setBlocking(true)}>Bloquear horário</button>}

      {open && !form && <Details a={open} onClose={() => setSelected(null)} onEdit={() => setForm(open)} onChange={reload} />}
      {form && <AppointmentForm appointment={form.id ? form : null} day={day} professionals={data.professionals}
        onClose={() => setForm(null)} onDone={(d, id) => { setForm(null); setSelected(id); setDay(d); setView('day'); reload() }} />}
      {blocking && <BlockForm day={day} professionals={data.professionals} onClose={() => setBlocking(false)} onDone={() => { setBlocking(false); reload() }} />}
    </>
  )
}

function Details({ a, onClose, onEdit, onChange }) {
  const { workspace, can } = useApp()
  const info = workspace.salon
  const change = can(['agenda_alterar']), cancel = can(['agenda_cancelar'])
  const salon = info.id
  const [busy, run] = useAction()
  const settings = useLoad(() => q(supabase.from('salon_settings').select('*').eq('salon_id', salon).maybeSingle()), [salon])
  const payments = useLoad(() => q(supabase.from('payments').select('*').eq('appointment_id', a.id)), [a.id])
  const paid = payments.data?.filter(p => p.status === 'pago').reduce((t, p) => t + Number(p.amount), 0) || 0
  const balance = Math.max(Math.round((a.total - paid) * 100) / 100, 0)
  const setStatus = status => {
    if (INACTIVE.includes(status) && !confirm(`Marcar como "${STATUS[status]}"?`)) return
    run(async () => { await q(supabase.from('appointments').update({ status }).eq('id', a.id).select().single()); onChange() }, 'Status atualizado.')
  }
  function pay(e) {
    e.preventDefault()
    const form = e.target, f = new FormData(form), amount = number(f.get('amount'))
    run(async () => {
      if (!(amount > 0) || amount > balance) throw new Error(`Informe um valor entre R$ 0,01 e ${brl(balance)}.`)
      await q(supabase.from('payments').insert({ salon_id: salon, appointment_id: a.id, amount, method: f.get('method'), paid_at: new Date().toISOString(), description: 'Atendimento' }))
      form.reset(); payments.reload()
    }, 'Pagamento registrado.')
  }
  const link = whatsapp(a.clients?.phone)

  return (
    <Sheet title={a.clients?.name || 'Atendimento'} onClose={onClose}>
      <div className="stack">
        <p>{date(a.starts_at)} · {time(a.starts_at)} às {time(a.ends_at)}<br />{a.professionals?.name}</p>
        <p className="muted">{a.appointment_services.map(s => s.services?.name).join(', ')}</p>
        {a.notes && <p className="muted">{a.notes}</p>}
        <Select label="Status" value={a.status} disabled={busy || !change} onChange={e => setStatus(e.target.value)}>
          {Object.entries(STATUS).filter(([k]) => k === a.status || cancel || !INACTIVE.includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <p className="total"><span>Total {brl(a.total)} · Pago {brl(paid)}</span><strong>{balance ? `Falta ${brl(balance)}` : 'Quitado'}</strong></p>
        {can(['agenda_incluir', 'agenda_alterar', 'financeiro']) && balance > 0 && !INACTIVE.includes(a.status) && payments.data && <form onSubmit={pay} key={balance}>
          <div className="two"><Field label="Valor (R$)" name="amount" inputMode="decimal" defaultValue={String(balance).replace('.', ',')} />
            <Select label="Forma" name="method">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
          <Button loading={busy}>Registrar pagamento</Button>
        </form>}
        {change && <Button variant="ghost" onClick={onEdit}>Editar ou reagendar</Button>}
        {link && !INACTIVE.includes(a.status) && a.status !== 'concluido' && settings.data !== null && [['confirmacao', 'Enviar confirmação'], ['lembrete', 'Enviar lembrete']].map(([kind, label]) =>
          <a key={kind} className="btn ghost" target="_blank" rel="noreferrer" href={messageLink(kind, a.clients.phone, settings.data.messages, { client: a.clients.name, salon: info, appointment: a })}>{label}</a>)}
        {link && <a className="link" href={link} target="_blank" rel="noreferrer">Abrir conversa no WhatsApp</a>}
        {cancel && a.status !== 'cancelado' && <button className="link danger" onClick={() => setStatus('cancelado')}>Cancelar agendamento</button>}
      </div>
    </Sheet>
  )
}

function BlockForm({ day, professionals, onClose, onDone }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const starts = new Date(`${f.day}T${f.from}`), ends = new Date(`${f.day}T${f.to}`)
    run(async () => {
      if (ends <= starts) throw new Error('O fim deve ser depois do início.')
      await q(supabase.from('schedule_blocks').insert({ salon_id: salon, professional_id: f.pro, kind: f.kind, reason: f.reason.trim() || null, starts_at: starts.toISOString(), ends_at: ends.toISOString() }))
      onDone()
    }, 'Horário bloqueado.')
  }
  return (
    <Sheet title="Bloquear horário" onClose={onClose}>
      <form onSubmit={save}>
        <Select label="Profissional" name="pro" required>{professionals.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select label="Tipo" name="kind"><option value="intervalo">Intervalo</option><option value="bloqueio">Bloqueio</option><option value="folga">Folga</option></Select>
        <Field label="Data" name="day" type="date" defaultValue={day} required />
        <div className="two"><Field label="Das" name="from" type="time" required /><Field label="Até" name="to" type="time" required /></div>
        <Field label="Motivo (opcional)" name="reason" />
        <Button loading={busy}>Bloquear</Button>
      </form>
    </Sheet>
  )
}
