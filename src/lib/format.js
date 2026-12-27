export const brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const time = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const MESSAGES = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'User already registered': 'Este e-mail já está cadastrado.',
  'Email not confirmed': 'Confirme seu e-mail antes de entrar.',
}
const CODES = {
  '23P01': 'Este horário já está ocupado para a profissional.',
  '23503': 'Este registro está em uso e não pode ser excluído.',
  '23505': 'Já existe um registro com estes dados.',
  '23514': 'Valor inválido para este campo.',
  '42501': 'Você não tem permissão para esta ação.',
}
export const errorText = e => MESSAGES[e?.message] || CODES[e?.code] || e?.message || 'Algo deu errado. Tente novamente.'

export const date = d => new Date(d).toLocaleDateString('pt-BR')
// Datas "AAAA-MM-DD" são locais; evita o deslocamento de fuso do new Date(string)
export const fromISO = s => new Date(`${s}T00:00`)
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const number = v => Number(String(v).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
export const METHODS = { pix: 'PIX', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito' }
export const STATUS = {
  pendente: 'Pendente', confirmado: 'Confirmado', aguardando: 'Aguardando atendimento', em_atendimento: 'Em atendimento',
  concluido: 'Concluído', cancelado: 'Cancelado', nao_compareceu: 'Não compareceu',
}
export const INACTIVE = ['cancelado', 'nao_compareceu']
