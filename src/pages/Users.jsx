import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { useAction } from '../lib/useAction'
import { Button, Check, Empty, Failed, Field, Header, Splash } from '../components/ui'
import Sheet from '../components/Sheet'

const AREAS = [
  ['Agenda', [['agenda', 'Ver'], ['agenda_incluir', 'Incluir'], ['agenda_alterar', 'Alterar'], ['agenda_cancelar', 'Cancelar']]],
  ['Clientes', [['clientes', 'Ver'], ['clientes_incluir', 'Incluir'], ['clientes_alterar', 'Alterar'], ['clientes_excluir', 'Excluir']]],
  ['Outras telas', [['financeiro', 'Financeiro'], ['profissionais', 'Profissionais'], ['servicos', 'Serviços'], ['estoque', 'Produtos e estoque'], ['comissoes', 'Comissões'], ['relatorios', 'Relatórios'], ['marketing', 'Marketing'], ['configuracoes', 'Configurações']]],
]

// Marcar uma ação liga o "Ver"; desmarcar o "Ver" desliga as ações
function toggle(list, key, on) {
  const [area, action] = key.split('_')
  if (on) return [...new Set([...list, key, ...(action ? [area] : [])])]
  return list.filter(p => p !== key && !(!action && p.startsWith(`${key}_`)))
}

export default function Users() {
  const salon = useApp().workspace.salon.id
  const [editing, setEditing] = useState(null)
  const { data, error, reload } = useLoad(async () => {
    const [members, invites] = await Promise.all([
      q(supabase.from('salon_members').select('*').eq('salon_id', salon).eq('role', 'staff').order('name')),
      q(supabase.from('salon_invites').select('*').eq('salon_id', salon).order('name')),
    ])
    return [...members, ...invites.map(i => ({ ...i, invited: true }))]
  }, [salon])
  if (error) return <Failed error={error} retry={reload} />
  if (!data) return <Splash />
  return (
    <>
      <Header title="Usuários" action="Adicionar" onAction={() => setEditing({})} />
      {data.length === 0 ? <Empty>Adicione uma funcionária e escolha o que ela pode fazer.</Empty> :
        <div className="card menu">{data.map(u => <button key={u.email} className={`rowbtn ${u.active === false ? 'off' : ''}`} onClick={() => setEditing(u)}>
          <i className="avatar">{u.name?.[0]}</i><span>{u.name}<small>{u.email}</small><small>{u.invited ? 'Aguardando o primeiro acesso' : u.active ? 'Ativa' : 'Desativada'}</small></span>
        </button>)}</div>}
      {editing && <UserForm user={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload() }} />}
    </>
  )
}

function UserForm({ user, onClose, onDone }) {
  const salon = useApp().workspace.salon.id
  const [busy, run] = useAction()
  const [perms, setPerms] = useState(user.permissions || ['agenda', 'clientes'])
  const member = user.id && !user.invited

  function save(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    run(async () => {
      if (member) await q(supabase.from('salon_members').update({ name: f.get('name').trim(), permissions: perms }).eq('id', user.id).select().single())
      else await q(supabase.rpc('invite_member', { s: salon, p_email: user.email || f.get('email'), p_name: f.get('name'), p_perms: perms }))
      onDone()
    }, member || user.invited ? 'Permissões salvas.' : 'Pronto. Peça a ela para criar o acesso com este e-mail.')
  }
  const act = (task, message) => run(async () => { await q(task); onDone() }, message)

  return (
    <Sheet title={user.name || 'Nova funcionária'} onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Nome" name="name" defaultValue={user.name} required />
        {user.email ? <p className="muted">{user.email}</p> : <Field label="E-mail dela" name="email" type="email" required />}
        {AREAS.map(([title, items]) => <fieldset key={title} className="perms"><legend>{title}</legend>
          {items.map(([k, label]) => <Check key={k} label={label} checked={perms.includes(k)} onChange={e => setPerms(p => toggle(p, k, e.target.checked))} />)}
        </fieldset>)}
        <Button loading={busy}>Salvar</Button>
        {member && <button type="button" className={`link ${user.active ? 'danger' : ''}`} onClick={() => act(supabase.from('salon_members').update({ active: !user.active }).eq('id', user.id), user.active ? 'Acesso desativado.' : 'Acesso reativado.')}>{user.active ? 'Desativar acesso' : 'Reativar acesso'}</button>}
        {user.invited && <button type="button" className="link danger" onClick={() => act(supabase.from('salon_invites').delete().eq('email', user.email), 'Convite cancelado.')}>Cancelar convite</button>}
      </form>
    </Sheet>
  )
}
