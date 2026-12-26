import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { errorText } from '../lib/format'
import { applyTheme, PALETTES, themeVars } from '../lib/theme'
import { Button, Field } from '../components/ui'
import { logoUrl } from '../components/Layout'
import Messages from '../components/Messages'

const COLORS = [['primary_color', 'Principal'], ['secondary_color', 'Secundária'], ['accent_color', 'Detalhes'], ['background_color', 'Fundo']]
const INFO = [['name', 'Nome do salão'], ['phone', 'Telefone'], ['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['address', 'Endereço']]
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

export default function Settings() {
  const { workspace, reload, notify } = useApp()
  const { salon } = workspace
  const [theme, setTheme] = useState(workspace.theme)
  const [info, setInfo] = useState(() => Object.fromEntries(INFO.map(([k]) => [k, salon[k] || ''])))
  const [busy, setBusy] = useState('')

  // Pré-visualização em tempo real; ao sair sem salvar, volta ao tema gravado
  useEffect(() => { applyTheme(theme) }, [theme])
  useEffect(() => () => applyTheme(workspace.theme), [workspace.theme])

  async function run(key, task, message) {
    setBusy(key)
    try { await task(); await reload(); notify(message) }
    catch (e) { notify(errorText(e), 'err') }
    setBusy('')
  }
  const check = ({ error }) => { if (error) throw error }

  const saveInfo = e => {
    e.preventDefault()
    if (info.name.trim().length < 2) return notify('Informe o nome do salão.', 'err')
    const values = Object.fromEntries(Object.entries(info).map(([k, v]) => [k, v.trim() || null]))
    run('info', async () => check(await supabase.from('salons').update(values).eq('id', salon.id).select().single()), 'Dados salvos.')
  }
  const saveTheme = () => run('theme', async () => check(await supabase.from('salon_themes')
    .upsert({ ...theme, salon_id: salon.id }).select().single()), 'Identidade visual salva.')

  const uploadLogo = e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!TYPES[file.type] || file.size > 2 * 1024 * 1024) return notify('Use PNG, JPG ou WebP de até 2 MB.', 'err')
    run('logo', async () => {
      const bucket = supabase.storage.from('branding')
      const path = `${salon.id}/logo-${Date.now()}.${TYPES[file.type]}`
      check(await bucket.upload(path, file))
      check(await supabase.from('salons').update({ logo_path: path }).eq('id', salon.id).select().single())
      if (salon.logo_path) await bucket.remove([salon.logo_path])
    }, 'Logotipo atualizado.')
  }

  return (
    <>
      <header><p className="eyebrow">Configurações</p><h1>Identidade do salão</h1></header>
      <section className="card">
        <h2>Logotipo</h2>
        {salon.logo_path && <img className="logo-preview" src={logoUrl(salon.logo_path)} alt="Logotipo atual" />}
        <label className="btn ghost">{busy === 'logo' ? <span className="spinner" /> : 'Escolher imagem'}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={uploadLogo} disabled={!!busy} /></label>
      </section>
      <section className="card">
        <h2>Cores</h2>
        <div className="palettes">{PALETTES.map(({ name, ...p }) => (
          <button key={name} type="button" className={`palette ${p.primary_color === theme.primary_color ? 'active' : ''}`} style={themeVars(p)} onClick={() => setTheme(t => ({ ...t, ...p }))}>
            <i /><i /><i /><span>{name}</span></button>))}
        </div>
        <div className="colors">{COLORS.map(([k, label]) => (
          <label key={k}><input type="color" value={theme[k]} onChange={e => setTheme(t => ({ ...t, [k]: e.target.value }))} />{label}</label>))}
        </div>
        <Button loading={busy === 'theme'} onClick={saveTheme}>Salvar cores</Button>
      </section>
      <form className="card" onSubmit={saveInfo}>
        <h2>Dados do salão</h2>
        {INFO.map(([k, label]) => <Field key={k} label={label} value={info[k]} required={k === 'name'}
          type={k === 'phone' || k === 'whatsapp' ? 'tel' : 'text'} onChange={e => setInfo(i => ({ ...i, [k]: e.target.value }))} />)}
        <Button loading={busy === 'info'}>Salvar dados</Button>
      </form>
      <Messages />
    </>
  )
}
