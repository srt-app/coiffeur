import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { addDays, brl, date, fromISO, isoDate, METHODS, number } from '../lib/format'
import { Button, Check, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

function range(period) {
  const n = new Date(), today = new Date(n.getFullYear(), n.getMonth(), n.getDate())
  if (period === 'day') return [today, addDays(today, 1)]
  if (period === 'week') { const start = addDays(today, -today.getDay()); return [start, addDays(start, 7)] }
  return [new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 1)]
}
const sum = rows => rows.reduce((t, r) => t + Number(r.amount), 0)
const Stat = ({ label, value }) => <div className="card stat"><span>{label}</span><strong>{value}</strong></div>

export default function Finance() {
  const salon = useApp().workspace.salon.id
  const [period, setPeriod] = useState('day')
  const [adding, setAdding] = useState(null)
  const [busy, run] = useAction()
  const { data, error, reload } = useLoad(async () => {
    const [from, to] = range(period)
    const [payments, expenses, open] = await Promise.all([
      q(supabase.from('payments').select('*, appointments(clients(name))').eq('salon_id', salon).eq('status', 'pago')
        .gte('paid_at', from.toISOString()).lt('paid_at', to.toISOString()).order('paid_at', { ascending: false })),
      q(supabase.from('expenses').select('*').eq('salon_id', salon).gte('due_date', isoDate(from)).lt('due_date', isoDate(to)).order('due_date')),
      q(supabase.from('expenses').select('*').eq('salon_id', salon).is('paid_at', null).order('due_date')),
    ])
    return { period, payments, expenses, open }
  }, [salon, period])

  if (error) return <Failed error={error} retry={reload} />
  const act = (task, message) => run(async () => { await q(task); reload() }, message)
  const remove = (table, id) => confirm('Excluir este lançamento?') && act(supabase.from(table).delete().eq('id', id), 'Excluído.')

  return (
    <>
      <Header title="Financeiro" />
      <Chips value={period} onChange={setPeriod} options={[['day', 'Hoje'], ['week', 'Semana'], ['month', 'Mês']]} />
      <div className="row">
        <Button onClick={() => setAdding('in')}>Nova entrada</Button>
        <Button variant="ghost" onClick={() => setAdding('out')}>Nova despesa</Button>
      </div>
      {data?.period !== period ? <Splash /> : <>
        <section className="stats">
          <Stat label="Faturamento" value={brl(sum(data.payments))} />
          <Stat label="Despesas" value={brl(sum(data.expenses))} />
          <Stat label="Lucro estimado" value={brl(sum(data.payments) - sum(data.expenses))} />
          <Stat label="A pagar (total)" value={brl(sum(data.open))} />
        </section>
        {data.payments.length > 0 && <section className="card"><h2>Por forma de pagamento</h2>
          {Object.entries(METHODS).map(([k, label]) => <div key={k} className="line"><span>{label}</span><b>{brl(sum(data.payments.filter(p => p.method === k)))}</b></div>)}
        </section>}
        {data.open.length > 0 && <section className="card"><h2>Contas a pagar</h2>
          {data.open.map(x => <div key={x.id} className="line"><span>{x.description}<small>vence {date(fromISO(x.due_date))} · {brl(x.amount)}</small></span>
            <button className="link" disabled={busy} onClick={() => act(supabase.from('expenses').update({ paid_at: new Date().toISOString() }).eq('id', x.id), 'Marcada como paga.')}>Pagar</button></div>)}
        </section>}
        <section className="card"><h2>Movimentações</h2>
          {!data.payments.length && !data.expenses.length && <p className="muted">Nada neste período.</p>}
          {data.payments.map(p => <div key={p.id} className="line"><span>{p.appointments?.clients?.name || p.description || 'Entrada'}<small>{date(p.paid_at)} · {METHODS[p.method]}{p.is_deposit ? ' · sinal' : ''}</small></span>
            <b className="in">+ {brl(p.amount)}</b><button className="link danger" onClick={() => remove('payments', p.id)}>Excluir</button></div>)}
          {data.expenses.map(x => <div key={x.id} className="line"><span>{x.description}<small>{date(fromISO(x.due_date))} · {x.paid_at ? 'paga' : 'pendente'}</small></span>
            <b className="out">− {brl(x.amount)}</b><button className="link danger" onClick={() => remove('expenses', x.id)}>Excluir</button></div>)}
        </section>
      </>}
      {adding && <Entry kind={adding} onClose={() => setAdding(null)} onDone={() => { setAdding(null); reload() }} />}
    </>
  )
}

function Entry({ kind, onClose, onDone }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const out = kind === 'out'
  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target)), amount = number(f.amount)
    run(async () => {
      if (!(amount > 0)) throw new Error('Informe um valor válido.')
      const base = { salon_id: salon, description: f.description.trim(), amount }
      await q(out
        ? supabase.from('expenses').insert({ ...base, due_date: f.due_date, method: f.method, paid_at: f.paid ? new Date().toISOString() : null })
        : supabase.from('payments').insert({ ...base, method: f.method, paid_at: new Date().toISOString() }))
      onDone()
    }, out ? 'Despesa registrada.' : 'Entrada registrada.')
  }
  return (
    <Sheet title={out ? 'Nova despesa' : 'Nova entrada'} onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Descrição" name="description" required />
        <Field label="Valor (R$)" name="amount" inputMode="decimal" required />
        <Select label="Forma" name="method">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        {out && <><Field label="Vencimento" name="due_date" type="date" defaultValue={isoDate(new Date())} required />
          <Check label="Já foi paga" name="paid" /></>}
        <Button loading={busy}>Salvar</Button>
      </form>
    </Sheet>
  )
}
