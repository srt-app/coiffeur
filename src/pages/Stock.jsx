import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { brl, METHODS, number } from '../lib/format'
import { Button, Check, Chips, Empty, Failed, Field, Header, Select, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

const qty = v => Number(v).toLocaleString('pt-BR')
export const isLow = p => p.active && Number(p.min_quantity) > 0 && Number(p.quantity) <= Number(p.min_quantity)

export default function Stock() {
  const salon = useApp().workspace.salon.id
  const [tab, setTab] = useState('products')
  const [editing, setEditing] = useState(null)
  const { data, error, reload } = useLoad(async () => {
    const [products, suppliers, professionals] = await Promise.all([
      q(supabase.from('products').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('suppliers').select('*').eq('salon_id', salon).order('name')),
      q(supabase.from('professionals').select('id, name').eq('salon_id', salon).eq('active', true).order('name')),
    ])
    return { products, suppliers, professionals }
  }, [salon])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  const products = tab === 'products'
  const list = products ? data.products : data.suppliers
  const close = () => { setEditing(null); reload() }
  return (
    <>
      <Header title="Estoque" action="Novo" onAction={() => setEditing({})} />
      <Chips value={tab} onChange={setTab} options={[['products', 'Produtos'], ['suppliers', 'Fornecedores']]} />
      {list.length === 0 ? <Empty>Nada cadastrado ainda.</Empty> : <div className="card menu">{list.map(x => (
        <button key={x.id} className={`rowbtn ${x.active === false ? 'off' : ''}`} onClick={() => setEditing(x)}>
          <span>{x.name}<small>{products ? `${qty(x.quantity)} em estoque${x.internal_use ? ' · uso interno' : ''}` : x.phone}</small></span>
          {products && isLow(x) && <em>REPOR</em>}{products && <b>{brl(x.price)}</b>}
        </button>))}</div>}
      {editing && (products ? <Product product={editing} data={data} onClose={close} /> : <Supplier supplier={editing} onClose={close} />)}
    </>
  )
}

function Product({ product: p, data, onClose }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    run(async () => {
      const row = { salon_id: salon, name: f.name.trim(), supplier_id: f.supplier_id || null, cost: number(f.cost || 0), price: number(f.price || 0),
        min_quantity: number(f.min_quantity || 0), internal_use: f.internal_use === 'on', active: f.active === 'on' }
      if (!row.name || !(row.cost >= 0) || !(row.price >= 0) || !(row.min_quantity >= 0)) throw new Error('Confira os valores informados.')
      const saved = await q(p.id ? supabase.from('products').update(row).eq('id', p.id).select().single() : supabase.from('products').insert(row).select().single())
      const initial = number(f.initial || 0)
      if (!p.id && initial > 0) await q(supabase.rpc('move_stock', { s: salon, p_product: saved.id, p_kind: 'entrada', p_qty: initial }))
      onClose()
    }, 'Produto salvo.')
  }
  return (
    <Sheet title={p.id ? p.name : 'Novo produto'} onClose={onClose}>
      {p.id && <Movement product={p} professionals={data.professionals} onDone={onClose} />}
      <form onSubmit={save} className={p.id ? 'section' : ''}>
        <Field label="Nome" name="name" defaultValue={p.name} required />
        <div className="two"><Field label="Custo (R$)" name="cost" inputMode="decimal" defaultValue={p.cost ?? ''} />
          <Field label="Venda (R$)" name="price" inputMode="decimal" defaultValue={p.price ?? ''} /></div>
        <div className="two">{!p.id && <Field label="Quantidade atual" name="initial" inputMode="decimal" />}
          <Field label="Estoque mínimo" name="min_quantity" inputMode="decimal" defaultValue={p.min_quantity ?? ''} /></div>
        <Select label="Fornecedor" name="supplier_id" defaultValue={p.supplier_id || ''}><option value="">Nenhum</option>
          {data.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        <Check label="Uso interno do salão" name="internal_use" defaultChecked={p.internal_use} />
        <Check label="Ativo" name="active" defaultChecked={p.active ?? true} />
        <Button loading={busy}>Salvar produto</Button>
      </form>
    </Sheet>
  )
}

function Movement({ product, professionals, onDone }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const [kind, setKind] = useState('venda')
  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    run(async () => {
      const amount = number(f.qty)
      if (!(amount > 0)) throw new Error('Informe a quantidade.')
      await q(supabase.rpc('move_stock', { s: salon, p_product: product.id, p_kind: kind, p_qty: amount,
        p_price: kind === 'venda' ? number(f.price) : null, p_method: kind === 'venda' ? f.method : null, p_professional: f.professional || null }))
      onDone()
    }, 'Movimentação registrada.')
  }
  return (
    <form onSubmit={save}>
      <p>Em estoque: <b>{qty(product.quantity)}</b></p>
      <Chips value={kind} onChange={setKind} options={[['venda', 'Venda'], ['entrada', 'Entrada'], ['uso_interno', 'Uso interno'], ['saida', 'Saída']]} />
      <Field label="Quantidade" name="qty" inputMode="decimal" defaultValue="1" required />
      {kind === 'venda' && <>
        <div className="two"><Field label="Preço un. (R$)" name="price" inputMode="decimal" defaultValue={String(product.price).replace('.', ',')} />
          <Select label="Forma" name="method">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
        <Select label="Vendido por" name="professional"><option value="">Sem comissão</option>{professionals.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
      </>}
      <Button loading={busy}>Registrar</Button>
    </form>
  )
}

function Supplier({ supplier: s, onClose }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  function save(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const row = { salon_id: salon, name: f.name.trim(), phone: f.phone || null, email: f.email || null, notes: f.notes || null }
    run(async () => { await q(s.id ? supabase.from('suppliers').update(row).eq('id', s.id).select().single() : supabase.from('suppliers').insert(row).select().single()); onClose() }, 'Fornecedor salvo.')
  }
  return (
    <Sheet title={s.id ? s.name : 'Novo fornecedor'} onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Nome" name="name" defaultValue={s.name} required />
        <Field label="Telefone" name="phone" type="tel" defaultValue={s.phone || ''} />
        <Field label="E-mail" name="email" type="email" defaultValue={s.email || ''} />
        <Field label="Observações" name="notes" defaultValue={s.notes || ''} multiline />
        <Button loading={busy}>Salvar</Button>
        {s.id && <button type="button" className="link danger" onClick={() => confirm('Excluir fornecedor?') && run(async () => { await q(supabase.from('suppliers').delete().eq('id', s.id)); onClose() }, 'Excluído.')}>Excluir</button>}
      </form>
    </Sheet>
  )
}
