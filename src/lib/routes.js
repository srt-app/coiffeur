// Fonte única de navegação e permissões. `perms` vazio = qualquer membro.
export const ROUTES = [
  { path: '/', label: 'Início', icon: 'home', perms: [], tab: true },
  { path: '/agenda', label: 'Agenda', icon: 'calendar', perms: ['agenda', 'agenda_propria'], tab: true },
  { path: '/clientes', label: 'Clientes', icon: 'users', perms: ['clientes'], tab: true },
  { path: '/financeiro', label: 'Financeiro', icon: 'wallet', perms: ['financeiro'], tab: true },
  { path: '/profissionais', label: 'Profissionais', icon: 'person', perms: ['profissionais'] },
  { path: '/servicos', label: 'Serviços', icon: 'sparkle', perms: ['servicos'] },
  { path: '/estoque', label: 'Produtos e estoque', icon: 'box', perms: ['estoque'], stage: 3 },
  { path: '/comissoes', label: 'Comissões', icon: 'percent', perms: ['comissoes'], stage: 3 },
  { path: '/relatorios', label: 'Relatórios', icon: 'chart', perms: ['relatorios'], stage: 4 },
  { path: '/marketing', label: 'Marketing', icon: 'gift', perms: ['marketing'], stage: 4 },
  { path: '/usuarios', label: 'Usuários', icon: 'users', perms: ['__owner'] },
  { path: '/configuracoes', label: 'Configurações', icon: 'sliders', perms: ['configuracoes'] },
  { path: '/liberacao', label: 'Liberação de salões', icon: 'key', perms: ['__admin'] },
]
