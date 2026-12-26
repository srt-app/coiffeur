const at = (day, hhmm) => new Date(`${day}T${hhmm.slice(0, 5)}`)

// Horários livres de um dia, em passos de 15 minutos. `busy` = [{starts_at, ends_at}]
export function freeSlots(day, minutes, schedules, busy, now = new Date()) {
  const weekday = at(day, '00:00').getDay()
  // Profissional sem horários cadastrados: sugere o horário comercial
  const periods = schedules.length ? schedules.filter(s => s.weekday === weekday) : [{ starts: '09:00', ends: '19:00' }]
  const out = []
  for (const p of periods) {
    for (let t = at(day, p.starts); +t + minutes * 6e4 <= +at(day, p.ends); t = new Date(+t + 15 * 6e4)) {
      const end = +t + minutes * 6e4
      if (t >= now && !busy.some(b => +new Date(b.starts_at) < end && +new Date(b.ends_at) > +t)) out.push(t.toTimeString().slice(0, 5))
    }
  }
  return out.sort()
}
