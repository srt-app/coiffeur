import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { date } from '../lib/format'
import { Button, Check, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'
import { Photo, uploadPhoto } from '../components/Photo'

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export default function Professionals() {
  const salon = useApp().workspace.salon.id
  const { data, error, reload } = useLoad(async () => {
    const [professionals, services, links, schedules] = await Promise.all([
      q(supabase.from('professionals').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('services').select('id, name').eq('salon_id', salon).eq('active', true).order('name')),
      q(supabase.from('professional_services').select('*').eq('salon_id', salon)),
      q(supabase.from('professional_schedules').select('*').eq('salon_id', salon)),
    ])
    return { professionals, services, links, schedules }
  }, [salon])
  const [editing, setEditing] = useState(null)
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />

  return (
    <>
      <Header title="Profissionais" action="Nova" onAction={() => setEditing({})} />
      {data.professionals.length === 0 ? <Empty>Cadastre a primeira profissional para liberar a agenda.</Empty> :
        <div className="card menu">{data.professionals.map(p => (
          <button key={p.id} className={`rowbtn ${p.active ? '' : 'off'}`} onClick={() => setEditing(p)}>
            <Photo path={p.photo_path} name={p.name} />
            <span>{p.name}<small>{p.specialties.join(', ') || p.phone}{p.active ? '' : ' · Inativa'}</small></span>
          </button>))}</div>}
      {editing && <ProfessionalForm pro={editing} data={data} onClose={() => { setEditing(null); reload() }} />}
    </>
  )
}

function ProfessionalForm({ pro, data, onClose }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const [id, setId] = useState(pro.id)
  const [services, setServices] = useState(() => data.links.filter(l => l.professional_id === pro.id).map(l => l.service_id))
  const [week, setWeek] = useState(() => DAYS.map((_, weekday) => {
    const rows = data.schedules.filter(s => s.professional_id === pro.id && s.weekday === weekday).sort((a, b) => a.starts.localeCompare(b.starts))
    return pro.id ? rows.map(r => ({ starts: r.starts.slice(0, 5), ends: r.ends.slice(0, 5) }))
      : weekday === 0 ? [] : [{ starts: '09:00', ends: '18:00' }]
  }))
  const setDay = (d, rows) => setWeek(w => w.map((r, i) => (i === d ? rows : r)))
  const edit = (d, i, key, value) => setDay(d, week[d].map((r, n) => (n === i ? { ...r, [key]: value } : r)))

  function save(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    const row = { salon_id: salon, name: f.get('name').trim(), phone: f.get('phone') || null, email: f.get('email') || null,
      specialties: f.get('specialties').split(',').map(s => s.trim()).filter(Boolean), active: f.get('active') === 'on' }
    run(async () => {
      if (!row.name) throw new Error('Informe o nome.')
      const hours = week.flatMap((rows, weekday) => rows.map(r => ({ salon_id: salon, weekday, ...r })))
      if (hours.some(h => !h.starts || !h.ends || h.ends <= h.starts)) throw new Error('Confira os horários: o fim deve ser depois do início.')
      const file = f.get('photo')
      if (file?.size) row.photo_path = await uploadPhoto(salon, file)
      const saved = await q(id ? supabase.from('professionals').update(row).eq('id', id).select().single()
        : supabase.from('professionals').insert(row).select().single())
      setId(saved.id)
      await q(supabase.from('professional_services').delete().eq('professional_id', saved.id))
      if (services.length) await q(supabase.from('professional_services').insert(services.map(service_id => ({ salon_id: salon, professional_id: saved.id, service_id }))))
      await q(supabase.from('professional_schedules').delete().eq('professional_id', saved.id))
      if (hours.length) await q(supabase.from('professional_schedules').insert(hours.map(h => ({ ...h, professional_id: saved.id }))))
      onClose()
    }, 'Profissional salva.')
  }

  return (
    <Sheet title={id ? pro.name || 'Profissional' : 'Nova profissional'} onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Nome" name="name" defaultValue={pro.name} required />
        <Field label="Telefone" name="phone" type="tel" defaultValue={pro.phone || ''} />
        <Field label="E-mail" name="email" type="email" defaultValue={pro.email || ''} />
        <Field label="Especialidades (separe por vírgula)" name="specialties" defaultValue={pro.specialties?.join(', ')} />
        <Field label="Foto" name="photo" type="file" accept="image/png,image/jpeg,image/webp" />
        <fieldset><legend>Serviços que realiza</legend>
          <p className="muted small">Sem nenhum marcado, ela pode ser agendada para qualquer serviço.</p>
          {data.services.map(s => <Check key={s.id} label={s.name} checked={services.includes(s.id)}
            onChange={e => setServices(v => e.target.checked ? [...v, s.id] : v.filter(x => x !== s.id))} />)}
        </fieldset>
        <fieldset><legend>Horários de atendimento</legend>
          <p className="muted small">Para intervalo de almoço, use dois períodos no mesmo dia.</p>
          {week.map((rows, d) => <div key={d} className="day">
            <Check label={DAYS[d]} checked={rows.length > 0} onChange={e => setDay(d, e.target.checked ? [{ starts: '09:00', ends: '18:00' }] : [])} />
            {rows.map((r, i) => <div key={i} className="two">
              <input type="time" aria-label={`${DAYS[d]} início`} value={r.starts} onChange={e => edit(d, i, 'starts', e.target.value)} />
              <input type="time" aria-label={`${DAYS[d]} fim`} value={r.ends} onChange={e => edit(d, i, 'ends', e.target.value)} />
            </div>)}
            {rows.length === 1 && <button type="button" className="link" onClick={() => setDay(d, [...rows, { starts: '13:00', ends: '18:00' }])}>+ período</button>}
            {rows.length > 1 && <button type="button" className="link" onClick={() => setDay(d, rows.slice(0, -1))}>Remover período</button>}
          </div>)}
        </fieldset>
        <Check label="Ativa" name="active" defaultChecked={pro.active ?? true} />
        <Button loading={busy}>Salvar</Button>
      </form>
      {id && <Blocks professional={id} />}
    </Sheet>
  )
}

const KINDS = { folga: 'Folga', ferias: 'Férias', intervalo: 'Intervalo', bloqueio: 'Bloqueio' }

function Blocks({ professional }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const { data, reload } = useLoad(() => q(supabase.from('schedule_blocks').select('*').eq('professional_id', professional)
    .gte('ends_at', new Date().toISOString()).order('starts_at')), [professional])

  function add(e) {
    e.preventDefault()
    const form = e.target, f = Object.fromEntries(new FormData(form))
    const starts = new Date(`${f.from}T00:00`), ends = new Date(`${f.to}T23:59`)
    run(async () => {
      if (ends <= starts) throw new Error('A data final deve ser igual ou depois da inicial.')
      await q(supabase.from('schedule_blocks').insert({ salon_id: salon, professional_id: professional, kind: f.kind, starts_at: starts.toISOString(), ends_at: ends.toISOString() }))
      form.reset(); reload()
    }, 'Período bloqueado.')
  }
  return (
    <form onSubmit={add} className="section">
      <h2>Folgas e férias</h2>
      {data?.map(b => <div key={b.id} className="line"><span>{KINDS[b.kind]}: {date(b.starts_at)}{date(b.starts_at) !== date(b.ends_at) && ` a ${date(b.ends_at)}`}</span>
        <button type="button" className="link danger" onClick={() => run(async () => { await q(supabase.from('schedule_blocks').delete().eq('id', b.id)); reload() }, 'Removido.')}>Remover</button></div>)}
      <Select label="Tipo" name="kind"><option value="folga">Folga</option><option value="ferias">Férias</option></Select>
      <div className="two"><Field label="De" name="from" type="date" required /><Field label="Até" name="to" type="date" required /></div>
      <Button variant="ghost" loading={busy}>Adicionar</Button>
    </form>
  )
}
