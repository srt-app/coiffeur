import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, date, fromISO, number } from '../lib/format'
import { fill, messageLink, whatsapp } from '../lib/whatsapp'
import { Button, Check, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

const Wa = ({ href, children }) => href ? <a className="btn ghost" href={href} target="_blank" rel="noreferrer">{children}</a> : null

export default function Marketing() {
  const [tab, setTab] = useState('birthdays')
  const Tab = { birthdays: Birthdays, loyalty: Loyalty, coupons: Coupons, campaigns: Campaigns }[tab]
  return (
    <>
      <Header title="Marketing" />
      <Chips value={tab} onChange={setTab} options={[['birthdays', 'Aniversários'], ['loyalty', 'Fidelidade'], ['coupons', 'Cupons'], ['campaigns', 'Promoções']]} />
      <Tab />
    </>
  )
}

function Birthdays() {
  const { salon } = useApp().workspace
  const { data, error, reload } = useLoad(async () => {
    const [clients, settings] = await Promise.all([
      q(supabase.from('clients').select('id, name, phone, birth_date').eq('salon_id', salon.id).eq('active', true)),
      q(supabase.from('salon_settings').select('*').eq('salon_id', salon.id).maybeSingle()),
    ])
    const month = new Date().getMonth() + 1
    return { messages: settings?.messages, list: clients.filter(c => c.birth_date && Number(c.birth_date.slice(5, 7)) === month).sort((a, b) => a.birth_date.slice(8).localeCompare(b.birth_date.slice(8))) }
  }, [salon.id])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  if (!data.list.length) return <Empty>Nenhuma aniversariante neste mês.</Empty>
  return <div className="card">{data.list.map(c => <div key={c.id} className="line">
    <span>{c.name}<small>Dia {c.birth_date.slice(8)}</small></span>
    <Wa href={messageLink('aniversario', c.phone, data.messages, { client: c.name, salon })}>Parabéns</Wa></div>)}</div>
}

function Loyalty() {
  const { salon } = useApp().workspace
  const [busy, run] = useAction()
  const { data, error, reload } = useLoad(async () => {
    const [program, cards] = await Promise.all([
      q(supabase.from('loyalty_programs').select('*').eq('salon_id', salon.id).maybeSingle()),
      q(supabase.rpc('loyalty_cards', { s: salon.id })),
    ])
    return { program, cards }
  }, [salon.id])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const { program, cards } = data
  function save(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    run(async () => {
      await q(supabase.from('loyalty_programs').upsert({ salon_id: salon.id, stamps_required: Number(f.get('stamps')), reward: f.get('reward').trim(), active: f.get('active') === 'on' }))
      reload()
    }, 'Programa salvo.')
  }
  const redeem = c => confirm(`Entregar o prêmio para ${c.name}?`) && run(async () => { await q(supabase.rpc('redeem_loyalty', { s: salon.id, p_client: c.client_id })); reload() }, 'Prêmio resgatado.')
  return (
    <>
      {program && cards.map(c => {
        const need = program.stamps_required, ready = c.stamps >= need
        const text = `Olá, ${c.name.split(' ')[0]}! Seu cartão fidelidade no ${salon.name}: ${Math.min(c.stamps, need)} de ${need} selos. ${ready ? `Você ganhou: ${program.reward}! 🎁` : `Faltam ${need - c.stamps} para ganhar: ${program.reward}.`}`
        return <section key={c.client_id} className="card loyalty">
          <div className="line"><span>{c.name}<small>{program.reward}</small></span><b>{c.stamps}/{need}</b></div>
          <div className="stamps">{Array.from({ length: need }, (_, i) => <i key={i} className={i < c.stamps ? 'on' : ''}>✦</i>)}</div>
          <div className="row">{ready && <Button disabled={busy} onClick={() => redeem(c)}>Resgatar</Button>}<Wa href={whatsapp(c.phone, text)}>Enviar cartão</Wa></div>
        </section>
      })}
      {!cards.length && <Empty>Os selos aparecem quando um atendimento é concluído, com o programa ativo.</Empty>}
      <form className="card" onSubmit={save}>
        <h2>Programa de fidelidade</h2>
        <Field label="Atendimentos para ganhar" name="stamps" type="number" min="2" max="30" defaultValue={program?.stamps_required || 10} required />
        <Field label="Prêmio" name="reward" defaultValue={program?.reward || ''} placeholder="Ex.: uma escova" required />
        <Check label="Programa ativo" name="active" defaultChecked={program?.active ?? true} />
        <Button loading={busy}>Salvar</Button>
      </form>
    </>
  )
}

// Lista + cadastro, usada por cupons e promoções
function useTable(table) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const state = useLoad(() => q(supabase.from(table).select('*').eq('salon_id', salon)), [salon])
  const save = (row, form) => run(async () => { await q(supabase.from(table).insert({ salon_id: salon, ...row })); form.reset(); state.reload() }, 'Salvo.')
  const change = (id, values) => run(async () => { await q(supabase.from(table).update(values).eq('id', id)); state.reload() }, 'Atualizado.')
  const remove = id => confirm('Excluir?') && run(async () => { await q(supabase.from(table).delete().eq('id', id)); state.reload() }, 'Excluído.')
  return { ...state, busy, run, save, change, remove }
}

