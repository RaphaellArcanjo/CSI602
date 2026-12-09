// Cliente HTTP da API REST. Toda a persistência acontece no back-end,
// que executa SQL puro no PostgreSQL.
const BASE = import.meta.env.VITE_API_URL || '/api'

async function request(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    let msg = data?.detail ?? `Erro ${res.status}`
    if (Array.isArray(msg)) {
      msg = msg.map((e) => `${e.loc?.slice(1).join('.') || 'body'}: ${e.msg.replace('Value error, ', '')}`).join(' | ')
    }
    throw new Error(msg)
  }
  return data
}

const qs = (params = {}) => {
  const p = Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)
  return p.length ? `?${new URLSearchParams(p)}` : ''
}

export const api = {
  get: (path, params) => request('GET', path + qs(params)),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  del: (path) => request('DELETE', path),
}

export function formatMs(ms) {
  if (ms === null || ms === undefined) return '—'
  const total = Math.abs(ms)
  const min = Math.floor(total / 60000)
  const s = ((total % 60000) / 1000).toFixed(3).padStart(6, '0')
  return `${ms < 0 ? '-' : ''}${min}:${s}`
}

export function formatGap(ms) {
  if (ms === null || ms === undefined) return '—'
  if (ms === 0) return 'Líder'
  return `+${(ms / 1000).toFixed(3)}s`
}

export function formatData(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export const TIPOS_SESSAO = { TREINO: 'Treino', CLASSIFICACAO: 'Classificação', CORRIDA: 'Corrida' }
