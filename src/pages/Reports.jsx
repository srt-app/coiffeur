import { useState } from 'react'
import { jsPDF } from 'jspdf'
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
const cell = v => `"${String(v).replace(/^(?=[=+@]|-(?!R\\$))/, "'").replace(/"/g, '""')}"`

export default function Reports() {
  const salon = useApp().workspace.salon.id
  const now = new Date()
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)))
  const [to, setTo] = useState(isoDate(now))
  const [savingPdf, setSavingPdf] = useState(false)
  const { data, error, reload } = useLoad(() => q(supabase.rpc('report', { s: salon, d1: from, d2: to })), [salon, from, to])
  if (error) return <Failed error={error} retry={reload} />
  const r = data?.resumo
  const summary = r && { faturamento: r.faturamento, despesas: r.despesas, lucro: r.faturamento - r.despesas, atendimentos: r.atendimentos, cancelamentos: r.cancelamentos, faltas: r.faltas }
  const labels = { faturamento: 'Faturamento', despesas: 'Despesas', lucro: 'Lucro estimado', atendimentos: 'Atendimentos', cancelamentos: 'Cancelamentos', faltas: 'Faltas' }

  async function savePdf() {
    if (!data || !summary || savingPdf) return
    setSavingPdf(true)
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 14
      const usableWidth = pageWidth - margin * 2
      let y = 18

      const addText = (value, x = margin, size = 9, style = 'normal', maxWidth = usableWidth) => {
        pdf.setFont('helvetica', style)
        pdf.setFontSize(size)
        const lines = pdf.splitTextToSize(String(value ?? ''), maxWidth)
        const lineHeight = size * 0.42
        if (y + lines.length * lineHeight > pageHeight - margin) {
          pdf.addPage()
          y = 18
        }
        pdf.text(lines, x, y)
        y += lines.length * lineHeight + 1.5
      }
      const sectionTitle = title => {
        if (y > pageHeight - 25) { pdf.addPage(); y = 18 }
        y += 3
        pdf.setFillColor(142, 95, 98)
        pdf.roundedRect(margin, y - 4, usableWidth, 8, 1.5, 1.5, 'F')
        pdf.setTextColor(255, 255, 255)
        pdf.setFont('helvetica', 'bold')
        pdf.setFontSize(9)
        pdf.text(title, margin + 3, y + 1.5)
        pdf.setTextColor(43, 36, 34)
        y += 10
      }

      pdf.setTextColor(43, 36, 34)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(19)
      pdf.text('Relatório do salão', margin, y)
      y += 8
      addText(`Período: ${date(fromISO(from))} a ${date(fromISO(to))}`, margin, 9)
      y += 2
      sectionTitle('RESUMO')
      for (const [key, value] of Object.entries(summary)) {
        addText(`${labels[key]}: ${show(key, value)}`, margin, 9)
      }

      for (const [key, title, cols] of SECTIONS) {
        sectionTitle(title)
        const headings = Object.values(cols)
        const keys = Object.keys(cols)
        addText(headings.join('   |   '), margin, 8, 'bold')
        const rows = data[key] || []
        if (!rows.length) {
          addText('Sem dados no período.', margin, 8)
          continue
        }
        for (const row of rows) {
          const values = keys.map(k => show(k, row[k]))
          addText(values.join('   |   '), margin, 8)
        }
      }

      const blob = pdf.output('blob')
      const file = new File([blob], `relatorio-${from}-a-${to}.pdf`, { type: 'application/pdf' })
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Relatório do salão' })
        } catch (shareError) {
          if (shareError?.name !== 'AbortError') throw shareError
        }
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = file.name
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      }
    } catch (e) {
      console.error('Falha ao gerar PDF:', e)
      alert('Não foi possível gerar o PDF. Tente novamente.')
    } finally {
      setSavingPdf(false)
    }
  }

  function exportCsv() {
    const lines = [['Relatório', date(fromISO(from)), date(fromISO(to))], [], ...Object.entries(summary).map(([k, v]) => [labels[k], show(k, v)])]
    for (const [key, title, cols] of SECTIONS) {
      lines.push([], [title], Object.values(cols))
      for (const row of data[key] || []) lines.push(Object.keys(cols).map(c => show(c, row[c])))
    }
    // BOM para o Excel reconhecer acentos; CRLF para separar corretamente as linhas.
    const csv = '\uFEFF' + lines.map(line => line.map(cell).join(';')).join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `relatorio-${from}-a-${to}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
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
        <div className="row noprint"><Button onClick={exportCsv}>Baixar Excel (CSV)</Button><Button type="button" variant="ghost" loading={savingPdf} onClick={savePdf}>Salvar em Arquivo</Button></div>
      </>}
    </>
  )
}
