import { AppProvider, useApp } from './context'
import { supabase } from './lib/supabase'
import { usePath } from './lib/router'
import { ROUTES } from './lib/routes'
import { errorText } from './lib/format'
import Layout, { Brand, Link } from './components/Layout'
import Icon from './components/Icon'
import { Button, Notice, Splash } from './components/ui'
import Auth from './pages/Auth'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'
import Agenda from './pages/Agenda'
import Clients from './pages/Clients'
import Professionals from './pages/Professionals'
import Services from './pages/Services'
import Finance from './pages/Finance'
import Admin from './pages/Admin'
import Users from './pages/Users'
import Stock from './pages/Stock'
import Reports from './pages/Reports'
import Marketing from './pages/Marketing'
import Commissions from './pages/Commissions'
import Locked from './pages/Locked'

const PAGES = { '/': Dashboard, '/agenda': Agenda, '/clientes': Clients, '/liberacao': Admin, '/usuarios': Users, '/relatorios': Reports, '/marketing': Marketing, '/estoque': Stock, '/comissoes': Commissions, '/financeiro': Finance, '/profissionais': Professionals, '/servicos': Services, '/configuracoes': Settings }

function More() {
  const { workspace, can } = useApp()
  return (
    <>
      <Brand salon={workspace.salon} />
      <nav className="card menu">{ROUTES.filter(r => !r.tab && can(r.perms)).map(r =>
        <Link key={r.path} to={r.path}><Icon name={r.icon} /><span>{r.label}</span><Icon name="chevron" size={16} /></Link>)}
      </nav>
      <Button variant="ghost" onClick={() => supabase.auth.signOut()}>Sair</Button>
    </>
  )
}

function Screen({ path }) {
  const { can } = useApp()
  if (path === '/mais') return <More />
  const route = ROUTES.find(r => r.path === path)
  if (!route) return <div className="card"><h2>Página não encontrada</h2><Link to="/">Voltar ao início</Link></div>
  if (!can(route.perms)) return <div className="card"><h2>Acesso restrito</h2><p className="muted">Peça à proprietária para liberar este módulo.</p></div>
  const Page = PAGES[path]
  if (Page) return <Page />
  // Módulos ainda não construídos: aviso explícito, sem controles fictícios
  return <><header><h1>{route.label}</h1></header><div className="card"><p className="muted">Este módulo ainda será entregue.</p></div></>
}

function Root() {
  const { session, workspace, recovering, error, reload } = useApp()
  const path = usePath()
  if (session === undefined) return <Splash />
  if (!session) return <Auth />
  if (recovering) return <Auth reset />
  if (error) return <Notice title="Não foi possível carregar"><p>{errorText(error)}</p><Button onClick={reload}>Tentar novamente</Button></Notice>
  if (workspace === undefined) return <Splash />
  if (workspace === null) return <Onboarding />
  if (workspace === 'inactive') return <Notice title="Acesso desativado"><p>Fale com a proprietária do salão.</p><Button onClick={() => supabase.auth.signOut()}>Sair</Button></Notice>
  if (!workspace.access.active) return <Locked />
  return <Layout path={path}><Screen path={path} /></Layout>
}

export default function App() {
  if (!supabase) return <Notice title="Falta configurar o Supabase"><p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja o README).</p></Notice>
  return <AppProvider><Root /></AppProvider>
}
