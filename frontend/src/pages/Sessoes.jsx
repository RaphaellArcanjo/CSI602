import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatData, TIPOS_SESSAO } from '../api'
import { Alert, DataTable, EntityForm, Loading, Modal, PageHeader, RowActions, useCrud, useFetch } from '../components'
import ConfirmModal from '../components/ConfirmModal'

const TIPO_OPTS = Object.entries(TIPOS_SESSAO).map(([value, label]) => ({ value, label }))
const CLIMA_OPTS = ['Ensolarado', 'Nublado', 'Chuva', 'Chuva forte', 'Simulada - Seco', 'Simulada - Chuva'].map((c) => ({ value: c, label: c }))

const fields = (circuitos) => [
  { name: 'id_circuito', label: 'Circuito', type: 'select', required: true, numeric: true, full: true, options: circuitos.map((c) => ({ value: c.id_circuito, label: c.nome })) },
  { name: 'tipo_sessao', label: 'Tipo de sessão', type: 'select', required: true, options: TIPO_OPTS },
  { name: 'condicao_climatica', label: 'Condição climática', type: 'select', options: CLIMA_OPTS },
  { name: 'data', label: 'Data', type: 'date', required: true },
  { name: 'inicio_hora', label: 'Hora de início', type: 'time' },
  { name: 'temperatura_asfalto_celsius', label: 'Temp. asfalto (°C)', type: 'number', step: '0.1' },
  { name: 'temperatura_ar_celsius', label: 'Temp. ar (°C)', type: 'number', step: '0.1' },
]

export default function Sessoes() {
  const [filtro, setFiltro] = useState({ id_circuito: '', tipo_sessao: '', condicao_climatica: '' })
  const circuitos = useFetch('/circuitos')
  const { data, loading, error, reload } = useFetch('/sessoes', filtro)
  const crud = useCrud({ basePath: '/sessoes', idKey: 'id_sessao', reload, entityLabel: 'Sessão' })
  const temFiltro = Boolean(filtro.id_circuito || filtro.tipo_sessao || filtro.condicao_climatica)

  return (
    <>
      <PageHeader title="Sessões" subtitle="Treinos, classificações e corridas realizados em cada circuito">
        <button className="btn btn-primary" onClick={() => crud.setEditing({})}>+ Nova sessão</button>
      </PageHeader>
      <Alert type="success" onClose={() => crud.setMessage(null)}>{crud.message}</Alert>
      <Alert onClose={() => crud.setError(null)}>{error || crud.error}</Alert>

      <div className="filters card">
        <label className="field">
          <span>Circuito</span>
          <select value={filtro.id_circuito} onChange={(e) => setFiltro({ ...filtro, id_circuito: e.target.value })}>
            <option value="">Todos</option>
            {circuitos.data?.map((c) => <option key={c.id_circuito} value={c.id_circuito}>{c.nome}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Tipo de sessão</span>
          <select value={filtro.tipo_sessao} onChange={(e) => setFiltro({ ...filtro, tipo_sessao: e.target.value })}>
            <option value="">Todos</option>
            {TIPO_OPTS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Condição climática</span>
          <select value={filtro.condicao_climatica} onChange={(e) => setFiltro({ ...filtro, condicao_climatica: e.target.value })}>
            <option value="">Todas</option>
            {CLIMA_OPTS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        {temFiltro && (
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setFiltro({ id_circuito: '', tipo_sessao: '', condicao_climatica: '' })}
          >
            ✕ Limpar
          </button>
        )}
      </div>

      <section className="card">
        {loading ? <Loading /> : (
          <DataTable
            rows={data}
            rowKey="id_sessao"
            empty="Nenhuma sessão encontrada para os filtros aplicados."
            columns={[
              { key: 'id_sessao', label: 'ID', className: 'muted' },
              { key: 'data', label: 'Data', render: (r) => `${formatData(r.data)} ${r.inicio_hora ? r.inicio_hora.slice(0, 5) : ''}` },
              { key: 'tipo_sessao', label: 'Tipo', render: (r) => <span className={`tag tag-${r.tipo_sessao.toLowerCase()}`}>{TIPOS_SESSAO[r.tipo_sessao]}</span> },
              { key: 'nome_circuito', label: 'Circuito' },
              { key: 'condicao_climatica', label: 'Clima' },
              { key: 'temp', label: 'Asfalto / Ar', render: (r) => `${r.temperatura_asfalto_celsius ?? '—'}°C / ${r.temperatura_ar_celsius ?? '—'}°C` },
              {
                key: 'acoes', label: '', align: 'right',
                render: (r) => (
                  <RowActions onEdit={() => crud.setEditing(r)} onDelete={() => crud.remove(r, `a sessão #${r.id_sessao} e todas as suas voltas`)}>
                    <Link className="btn btn-sm btn-ghost" to={`/ranking?sessao=${r.id_sessao}`}>Ranking</Link>
                  </RowActions>
                ),
              },
            ]}
          />
        )}
      </section>

      {crud.editing && circuitos.data && (
        <Modal title={crud.editing.id_sessao ? 'Editar sessão' : 'Nova sessão'} onClose={() => crud.setEditing(null)}>
          <EntityForm fields={fields(circuitos.data)} initial={crud.editing} onSubmit={crud.save} onCancel={() => crud.setEditing(null)} />
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(crud.removing)}
        title="Excluir sessão"
        message={crud.removing ? `Tem certeza que deseja excluir ${crud.removing.descricao}?` : ''}
        cascade
        cascadeNote="Todas as voltas cronometradas desta sessão também serão removidas."
        confirmLabel="Excluir"
        loading={crud.deleting}
        onConfirm={crud.confirmRemove}
        onCancel={crud.cancelRemove}
      />
    </>
  )
}
