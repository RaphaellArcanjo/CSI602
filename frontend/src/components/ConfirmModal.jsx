import { useEffect } from 'react'

/**
 * Modal reutilizável de confirmação para ações destrutivas (exclusões e desvínculos).
 * Segue a identidade visual da aplicação (variáveis CSS de styles.css).
 */
export default function ConfirmModal({
  open = true,
  title = 'Confirmar exclusão',
  message,
  cascade = false,
  cascadeNote = 'Os registros dependentes também serão removidos automaticamente.',
  confirmLabel = 'Excluir',
  cancelLabel = 'Cancelar',
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) {
        e.stopImmediatePropagation()
        onCancel?.()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, loading, onCancel])

  if (!open) return null

  return (
    <div
      className="modal-backdrop confirm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onMouseDown={() => !loading && onCancel?.()}
    >
      <div className="modal confirm-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="confirm-modal-title">{title}</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onCancel}
            disabled={loading}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <p className="confirm-message">{message}</p>

          {cascade && (
            <div className="confirm-cascade">
              <span className="tag tag-bad mono">ON DELETE CASCADE</span>
              <span>{cascadeNote}</span>
            </div>
          )}

          <div className="form-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onCancel}
              disabled={loading}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onConfirm}
              disabled={loading}
            >
              {loading ? 'Processando…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
