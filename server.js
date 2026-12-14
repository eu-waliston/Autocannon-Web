'use strict'
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { performance } = require('node:perf_hooks')
const autocannon = require('autocannon')

const PORT = Number(process.env.UI_PORT) || 4000
const HISTORY = path.join(__dirname, 'history.json')
const clients = new Set()
let job = null
let history = []
try { history = JSON.parse(fs.readFileSync(HISTORY, 'utf8')).map(r => r.stages ? r : { ...r, stages: [r] }) } catch {}

const save = () => fs.writeFile(HISTORY, JSON.stringify(history), e => e && console.error(e.message))
const emit = (res, type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
const broadcast = (type, data) => clients.forEach(res => emit(res, type, data))
const json = (res, code, data) => {
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify(data))
}
function int (value, name, min, max) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name}: use um inteiro de ${min} a ${max}`)
  return n
}
const limit = v => v === '' || v == null ? null : int(v, 'Critério', 0, 1e9)

function parse (b) {
  const url = new URL(b.url)
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('A URL deve começar com http:// ou https://')
  const headers = {}
  for (const line of String(b.headers || '').split('\n').filter(l => l.trim())) {
    const i = line.indexOf(':')
    if (i < 1) throw new Error(`Cabeçalho inválido: ${line}`)
    headers[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  const opts = {
    url: url.href,
    method: b.method || 'GET',
    duration: int(b.duration, 'Duração', 1, 600),
    pipelining: int(b.pipelining, 'Pipelining', 1, 100),
    headers
  }
  if (b.body) opts.body = String(b.body)
  if (b.rate) opts.overallRate = int(b.rate, 'Taxa', 1, 1000000)
  const routes = String(b.routes || '').split('\n').filter(l => l.trim())
  if (routes.length) {
    opts.requests = routes.map(line => {
      const m = line.trim().match(/^([A-Z]+)\s+(\/\S*)\s*(.*)$/)
      if (!m) throw new Error(`Rota inválida: ${line}`)
      return { method: m[1], path: m[2], ...(m[3] && { body: m[3] }) }
    })
  }
  if (b.har) {
    if (!b.har.log?.entries?.some(e => new URL(e.request.url).origin === url.origin)) throw new Error('O HAR não tem requisições para a origem da URL')
    opts.har = b.har
    delete opts.requests
  }
  const steps = String(b.connections).split(',').map(v => int(v.trim(), 'Conexões', 1, 1000))
  if (steps.length > 10) throw new Error('Use no máximo 10 degraus')
  return {
    opts,
    steps,
    warmup: int(b.warmup || 0, 'Aquecimento', 0, 120),
    criteria: { p99: limit(b.maxP99), failures: limit(b.maxFailures), rps: limit(b.minRps) }
  }
}

function verdict (s, c) {
  if (Object.values(c).every(v => v === null)) return null
  return (c.p99 === null || s.latency.p99 <= c.p99) &&
    (c.failures === null || s.errors + s.non2xx <= c.failures) &&
    (c.rps === null || s.rps >= c.rps)
}

function stage (current, opts, onPoint) {
  return new Promise((resolve, reject) => {
    let sum = 0; let count = 0; let failed = 0
    let elu = performance.eventLoopUtilization()
    const instance = autocannon(opts, (err, r) => err ? reject(err) : resolve(r))
    current.instance = instance
    instance.on('response', (client, status, size, time) => {
      sum += time; count++
      if (status < 200 || status > 299) failed++
    })
    instance.on('reqError', () => failed++)
    instance.on('tick', ({ counter, bytes }) => {
      const now = performance.eventLoopUtilization()
      const cpu = performance.eventLoopUtilization(now, elu).utilization * 100
      elu = now
      onPoint({ rps: counter, bytes, latency: count ? sum / count : null, failed, cpu, connections: opts.connections })
      sum = count = failed = 0
    })
  })
}

async function run (current, { opts, steps, warmup, criteria }) {
  const stages = []
  if (warmup) {
    broadcast('phase', current.phase = `Aquecendo por ${warmup} s (resultados descartados)`)
    await stage(current, { ...opts, connections: steps[0], duration: warmup }, () => {})
  }
  for (const connections of steps) {
    if (current.stopped) break
    broadcast('phase', current.phase = `Testando com ${connections} conexões`)
    const points = []
    const r = await stage(current, { ...opts, connections }, p => {
      points.push(p); current.points.push(p); broadcast('tick', p)
    })
    const s = {
      connections,
      elapsed: r.duration,
      total: r.requests.total,
      rps: r.requests.average,
      bytes: r.throughput.average,
      latency: r.latency,
      errors: r.errors,
      non2xx: r.non2xx,
      codes: r.statusCodeStats,
      cpu: points.reduce((a, p) => a + p.cpu, 0) / (points.length || 1)
    }
    s.pass = verdict(s, criteria)
    stages.push(s)
  }
  if (!stages.length) throw new Error('Teste interrompido no aquecimento; nada foi salvo')
  const done = { ...current.meta, id: Date.now(), interrupted: current.stopped, stages, points: current.points }
  history = [done, ...history].slice(0, 200)
  save()
  job = null
  broadcast('done', done)
}

function start (input) {
  const plan = parse(input)
  const { url, method, duration, pipelining, overallRate } = plan.opts
  job = {
    meta: { title: String(input.title || '').slice(0, 80), url, method, duration, pipelining, rate: overallRate || null, warmup: plan.warmup, criteria: plan.criteria, config: input },
    points: [],
    stopped: false
  }
  run(job, plan).catch(err => { job = null; broadcast('fail', { error: err.message }) })
}

async function readBody (req) {
  const chunks = []; let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 5e6) throw new Error('Requisição grande demais (máximo 5 MB)')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}')
}

http.createServer(async (req, res) => {
  // Aceita só o host local (evita DNS rebinding)
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return json(res, 403, { error: 'Host não permitido' })
  const route = `${req.method} ${req.url}`
  try {
    // Exigir JSON impede que outros sites disparem testes pelo seu navegador
    if (req.method === 'POST' && req.headers['content-type'] !== 'application/json') return json(res, 415, { error: 'Envie JSON' })
    if (route === 'GET /') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')))
    }
    if (route === 'GET /analysis.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' })
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'analysis.js')))
    }
    if (route === 'GET /api/history') return json(res, 200, history)
    if (route === 'GET /api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return emit(res, 'state', job && { meta: job.meta, points: job.points, phase: job.phase })
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'Não encontrado' })
    const input = await readBody(req)
    if (route === 'POST /api/run') {
      if (job) return json(res, 409, { error: 'Já existe um teste em andamento' })
      start(input)
    } else if (route === 'POST /api/stop') {
      if (job) { job.stopped = true; job.instance?.stop() }
    } else if (route === 'POST /api/delete') {
      history = history.filter(r => r.id !== input.id)
      save()
    } else return json(res, 404, { error: 'Não encontrado' })
    json(res, 200, { ok: true })
  } catch (err) {
    json(res, 400, { error: err.message })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`autocannon-web em http://localhost:${PORT}`))
