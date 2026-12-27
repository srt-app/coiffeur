import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, INACTIVE, isoDate, addDays, fromISO, METHODS, number, time } from '../lib/format'
import { freeSlots } from '../lib/slots'
import { Button, Check, Field, Select, Splash } from './ui'
import Sheet from './Sheet'
import { ClientForm } from '../pages/Clients'

export default function AppointmentForm({ appointment, day, professionals, onClose, onDone }) {
  const { workspace, can } = useApp()
  const salon = workspace.salon.id
  const [busy, run] = useAction()
  const a = appointment
  const [clientId, setClient] = useState(a?.client_id || '')
  const [newClient, setNewClient] = useState(false)
  const [pro, setPro] = useState(a?.professional_id || (professionals.length === 1 ? professionals[0].id : ''))
  const [services, setServices] = useState(() => a?.appointment_services.map(s => s.service_id) || [])
  const [when, setWhen] = useState(a ? isoDate(new Date(a.starts_at)) : day)
  const [hour, setHour] = useState(a ? time(a.starts_at) : '')
  const [discount, setDiscount] = useState(a?.discount ? String(a.discount) : '')
  const [deposit, setDeposit] = useState('')
  const [method, setMethod] = useState('pix')
  const [notes, setNotes] = useState(a?.notes || '')
  const [force, setForce] = useState(false)

  const base = useLoad(async () => {
    const [clients, catalog, links, coupons] = await Promise.all([

      q(supabase.from('clients').select('id, name, phone').eq('salon_id', salon).eq('active', true).order('name').limit(1000)),
      q(supabase.from('services').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('professional_services').select('*').eq('salon_id', salon)),
      q(supabase.from('coupons').select('*').eq('salon_id', salon).eq('active', true)),
    ])
    // quem não pode ler cupons recebe lista vazia pelo RLS
    return { clients, catalog, links, coupons: coupons.filter(c => !c.valid_until || c.valid_until >= isoDate(new Date())) }
  }, [salon])

  const availability = useLoad(async () => {
    if (!pro || !when) return { schedules: [], busy: [] }
    const from = fromISO(when).toISOString(), to = addDays(fromISO(when), 1).toISOString()
    const [schedules, appointments, blocks] = await Promise.all([
      q(supabase.from('professional_schedules').select('*').eq('professional_id', pro)),
      q(supabase.from('appointments').select('id, starts_at, ends_at, status').eq('professional_id', pro).gte('starts_at', addDays(fromISO(when), -1).toISOString()).lt('starts_at', to)),
      q(supabase.from('schedule_blocks').select('starts_at, ends_at').eq('professional_id', pro).lt('starts_at', to).gt('ends_at', from)),
    ])
    return { schedules, busy: [...appointments.filter(x => x.id !== a?.id && !INACTIVE.includes(x.status)), ...blocks] }
  }, [pro, when])

  if (!base.data) return <Sheet title="Agendamento" onClose={onClose}>{base.error ? <p>Não foi possível carregar.</p> : <Splash />}</Sheet>
  const { clients, catalog, links, coupons } = base.data

  const allowed = links.filter(l => l.professional_id === pro).map(l => l.service_id)
  const options = catalog.filter(s => services.includes(s.id) || (s.active && (!allowed.length || allowed.includes(s.id))))
  const booked = Object.fromEntries((a?.appointment_services || []).map(s => [s.service_id, s]))
  const chosen = catalog.filter(s => services.includes(s.id))
  const minutes = chosen.reduce((t, s) => t + (booked[s.id]?.duration_min ?? s.duration_min) + s.buffer_min, 0)
  const price = chosen.reduce((t, s) => t + Number(booked[s.id]?.price ?? s.price), 0)
  const slots = minutes && availability.data ? freeSlots(when, minutes, availability.data.schedules, availability.data.busy) : []

  function save(e) {
    e.preventDefault()
    run(async () => {
      if (!clientId) throw new Error('Escolha a cliente.')
      if (!pro) throw new Error('Escolha a profissional.')
      if (!services.length) throw new Error('Selecione ao menos um serviço.')
      const off = number(discount || 0), signal = number(deposit || 0)
      if (!(off >= 0) || !(signal >= 0)) throw new Error('Confira os valores informados.')
      if (signal > price - off) throw new Error('O sinal é maior que o total.')
      const id = await q(supabase.rpc('save_appointment', {
        p_salon: salon, p_client: clientId, p_professional: pro, p_starts: new Date(`${when}T${hour}`).toISOString(),
        p_services: services, p_discount: off, p_notes: notes.trim() || null, p_id: a?.id || null,
        p_deposit: signal, p_method: signal ? method : null, p_force: force,
      }))
      onDone(when, id)
    }, 'Agendamento salvo.')
  }

  return (
    <Sheet title={a ? 'Editar agendamento' : 'Novo agendamento'} onClose={onClose}>
      {newClient ? <>
        <ClientForm client={{}} onSaved={c => { base.reload(); setClient(c.id); setNewClient(false) }} />
        <button type="button" className="link" onClick={() => setNewClient(false)}>Voltar ao agendamento</button>
      </> : <form onSubmit={save}>
        <Select label="Cliente" value={clientId} onChange={e => setClient(e.target.value)} required>
          <option value="">Selecione</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
        </Select>
        {can(['clientes_incluir']) && <button type="button" className="link" onClick={() => setNewClient(true)}>+ Cadastrar nova cliente</button>}
        <Select label="Profissional" value={pro} onChange={e => setPro(e.target.value)} required>
          <option value="">Selecione</option>{professionals.filter(p => p.active || p.id === pro).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <fieldset><legend>Serviços</legend>
          {options.length === 0 && <p className="muted small">Cadastre serviços no menu Mais › Serviços.</p>}
          {options.map(s => <Check key={s.id} label={`${s.name} · ${brl(booked[s.id]?.price ?? s.price)}`} checked={services.includes(s.id)}
            onChange={e => setServices(v => e.target.checked ? [...v, s.id] : v.filter(x => x !== s.id))} />)}
        </fieldset>
        <div className="two">
          <Field label="Data" type="date" value={when} onChange={e => setWhen(e.target.value)} required />
          <Field label="Horário" type="time" value={hour} onChange={e => setHour(e.target.value)} required />
        </div>
        {pro && minutes > 0 && <div><p className="muted small">Horários livres</p>
          <div className="chips wrap">{slots.map(s => <button type="button" key={s} className={s === hour ? 'active' : ''} onClick={() => setHour(s)}>{s}</button>)}
            {availability.data && slots.length === 0 && <span className="muted small">Nenhum horário livre neste dia.</span>}</div></div>}
        {coupons.length > 0 && <Select label="Cupom" value="" disabled={!price} onChange={e => {
          const c = coupons.find(x => x.id === e.target.value)
          if (!c) return
          const off = c.kind === 'percentual' ? price * c.value / 100 : Math.min(c.value, price)
          setDiscount(off.toFixed(2).replace('.', ',')); setNotes(n => [n, `Cupom ${c.code}`].filter(Boolean).join(' · '))
        }}><option value="">{price ? 'Aplicar um cupom' : 'Escolha os serviços primeiro'}</option>{coupons.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}</Select>}
        <Field label="Desconto (R$)" inputMode="decimal" value={discount} onChange={e => setDiscount(e.target.value)} />
        <div className="two">
          <Field label={a ? 'Novo sinal (R$)' : 'Sinal (R$)'} inputMode="decimal" value={deposit} onChange={e => setDeposit(e.target.value)} />
          <Select label="Forma" value={method} onChange={e => setMethod(e.target.value)}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </div>
        <Field label="Observações" value={notes} onChange={e => setNotes(e.target.value)} multiline />
        <Check label="Encaixe fora do expediente" checked={force} onChange={e => setForce(e.target.checked)} />
        <p className="total"><span>{minutes} min</span><strong>{brl(Math.max(price - (number(discount || 0) || 0), 0))}</strong></p>
        <Button loading={busy}>Salvar</Button>
      </form>}
    </Sheet>
  )
}
