/* Comparação, regressões e relatórios. Usa runs, el, fmt, best, label, status e differences do index.html */
const COLORS = ['#1463c4', '#d9531e', '#177a4b', '#8b46b8', '#b88600', '#c2366f']
const picked = new Set()
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const failures = s => s.errors + s.non2xx
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

// Compara com a mediana dos até 5 testes anteriores de mesma configuração
function analyze (r, tolerance) {
  if (r.interrupted) return { state: 'Ignorado (interrompido)', notes: [] }
  const prev = runs.filter(x => x.id < r.id && !x.interrupted && !differences(r, x).length).slice(0, 5)
  if (!prev.length) return { state: 'Sem referência', notes: [] }
  const bad = [], good = []
  r.stages.forEach((s, i) => {
    const ref = f => median(prev.map(p => f(p.stages[i])))
    const at = `${s.connections} conexões: `
    const rps = ref(x => x.rps), p99 = ref(x => x.latency.p99)
    const rate = x => failures(x) / Math.max(1, x.total + x.errors) * 100
    const fail = ref(rate)
    if (s.rps < rps * (1 - tolerance)) bad.push(at + `req/s caiu de ${fmt(rps)} para ${fmt(s.rps)}`)
    else if (s.rps > rps * (1 + tolerance)) good.push(at + `req/s subiu de ${fmt(rps)} para ${fmt(s.rps)}`)
    // diferenças menores que 2 ms são tratadas como ruído
    if (s.latency.p99 > p99 * (1 + tolerance) && s.latency.p99 - p99 >= 2) bad.push(at + `p99 subiu de ${fmt(p99)} para ${fmt(s.latency.p99)} ms`)
    else if (s.latency.p99 < p99 * (1 - tolerance) && p99 - s.latency.p99 >= 2) good.push(at + `p99 caiu de ${fmt(p99)} para ${fmt(s.latency.p99)} ms`)
    if (rate(s) > fail + 0.5) bad.push(at + `falhas subiram de ${fmt(fail)}% para ${fmt(rate(s))}%`)
  })
  return { state: bad.length ? 'Regressão' : good.length ? 'Melhorou' : 'Estável', notes: bad.length ? bad : good, refs: prev.length }
}

const svg = (h, body) => `<svg viewBox="0 0 700 ${h}" width="100%" fill="currentColor" font-size="12">${body}</svg>`
function bars (list, title, get) {
  const max = Math.max(1, ...list.map(r => get(best(r))))
  return `<h3>${title}</h3>` + svg(list.length * 24, list.map((r, i) => {
    const v = get(best(r)), w = v / max * 480
    return `<text x="0" y="${i * 24 + 15}">#${i + 1}</text><rect x="30" y="${i * 24 + 4}" width="${w}" height="15" fill="${COLORS[i]}"/><text x="${w + 36}" y="${i * 24 + 15}">${fmt(v)}</text>`
  }).join(''))
}
function timeline (list) {
  const max = Math.max(1, ...list.flatMap(r => r.points.map(p => p.rps)))
  const n = Math.max(2, ...list.map(r => r.points.length))
  const lines = list.map((r, i) => `<polyline fill="none" stroke="${COLORS[i]}" stroke-width="2" points="${r.points.map((p, j) => `${j * 700 / (n - 1)},${190 - p.rps / max * 170}`).join(' ')}"/>`).join('')
  return '<h3>Req/s ao longo do tempo</h3>' + svg(210, `${lines}<text x="0" y="12">${fmt(max)} req/s</text><text x="0" y="207">0 s</text><text x="700" y="207" text-anchor="end">${n} s</text>`)
}

const selected = () => runs.filter(r => picked.has(r.id)).reverse()
const tolerance = () => Math.max(1, Number($('tolerance').value) || 10) / 100
function comparison (list) {
  if (!list.length) return '<p>Marque de 1 a 6 testes para comparar.</p>'
  const rows = list.map((r, i) => {
    const s = best(r), a = analyze(r, tolerance())
    return `<tr><td style="color:${COLORS[i]}">#${i + 1}<td>${esc(label(r))}<br><small>${esc(r.method)} ${esc(r.url)}, ${r.stages.map(x => x.connections).join('/')} conexões, ${r.duration} s</small><td>${fmt(s.rps)}<td>${fmt(s.latency.p99)}<td>${fmt(failures(s))}<td>${status(r)}<td>${a.state}<br><small>${a.notes.map(esc).join('<br>')}</small></tr>`
  }).join('')
  const mixed = list.some(r => differences(list[0], r).length)
  return (mixed ? '<p><strong>Atenção: há testes com configurações diferentes. Compare com cautela.</strong></p>' : '') +
    `<div class="scroll"><table><tr><th>Nº<th>Teste<th>Req/s<th>p99 (ms)<th>Falhas<th>Critérios<th>Histórico</tr>${rows}</table></div><p><small>Valores do degrau com maior req/s de cada teste.</small></p>` +
    bars(list, 'Req/s', s => s.rps) + bars(list, 'Latência média (ms)', s => s.latency.average) +
    bars(list, 'Latência p99 (ms)', s => s.latency.p99) + bars(list, 'Falhas', failures) + timeline(list)
}

function report () {
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Relatório de performance</title>
<style>body{font:14px system-ui;max-width:800px;margin:auto;padding:24px;color:#111;background:#fff}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ccc;padding:5px;text-align:left;vertical-align:top}svg,tr{break-inside:avoid}h3{break-after:avoid}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}</style>
<h1>Relatório de performance</h1><p>Gerado em ${new Date().toLocaleString('pt-BR')}. Tolerância de regressão: ${fmt(tolerance() * 100)}%.</p>${comparison(selected())}`
}

function renderAnalysis () {
  for (const id of picked) if (!runs.some(r => r.id === id)) picked.delete(id)
  $('pick').replaceChildren(...runs.map(r => {
    const line = el('label'), box = el('input')
    box.type = 'checkbox'; box.checked = picked.has(r.id); box.style.width = 'auto'
    box.onchange = () => {
      if (box.checked && picked.size >= 6) { box.checked = false; return }
      box.checked ? picked.add(r.id) : picked.delete(r.id)
      renderAnalysis()
    }
    const a = analyze(r, tolerance())
    line.append(box, ' ' + label(r) + ': ', el('span', a.state, a.state === 'Regressão' ? 'bad' : a.state === 'Melhorou' ? 'good' : ''))
    line.title = a.notes.join('\n')
    return line
  }))
  $('compare').innerHTML = comparison(selected())
  $('html').disabled = $('pdf').disabled = !picked.size
}

$('tolerance').oninput = renderAnalysis
$('html').onclick = () => {
  const a = el('a')
  a.href = URL.createObjectURL(new Blob([report()], { type: 'text/html' }))
  a.download = 'relatorio-performance.html'
  a.click()
  URL.revokeObjectURL(a.href)
}
$('pdf').onclick = () => {
  const w = window.open('', '_blank')
  if (!w) { $('msg').textContent = 'Permita pop-ups para gerar o PDF.'; return }
  w.document.write(report())
  w.document.close()
  w.focus()
  w.print()
}
const baseLoad = loadHistory
loadHistory = async () => { await baseLoad(); renderAnalysis() }
