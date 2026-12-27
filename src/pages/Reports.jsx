import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { q, useLoad } from '../lib/data'
import { brl, date, fromISO, isoDate } from '../lib/format'
import { Button, Failed, Field, Header, Splash } from '../components/ui'

const MONEY = ['valor', 'comissao', 'faturamento', 'despesas', 'lucro']
const SECTIONS = [
  ['servicos', 'Serviços mais realizados', { nome: 'Serviço', quantidade: 'Qtd.', valor: 'Valor' }],
  ['profissionais', 'Desempenho e comissões', { nome: 'Profissional', atendimentos: 'Atend.', valor: 'Valor', comissao: 'Comissão' }],
  ['frequentes', 'Clientes mais frequentes', { nome: 'Cliente', visitas: 'Visitas', valor: 'Valor' }],
  ['inativas', 'Sem visitar há mais de 60 dias', { nome: 'Cliente', telefone: 'Telefone', ultima_visita: 'Última visita' }],
  ['produtos', 'Vendas de produtos', { nome: 'Produto', quantidade: 'Qtd.', valor: 'Valor' }],
]
const show = (k, v) => v == null ? '' : MONEY.includes(k) ? brl(v) : k === 'ultima_visita' ? date(fromISO(v)) : String(v)
// Aspas e proteção contra fórmulas ao abrir no Excel
const cell = v => `"${String(v).replace(/^(?=[=+@]|-(?!R\$))/, "'").replace(/"/g, '""')}"`

export default function Reports() {
  const salon = useApp().workspace.salon.id
  const now = new Date()
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)))
  const [to, setTo] = useState(isoDate(now))
  const { data, error, reload } = useLoad(() => q(supabase.rpc('report', { s: salon, d1: from, d2: to })), [salon, from, to])
  if (error) return <Failed error={error} retry={reload} />
  const r = data?.resumo
  const summary = r && { faturamento: r.faturamento, despesas: r.despesas, lucro: r.faturamento - r.despesas, atendimentos: r.atendimentos, cancelamentos: r.cancelamentos, faltas: r.faltas }
  const labels = { faturamento: 'Faturamento', despesas: 'Despesas', lucro: 'Lucro estimado', atendimentos: 'Atendimentos', cancelamentos: 'Cancelamentos', faltas: 'Faltas' }

  function handlePrint() {
    // Chamada explícita ao recurso de impressão do navegador.
    window.focus()
    window.print()
  }

  function exportCsv() {
    const lines = [['Relatório', date(fromISO(from)), date(fromISO(to))], [], ...Object.entries(summary).map(([k, v]) => [labels[k], show(k, v)])]
    for (const [key, title, cols] of SECTIONS) lines.push([], [title], Object.values(cols), ...data[key].map(row => Object.keys(cols).map(c => show(c, row[c]))))
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    Object.assign(document.createElement('a'), { href: url, download: `relatorio-${from}-a-${to}.csv` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <>
      <Header title="Relatórios" />
      <div className="two noprint"><Field label="De" type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} />
        <Field label="Até" type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} /></div>
      {!data ? <Splash /> : <>
        <p className="printonly">{date(fromISO(from))} a {date(fromISO(to))}</p>
        <section className="stats">{Object.entries(summary).map(([k, v]) => <div key={k} className="card stat"><span>{labels[k]}</span><strong>{show(k, v)}</strong></div>)}</section>
        {SECTIONS.map(([key, title, cols]) => <section key={key} className="card"><h2>{title}</h2>
          {data[key].length === 0 ? <p className="muted">Sem dados no período.</p> :
            <div className="scroll"><table><thead><tr>{Object.values(cols).map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{data[key].map((row, i) => <tr key={i}>{Object.keys(cols).map(c => <td key={c}>{show(c, row[c])}</td>)}</tr>)}</tbody></table></div>}
        </section>)}
        <div className="row noprint"><Button onClick={exportCsv}>Baixar Excel (CSV)</Button><Button type="button" variant="ghost" onClick={handlePrint}>Imprimir / PDF</Button></div>
      </>}
    </>
  )
}
