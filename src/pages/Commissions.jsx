import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, date, METHODS, number } from '../lib/format'
import { Button, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

const sum = rows => rows.reduce((t, r) => t + Number(r.amount), 0)

export default function Commissions() {
  const salon = useApp().workspace.salon.id
  const [open, setOpen] = useState(null)
  const { data, error, reload } = useLoad(async () => {
    const [professionals, services, rules, commissions] = await Promise.all([
      q(supabase.from('professionals').select('id, name').eq('salon_id', salon).order('name')),
      q(supabase.from('services').select('id, name').eq('salon_id', salon).eq('active', true).order('name')),
      q(supabase.from('commission_rules').select('*').eq('salon_id', salon)),
      q(supabase.from('commissions').select('*').eq('salon_id', salon).order('created_at', { ascending: false }).limit(1000)),
    ])
    return { professionals, services, rules, commissions }
  }, [salon])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const of = id => data.commissions.filter(c => c.professional_id === id)
  const current = data.professionals.find(p => p.id === open)
  return (
    <>
      <Header title="Comissões" />
      {data.professionals.length === 0 ? <Empty>Cadastre as profissionais primeiro.</Empty> : <div className="card menu">{data.professionals.map(p => (
        <button key={p.id} className="rowbtn" onClick={() => setOpen(p.id)}>
          <span>{p.name}<small>Já pago: {brl(sum(of(p.id).filter(c => c.paid_at)))}</small></span>
          <b>{brl(sum(of(p.id).filter(c => !c.paid_at)))}</b>
        </button>))}</div>}
      <p className="muted small">O valor à direita está pendente. A comissão é calculada quando o atendimento é marcado como Concluído, depois de a regra ser definida.</p>
      {current && <Detail pro={current} data={data} history={of(current.id)} onClose={() => setOpen(null)} reload={reload} />}
    </>
  )
}

function Detail({ pro, data, history, onClose, reload }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const pending = sum(history.filter(c => !c.paid_at))
  const rule = (scope, service) => data.rules.find(r => r.professional_id === pro.id && r.scope === scope && r.service_id === service && !r.product_id)

  function pay(e) {
    e.preventDefault()
    const method = new FormData(e.target).get('method')
    if (confirm(`Registrar pagamento de ${brl(pending)} a ${pro.name}?`))
      run(async () => { await q(supabase.rpc('pay_commissions', { s: salon, p_professional: pro.id, p_method: method })); reload() }, 'Comissão paga.')
  }
  function save(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    run(async () => {
      const targets = [['servico', null, 'base'], ['produto', null, 'prod'], ...data.services.map(s => ['servico', s.id, s.id])]
      for (const [scope, service_id, key] of targets) {
        const text = f.get(`v-${key}`).trim(), kind = f.get(`k-${key}`), old = rule(scope, service_id)
        if (!text) { if (old) await q(supabase.from('commission_rules').delete().eq('id', old.id)); continue }
        const value = number(text)
        if (!(value >= 0) || (kind === 'percentual' && value > 100)) throw new Error('Confira os valores de comissão.')
        const row = { salon_id: salon, professional_id: pro.id, scope, service_id, kind, value }
        await q(old ? supabase.from('commission_rules').update(row).eq('id', old.id) : supabase.from('commission_rules').insert(row))
      }
      reload()
    }, 'Regras salvas.')
  }
  const input = (label, key, r) => (
    <div className="two" key={key}>
      <Field label={label} name={`v-${key}`} inputMode="decimal" defaultValue={r ? String(r.value).replace('.', ',') : ''} />
      <Select label="Tipo" name={`k-${key}`} defaultValue={r?.kind || 'percentual'}><option value="percentual">%</option><option value="fixo">R$ fixo</option></Select>
    </div>
  )

  return (
    <Sheet title={pro.name} onClose={onClose}>
      <p className="total"><span>Pendente</span><strong>{brl(pending)}</strong></p>
      {pending > 0 && <form onSubmit={pay}>
        <Select label="Forma" name="method">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Button loading={busy}>Pagar comissão</Button></form>}
      <form onSubmit={save} className="section">
        <h2>Regras</h2>
        {input('Serviços (padrão)', 'base', rule('servico', null))}
        {input('Venda de produtos', 'prod', rule('produto', null))}
        <details><summary>Valor diferente por serviço</summary><div className="stack">
          {data.services.map(s => input(s.name, s.id, rule('servico', s.id)))}</div></details>
        <Button variant="ghost" loading={busy}>Salvar regras</Button>
      </form>
      <div className="section"><h2>Histórico</h2>
        {history.length === 0 && <p className="muted">Nenhuma comissão ainda.</p>}
        {history.map(c => <div key={c.id} className="line"><span>{c.appointment_id ? 'Atendimento' : 'Venda'}<small>{date(c.created_at)} · {c.paid_at ? `paga em ${date(c.paid_at)}` : 'pendente'}</small></span><b>{brl(c.amount)}</b></div>)}
      </div>
    </Sheet>
  )
}
