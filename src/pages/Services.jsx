import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, number } from '../lib/format'
import { Button, Check, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

export default function Services() {
  const { workspace } = useApp()
  const salon = workspace.salon.id
  const { data, error, reload } = useLoad(async () => {
    const [services, categories, items] = await Promise.all([
      q(supabase.from('services').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('service_categories').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('combo_items').select('*').eq('salon_id', salon)),
    ])
    return { services, categories, items }
  }, [salon])
  const [editing, setEditing] = useState(null)
  const [category, setCategory] = useState('all')
  const [busy, run] = useAction()

  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const list = data.services.filter(s => category === 'all' || (category === 'combo' ? s.is_combo : s.category_id === category))
  const done = () => { setEditing(null); reload() }

  const addCategory = () => {
    const name = prompt('Nome da nova categoria')?.trim()
    if (name) run(async () => { await q(supabase.from('service_categories').insert({ salon_id: salon, name })); reload() }, 'Categoria criada.')
  }

  return (
    <>
      <Header title="Serviços" action="Novo" onAction={() => setEditing({})} />
      <Chips value={category} onChange={setCategory} options={[['all', 'Todos'], ['combo', 'Combos e pacotes'], ...data.categories.map(c => [c.id, c.name])]} />
      {list.length === 0 ? <Empty>Nenhum serviço aqui ainda.</Empty> : <div className="card menu">{list.map(s => (
        <button key={s.id} className={`rowbtn ${s.active ? '' : 'off'}`} onClick={() => setEditing(s)}>
          <span>{s.name}<small>{s.duration_min} min{s.buffer_min ? ` + ${s.buffer_min} de intervalo` : ''}{s.is_combo ? ' · Combo' : ''}{s.active ? '' : ' · Inativo'}</small></span>
          <b>{brl(s.price)}</b>
        </button>))}</div>}
      <button className="link" disabled={busy} onClick={addCategory}>+ Nova categoria</button>
      {editing && <ServiceForm service={editing} data={data} onClose={() => setEditing(null)} onDone={done} />}
    </>
  )
}

function ServiceForm({ service, data, onClose, onDone }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const [combo, setCombo] = useState(!!service.is_combo)
  const [items, setItems] = useState(() => Object.fromEntries(data.items.filter(i => i.combo_id === service.id).map(i => [i.service_id, i.quantity])))

  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const row = { salon_id: salon, name: f.name.trim(), description: f.description.trim() || null, category_id: f.category_id || null,
      price: number(f.price), duration_min: Number(f.duration_min), buffer_min: Number(f.buffer_min || 0), is_combo: combo, active: f.active === 'on' }
    run(async () => {
      if (!row.name) throw new Error('Informe o nome.')
      if (!(row.price >= 0)) throw new Error('Preço inválido.')
      if (combo && !Object.keys(items).length) throw new Error('Escolha os serviços do combo.')
      const saved = await q(service.id ? supabase.from('services').update(row).eq('id', service.id).select().single()
        : supabase.from('services').insert(row).select().single())
      await q(supabase.from('combo_items').delete().eq('combo_id', saved.id))
      if (combo) await q(supabase.from('combo_items').insert(Object.entries(items).map(([service_id, quantity]) => ({ salon_id: salon, combo_id: saved.id, service_id, quantity }))))
      onDone()
    }, 'Serviço salvo.')
  }
  const remove = () => confirm('Excluir este serviço?') && run(async () => { await q(supabase.from('services').delete().eq('id', service.id)); onDone() }, 'Serviço excluído.')

  return (
    <Sheet title={service.id ? 'Editar serviço' : 'Novo serviço'} onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Nome" name="name" defaultValue={service.name} required />
        <Field label="Descrição" name="description" defaultValue={service.description || ''} multiline />
        <Select label="Categoria" name="category_id" defaultValue={service.category_id || ''}>
          <option value="">Sem categoria</option>{data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Field label="Preço (R$)" name="price" inputMode="decimal" defaultValue={service.price ?? ''} required />
        <div className="two">
          <Field label="Duração (min)" name="duration_min" type="number" min="5" step="5" defaultValue={service.duration_min ?? 60} required />
          <Field label="Intervalo extra (min)" name="buffer_min" type="number" min="0" step="5" defaultValue={service.buffer_min ?? 0} />
        </div>
        <Check label="É um combo ou pacote" checked={combo} onChange={e => setCombo(e.target.checked)} />
        {combo && <fieldset><legend>Itens incluídos</legend>
          {data.services.filter(s => !s.is_combo && s.id !== service.id).map(s => <div key={s.id} className="qty">
            <Check label={s.name} checked={s.id in items} onChange={e => setItems(({ [s.id]: _, ...rest }) => e.target.checked ? { ...rest, [s.id]: 1 } : rest)} />
            {s.id in items && <input type="number" min="1" aria-label={`Quantidade de ${s.name}`} value={items[s.id]} onChange={e => setItems(v => ({ ...v, [s.id]: Math.max(1, Number(e.target.value)) }))} />}
          </div>)}
        </fieldset>}
        <Check label="Ativo" name="active" defaultChecked={service.active ?? true} />
        <Button loading={busy}>Salvar</Button>
        {service.id && <button type="button" className="link danger" onClick={remove}>Excluir</button>}
      </form>
    </Sheet>
  )
}