function Coupons() {
  const t = useTable('coupons')
  if (t.error) return <Failed error={t.error} retry={t.reload} />
  if (!t.data) return <Splash />
  function add(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target)), value = number(f.value)
    if (!(value > 0) || (f.kind === 'percentual' && value > 100)) return t.run(async () => { throw new Error('Valor inválido.') })
    t.save({ code: f.code.trim().toUpperCase(), kind: f.kind, value, valid_until: f.valid_until || null }, e.target)
  }
  return (
    <>
      {t.data.length > 0 && <div className="card">{t.data.map(c => <div key={c.id} className={`line ${c.active ? '' : 'off'}`}>
        <span>{c.code}<small>{c.kind === 'percentual' ? `${c.value}%` : brl(c.value)}{c.valid_until ? ` · até ${date(fromISO(c.valid_until))}` : ''}</small></span>
        <button className="link" onClick={() => t.change(c.id, { active: !c.active })}>{c.active ? 'Pausar' : 'Ativar'}</button>
        <button className="link danger" onClick={() => t.remove(c.id)}>Excluir</button></div>)}</div>}
      <form className="card" onSubmit={add}>
        <h2>Novo cupom</h2>
        <Field label="Código" name="code" placeholder="BEMVINDA10" required />
        <div className="two"><Field label="Desconto" name="value" inputMode="decimal" required />
          <Select label="Tipo" name="kind"><option value="percentual">%</option><option value="fixo">R$</option></Select></div>
        <Field label="Válido até (opcional)" name="valid_until" type="date" />
        <Button loading={t.busy}>Criar cupom</Button>
      </form>
    </>
  )
}

function Campaigns() {
  const { salon } = useApp().workspace
  const t = useTable('campaigns')
  const [sending, setSending] = useState(null)
  const clients = useLoad(() => q(supabase.from('clients').select('id, name, phone').eq('salon_id', salon.id).eq('active', true).order('name')), [salon.id])
  if (t.error) return <Failed error={t.error} retry={t.reload} />
  if (!t.data) return <Splash />
  function add(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    t.save({ title: f.title.trim(), message: f.message.trim(), starts_on: f.starts_on || null, ends_on: f.ends_on || null }, e.target)
  }
  return (
    <>
      {[...t.data].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(c => <section key={c.id} className="card">
        <div className="line"><span>{c.title}<small>Criada em {date(c.created_at)}{c.ends_on ? ` · até ${date(fromISO(c.ends_on))}` : ''}</small></span>
          <button className="link danger" onClick={() => t.remove(c.id)}>Excluir</button></div>
        <p className="muted small">{c.message}</p>
        <Button variant="ghost" onClick={() => setSending(c)}>Enviar pelo WhatsApp</Button>
      </section>)}
      <form className="card" onSubmit={add}>
        <h2>Nova promoção</h2>
        <Field label="Título" name="title" required />
        <Field label="Mensagem (use {nome} e {salao})" name="message" multiline required />
        <div className="two"><Field label="Início" name="starts_on" type="date" /><Field label="Fim" name="ends_on" type="date" /></div>
        <Button loading={t.busy}>Salvar promoção</Button>
      </form>
      {sending && <Sheet title={sending.title} onClose={() => setSending(null)}>
        <p className="muted small">Toque em uma cliente de cada vez. O WhatsApp abre com o texto pronto.</p>
        {clients.data?.map(c => <div key={c.id} className="line"><span>{c.name}</span>
          <Wa href={whatsapp(c.phone, fill(sending.message || '', { nome: c.name.split(' ')[0], salao: salon.name }))}>Enviar</Wa></div>)}
      </Sheet>}
    </>
  )
}
