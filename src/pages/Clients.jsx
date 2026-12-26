import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, takeParam, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, date, fromISO, METHODS, STATUS } from '../lib/format'
import { Button, Check, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import { whatsapp } from '../lib/whatsapp'
import Sheet from '../components/Sheet'
import { Photo, uploadPhoto } from '../components/Photo'

const plain = s => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export default function Clients() {
  const { workspace, can } = useApp()
  const salon = workspace.salon.id
  const { data, error, reload } = useLoad(async () => {
    const since = new Date(Date.now() - 180 * 864e5).toISOString()
    const [clients, visits] = await Promise.all([
      q(supabase.from('clients').select('*').eq('salon_id', salon).order('name').limit(1000)),
      q(supabase.from('appointments').select('client_id').eq('salon_id', salon).eq('status', 'concluido').gte('starts_at', since)),
    ])
    const count = {}
    visits.forEach(v => { count[v.client_id] = (count[v.client_id] || 0) + 1 })
    return { clients, frequent: new Set(Object.keys(count).filter(id => count[id] >= 4)) }
  }, [salon])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(() => (takeParam('novo') && can(['clientes_incluir']) ? {} : null))
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />

  const digits = search.replace(/\D/g, '')
  const list = data.clients.filter(c =>
    (filter === 'archived' ? !c.active : c.active) && (filter !== 'vip' || c.is_vip) && (filter !== 'freq' || data.frequent.has(c.id))
    && (!search || plain(c.name).includes(plain(search)) || (digits.length > 2 && (c.phone || '').replace(/\D/g, '').includes(digits))))

  return (
    <>
      <Header title="Clientes" action="Nova" onAction={can(['clientes_incluir']) ? () => setOpen({}) : null} />
      <input className="search" type="search" placeholder="Buscar por nome ou telefone" aria-label="Buscar cliente" value={search} onChange={e => setSearch(e.target.value)} />
      <Chips value={filter} onChange={setFilter} options={[['all', 'Todas'], ['vip', 'VIP'], ['freq', 'Frequentes'], ['archived', 'Arquivadas']]} />
      {list.length === 0 ? <Empty>Nenhuma cliente encontrada.</Empty> : <div className="card menu">{list.map(c => (
        <button key={c.id} className="rowbtn" onClick={() => setOpen(c)}>
          <i className="avatar">{c.name[0]}</i><span>{c.name}<small>{c.phone}</small></span>{c.is_vip && <em>VIP</em>}
        </button>))}</div>}
      {open && <ClientSheet client={open} onClose={() => { setOpen(null); reload() }} />}
    </>
  )
}

function ClientSheet({ client, onClose }) {
  const [current, setCurrent] = useState(client)
  const [tab, setTab] = useState('data')
  return (
    <Sheet title={current.name || 'Nova cliente'} onClose={onClose}>
      {current.id && <Chips value={tab} onChange={setTab} options={[['data', 'Cadastro'], ['history', 'Histórico'], ['photos', 'Fotos']]} />}
      {tab === 'data' && <ClientForm client={current} onSaved={setCurrent} onClose={onClose} />}
      {tab === 'history' && <History client={current} />}
      {tab === 'photos' && <Photos client={current} />}
    </Sheet>
  )
}

export function ClientForm({ client, onSaved, onClose }) {
  const { workspace, can } = useApp()
  const salon = workspace.salon.id
  const editable = can([client.id ? 'clientes_alterar' : 'clientes_incluir'])
  const [busy, run] = useAction()

  function save(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    const text = k => f.get(k)?.trim() || null
    const row = { salon_id: salon, name: f.get('name').trim(), phone: text('phone'), email: text('email'),
      birth_date: text('birth_date'), preferences: text('preferences'), notes: text('notes'), is_vip: f.get('is_vip') === 'on' }
    run(async () => {
      if (row.name.length < 2) throw new Error('Informe o nome.')
      onSaved(await q(client.id ? supabase.from('clients').update(row).eq('id', client.id).select().single()
        : supabase.from('clients').insert(row).select().single()))
    }, 'Cliente salva.')
  }
  const toggle = () => run(async () => { await q(supabase.from('clients').update({ active: !client.active }).eq('id', client.id).select().single()); onClose() }, client.active ? 'Cliente arquivada.' : 'Cliente reativada.')
  const remove = () => confirm('Excluir definitivamente? Clientes com histórico só podem ser arquivadas.') && run(async () => {
    await q(supabase.from('clients').delete().eq('id', client.id)); onClose()
  }, 'Cliente excluída.')

  return (
    <form onSubmit={save}>
      <Field label="Nome" name="name" defaultValue={client.name} required />
      <Field label="Telefone / WhatsApp" name="phone" type="tel" defaultValue={client.phone || ''} />
      {whatsapp(client.phone) && <a className="btn ghost" href={whatsapp(client.phone)} target="_blank" rel="noreferrer">Abrir WhatsApp</a>}
      <Field label="E-mail" name="email" type="email" defaultValue={client.email || ''} />
      <Field label="Nascimento" name="birth_date" type="date" defaultValue={client.birth_date || ''} />
      <Field label="Preferências" name="preferences" defaultValue={client.preferences || ''} multiline />
      <Field label="Observações" name="notes" defaultValue={client.notes || ''} multiline />
      <Check label="Cliente VIP" name="is_vip" defaultChecked={client.is_vip} />
      {editable && <Button loading={busy}>Salvar</Button>}
      {client.id && onClose && can(['clientes_alterar']) && <button type="button" className="link" onClick={toggle}>{client.active ? 'Arquivar' : 'Reativar'}</button>}
      {client.id && onClose && can(['clientes_excluir']) && <button type="button" className="link danger" onClick={remove}>Excluir</button>}
    </form>
  )
}

function History({ client }) {
  const { can } = useApp()
  const { data, error, reload } = useLoad(async () => {
    const appointments = await q(supabase.from('appointments').select('id, starts_at, status, total, notes, professionals(name), appointment_services(services(name))')
      .eq('client_id', client.id).order('starts_at', { ascending: false }))
    const payments = appointments.length && can(['financeiro', 'agenda', 'agenda_propria'])
      ? await q(supabase.from('payments').select('*').in('appointment_id', appointments.map(a => a.id))) : []
    return { appointments, payments }
  }, [client.id])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const count = s => data.appointments.filter(a => a.status === s).length
  return (
    <div className="stack">
      <p>{count('concluido')} atendimentos · {count('nao_compareceu')} faltas · {count('cancelado')} cancelamentos</p>
      {data.appointments.length === 0 && <p className="muted">Sem atendimentos registrados.</p>}
      {data.appointments.map(a => <div key={a.id} className="history">
        <b>{date(a.starts_at)} · {STATUS[a.status]}</b>
        <span>{a.appointment_services.map(s => s.services?.name).join(', ')}</span>
        <small>{a.professionals?.name} · {brl(a.total)}</small>
        {data.payments.filter(p => p.appointment_id === a.id).map(p => <small key={p.id}>Pago {brl(p.amount)} ({METHODS[p.method]}){p.is_deposit ? ' · sinal' : ''}</small>)}
        {a.notes && <small>{a.notes}</small>}
      </div>)}
    </div>
  )
}

function Photos({ client }) {
  const { workspace, can } = useApp()
  const salon = workspace.salon.id
  const [busy, run] = useAction()
  const { data, error, reload } = useLoad(() => q(supabase.from('client_photos').select('*').eq('client_id', client.id).order('created_at', { ascending: false })), [client.id])
  if (!can(['clientes'])) return <p className="muted">Você não tem acesso às fotos.</p>
  if (error) return <Failed error={error} retry={reload} />

  function add(e) {
    e.preventDefault()
    const form = e.target, f = new FormData(form)
    run(async () => {
      const path = await uploadPhoto(salon, f.get('file'))
      await q(supabase.from('client_photos').insert({ salon_id: salon, client_id: client.id, kind: f.get('kind'), path, consent: f.get('consent') === 'on' }))
      form.reset(); reload()
    }, 'Foto adicionada.')
  }
  const remove = p => confirm('Excluir esta foto?') && run(async () => {
    await q(supabase.storage.from('photos').remove([p.path]))
    await q(supabase.from('client_photos').delete().eq('id', p.id)); reload()
  }, 'Foto excluída.')

  return (
    <div className="stack">
      <div className="gallery">{data?.map(p => <figure key={p.id}><Photo path={p.path} name={p.kind} className="shot" />
        <figcaption>{p.kind === 'antes' ? 'Antes' : 'Depois'} · {date(p.created_at)}
          {can(['clientes_excluir']) && <button className="link danger" onClick={() => remove(p)}>Excluir</button>}</figcaption></figure>)}</div>
      {can(['clientes_incluir', 'clientes_alterar']) && <form onSubmit={add}>
        <Select label="Momento" name="kind"><option value="antes">Antes</option><option value="depois">Depois</option></Select>
        <Field label="Foto" name="file" type="file" accept="image/png,image/jpeg,image/webp" required />
        <Check label="A cliente autorizou o registro desta foto" name="consent" required />
        <Button loading={busy}>Adicionar foto</Button>
      </form>}
    </div>
  )
}
