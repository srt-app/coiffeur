import Icon from './Icon'
import { useApp } from '../context'
import { supabase } from '../lib/supabase'
import { ROUTES } from '../lib/routes'
import { navigate } from '../lib/router'

export const logoUrl = path => path && supabase.storage.from('branding').getPublicUrl(path).data.publicUrl

export function Link({ to, children, active, className = '' }) {
  return <a href={to} className={`${className} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}
    onClick={e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate(to) }}>{children}</a>
}

export const Brand = ({ salon }) => (
  <div className="brand">
    {salon.logo_path ? <img src={logoUrl(salon.logo_path)} alt="" /> : <span className="monogram">{salon.name[0]}</span>}
    <strong>{salon.name}</strong>
  </div>
)

export default function Layout({ path, children }) {
  const { workspace, can } = useApp()
  const allowed = ROUTES.filter(r => can(r.perms))
  const tabs = allowed.filter(r => r.tab)
  const moreActive = path === '/mais' || ROUTES.some(r => !r.tab && r.path === path)
  const item = r => <Link key={r.path} to={r.path} active={path === r.path}><Icon name={r.icon} />{r.label}</Link>

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand salon={workspace.salon} />
        <nav>{allowed.map(item)}</nav>
        <button className="link" onClick={() => supabase.auth.signOut()}><Icon name="logout" />Sair</button>
      </aside>
      <main key={path} className="page">{children}</main>
      <nav className="tabbar">
        {tabs.map(item)}
        <Link to="/mais" active={moreActive}><Icon name="more" />Mais</Link>
      </nav>
    </div>
  )
}
