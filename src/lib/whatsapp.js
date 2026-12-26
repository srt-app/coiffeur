import { date, time } from './format'

export const TEMPLATES = {
  confirmacao: { label: 'Confirmação de agendamento', text: 'Olá, {nome}! ✨ Seu horário no {salao} está agendado para {data}, às {hora} ({servicos}). Pedimos que chegue com 10 minutos de antecedência. Até breve!' },
  lembrete: { label: 'Lembrete', text: 'Olá, {nome}! Passando para lembrar do seu horário no {salao}: {data}, às {hora}. Caso não possa comparecer, avise-nos, por gentileza. 💕' },
  aniversario: { label: 'Aniversário', text: 'Feliz aniversário, {nome}! 🎉 A equipe do {salao} deseja um dia lindo e cheio de alegria. Esperamos você!' },
}

export const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all)

export const whatsapp = (phone, text) => {
  let n = (phone || '').replace(/\D/g, '')
  if (n.length < 10) return null
  if (n.length <= 11) n = `55${n}`
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

// Link com a mensagem do salão (ou o modelo padrão) já preenchida
export function messageLink(kind, phone, saved, { client, salon, appointment }) {
  return whatsapp(phone, fill(saved?.[kind] || TEMPLATES[kind].text, {
    nome: (client || '').split(' ')[0], salao: salon.name, endereco: salon.address || '',
    ...(appointment && {
      data: date(appointment.starts_at), hora: time(appointment.starts_at), profissional: appointment.professionals?.name || '',
      servicos: appointment.appointment_services.map(s => s.services?.name).join(', '),
    }),
  }))
}
