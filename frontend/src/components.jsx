import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

/** Atrasa a atualização de um valor digitado para evitar requisições a cada tecla. */
export function useDebounce(value, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

/** Busca dados da API e recarrega quando a rota/params mudam. */
export function useFetch(path, params) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const key = path ? path + JSON.stringify(params ?? {}) : null

  const reload = useCallback(async () => {
    if (!path) return
    setLoading(true)
    setError(null)
    try {
      setData(await api.get(path, params))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    if (path) reload()
    else { setData(null); setLoading(false) }
  }, [reload, path])

  return { data, loading, error, reload, setData }
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}

export function Alert({ type = 'error', children, onClose }) {
  if (!children) return null
  return (
    <div className={`alert alert-${type}`}>
      <span>{children}</span>
      {onClose && <button className="btn-icon" onClick={onClose} aria-label="Fechar">✕</button>}
    </div>
  )
}

export function Loading() {
  return <div className="loading"><span className="spinner" /> Carregando…</div>
}

/** Tabela genérica: columns = [{ key, label, render?, align?, className? }] */
export function DataTable({ columns, rows, rowKey, empty = 'Nenhum registro encontrado.', rowClass }) {
  if (!rows) return null
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align }}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={columns.length} className="empty">{empty}</td></tr>
          )}
          {rows.map((r, i) => (
            <tr key={rowKey ? r[rowKey] : i} className={rowClass?.(r)}>
              {columns.map((c) => (
                <td key={c.key} style={{ textAlign: c.align }} className={c.className}>
                  {c.render ? c.render(r) : (r[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="btn-icon" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

const toFormValue = (v) => (v === null || v === undefined ? '' : v)

/**
 * Formulário genérico.
 * fields = [{ name, label, type: text|number|date|time|select|checkbox, options, required, step, min, max, show(values) }]
 */
export function EntityForm({ fields, initial = {}, onSubmit, onCancel, submitLabel = 'Salvar' }) {
  const [values, setValues] = useState(() => {
    const v = {}
    fields.forEach((f) => {
      v[f.name] = f.type === 'checkbox' ? (initial[f.name] ?? f.default ?? false) : toFormValue(initial[f.name] ?? f.default)
    })
    return v
  })
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const set = (name, value) => setValues((old) => ({ ...old, [name]: value }))
  const visible = fields.filter((f) => !f.show || f.show(values))

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    const payload = {}
    visible.forEach((f) => {
      let v = values[f.name]
      if (f.type === 'checkbox') v = Boolean(v)
      else if (v === '') v = null
      else if (f.type === 'number' || f.numeric) v = Number(v)
      else if (f.type === 'time' && v && v.length === 5) v = `${v}:00`
      payload[f.name] = v
    })
    setSaving(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <Alert onClose={() => setError(null)}>{error}</Alert>
      <div className="form-grid">
        {visible.map((f) => (
          <label key={f.name} className={`field ${f.type === 'checkbox' ? 'field-check' : ''} ${f.full ? 'field-full' : ''}`}>
            {f.type !== 'checkbox' && <span>{f.label}{f.required && <em> *</em>}</span>}
            {f.type === 'select' ? (
              <select value={values[f.name]} required={f.required} onChange={(e) => set(f.name, e.target.value)} disabled={f.disabled}>
                <option value="">Selecione…</option>
                {(typeof f.options === 'function' ? f.options(values) : f.options).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            ) : f.type === 'checkbox' ? (
              <>
                <input type="checkbox" checked={values[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
                <span>{f.label}</span>
              </>
            ) : (
              <input
                type={f.type || 'text'}
                value={values[f.name]}
                required={f.required}
                step={f.step}
                min={f.min}
                max={f.max}
                placeholder={f.placeholder}
                disabled={f.disabled}
                onChange={(e) => set(f.name, e.target.value)}
              />
            )}
            {f.help && <small>{typeof f.help === 'function' ? f.help(values) : f.help}</small>}
          </label>
        ))}
      </div>
      <div className="form-actions">
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancelar</button>}
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Salvando…' : submitLabel}</button>
      </div>
    </form>
  )
}

/** Botões padrão de editar/excluir de uma linha. */
export function RowActions({ onEdit, onDelete, children }) {
  return (
    <div className="row-actions">
      {children}
      {onEdit && <button className="btn btn-sm" onClick={onEdit}>Editar</button>}
      {onDelete && <button className="btn btn-sm btn-danger" onClick={onDelete}>Excluir</button>}
    </div>
  )
}

/**
 * Hook com o fluxo padrão de CRUD: abrir modal de criação/edição, salvar e excluir.
 */
export function useCrud({ basePath, idKey, reload, entityLabel }) {
  const [editing, setEditing] = useState(null) // null = fechado | {} = novo | obj = edição
  const [removing, setRemoving] = useState(null) // null = fechado | { row, descricao }
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)

  async function save(payload) {
    if (editing?.[idKey]) {
      await api.put(`${basePath}/${editing[idKey]}`, payload)
      setMessage(`${entityLabel} atualizado(a) com sucesso.`)
    } else {
      await api.post(basePath, payload)
      setMessage(`${entityLabel} cadastrado(a) com sucesso.`)
    }
    setEditing(null)
    reload()
  }

  function remove(row, descricao) {
    setRemoving({ row, descricao })
  }

  function cancelRemove() {
    if (!deleting) setRemoving(null)
  }

  async function confirmRemove() {
    if (!removing) return
    setDeleting(true)
    try {
      await api.del(`${basePath}/${removing.row[idKey]}`)
      setMessage(`${entityLabel} excluído(a).`)
      setRemoving(null)
      reload()
    } catch (e) {
      setError(e.message)
      setRemoving(null)
    } finally {
      setDeleting(false)
    }
  }

  return {
    editing,
    setEditing,
    removing,
    deleting,
    save,
    remove,
    cancelRemove,
    confirmRemove,
    message,
    setMessage,
    error,
    setError,
  }
}
