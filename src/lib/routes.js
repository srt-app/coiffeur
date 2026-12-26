// Fonte única de navegação e permissões. `perms` vazio = qualquer membro.
export const ROUTES = [
  { path: '/', label: 'Início', icon: 'home', perms: [], tab: true },
  { path: '/agenda', label: 'Agenda', icon: 'calendar', perms: ['agenda', 'agenda_propria'], tab: true, stage: 2 },
  { path: '/clientes', label: 'Clientes', icon: 'users', perms: ['clientes', 'agenda'], tab: true, stage: 2 },
  { path: '/financeiro', label: 'Financeiro', icon: 'wallet', perms: ['financeiro'], tab: true, stage: 3 },
  { path: '/profissionais', label: 'Profissionais', icon: 'person', perms: ['profissionais'], stage: 2 },
  { path: '/servicos', label: 'Serviços', icon: 'sparkle', perms: ['servicos'], stage: 2 },
  { path: '/estoque', label: 'Produtos e estoque', icon: 'box', perms: ['estoque'], stage: 3 },
  { path: '/comissoes', label: 'Comissões', icon: 'percent', perms: ['comissoes'], stage: 3 },
  { path: '/relatorios', label: 'Relatórios', icon: 'chart', perms: ['relatorios'], stage: 4 },
  { path: '/marketing', label: 'Marketing', icon: 'gift', perms: ['marketing'], stage: 4 },
  { path: '/configuracoes', label: 'Configurações', icon: 'sliders', perms: ['configuracoes'] },
]
