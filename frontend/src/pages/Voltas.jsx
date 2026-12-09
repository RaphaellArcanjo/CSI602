import { useState } from 'react'
import { formatData, formatMs, TIPOS_SESSAO } from '../api'
import { Alert, DataTable, EntityForm, Loading, Modal, PageHeader, RowActions, useCrud, useFetch } from '../components'
import ConfirmModal from '../components/ConfirmModal'

const fields = (sessoes, pilotos, veiculos) => [
  {
    name: 'id_sessao', label: 'Sessão', type: 'select', required: true, numeric: true, full: true,
    options: sessoes.map((s) => ({
      value: s.id_sessao,
      label: `#${s.id_sessao} — ${s.nome_circuito} · ${TIPOS_SESSAO[s.tipo_sessao]} (${formatData(s.data)})`,
    })),
  },
  {
    name: 'id_piloto', label: 'Piloto', type: 'select', required: true, numeric: true,
    options: pilotos.map((p) => ({ value: p.id_piloto, label: p.nome })),
  },
  {
    name: 'id_veiculo', label: 'Veículo (precisa estar vinculado ao piloto)', type: 'select', required: true, numeric: true,
    options: veiculos.map((v) => ({
      value: v.id_veiculo,
      label: `${v.modelo} (${v.codigo_chassi || v.software})`,
    })),
  },
  { name: 'numero_volta', label: 'Número da volta', type: 'number', min: 1, required: true, placeholder: '1' },
  { name: 'velocidade_maxima_kmh', label: 'Velocidade máxima (km/h)', type: 'number', step: '0.1', min: '1', placeholder: '328.5' },
  { name: 'tempo_s1_ms', label: 'Setor 1 (ms)', type: 'number', min: 1, required: true, placeholder: '18100' },
  { name: 'tempo_s2_ms', label: 'Setor 2 (ms)', type: 'number', min: 1, required: true, placeholder: '35200' },
  {
    name: 'tempo_s3_ms', label: 'Setor 3 (ms)', type: 'number', min: 1, required: true, placeholder: '17900',
    help: (v) => {
      const total = Number(v.tempo_s1_ms || 0) + Number(v.tempo_s2_ms || 0) + Number(v.tempo_s3_ms || 0)
      return total > 0 ? `Tempo total calculado: ${formatMs(total)} (${total} ms)` : 'O tempo total da volta é S1 + S2 + S3'
    },
  },
  { name: 'volta_valida', label: 'Volta válida (dentro dos limites de pista)', type: 'checkbox', default: true },
]

export default function Voltas() {
  const [filtro, setFiltro] = useState({ id_sessao: '', id_piloto: '', id_circuito: '', tipo_veiculo: '', apenas_validas: false, limite: 100 })
  const sessoes = useFetch('/sessoes')
  const pilotos = useFetch('/pilotos')
  const circuitos = useFetch('/circuitos')
  const veiculos = useFetch('/veiculos')
  const { data, loading, error, reload } = useFetch('/telemetria/voltas', filtro)
  const crud = useCrud({ basePath: '/voltas', idKey: 'id_volta', reload, entityLabel: 'Volta' })

  const setF = (k, v) => setFiltro((old) => ({ ...old, [k]: v }))

  return (
    <>
      <PageHeader title="Voltas Cronometradas" subtitle="Registro e consulta das voltas cronometradas e tempos por setor">
        <button className="btn btn-primary" onClick={() => crud.setEditing({ volta_valida: true })}>+ Nova volta</button>
      </PageHeader>
      <Alert type="success" onClose={() => crud.setMessage(null)}>{crud.message}</Alert>
      <Alert onClose={() => crud.setError(null)}>{error || crud.error}</Alert>

      <div className="filters card">
        <label className="field">
          <span>Circuito</span>
          <select value={filtro.id_circuito} onChange={(e) => setF('id_circuito', e.target.value)}>
            <option value="">Todos</option>
            {circuitos.data?.map((c) => <option key={c.id_circuito} value={c.id_circuito}>{c.nome}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Sessão</span>
          <select value={filtro.id_sessao} onChange={(e) => setF('id_sessao', e.target.value)}>
            <option value="">Todas</option>
            {sessoes.data?.map((s) => (
              <option key={s.id_sessao} value={s.id_sessao}>
                #{s.id_sessao} — {s.nome_circuito} ({TIPOS_SESSAO[s.tipo_sessao]})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Piloto</span>
          <select value={filtro.id_piloto} onChange={(e) => setF('id_piloto', e.target.value)}>
            <option value="">Todos</option>
            {pilotos.data?.map((p) => <option key={p.id_piloto} value={p.id_piloto}>{p.nome}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Tipo de veículo</span>
          <select value={filtro.tipo_veiculo} onChange={(e) => setF('tipo_veiculo', e.target.value)}>
            <option value="">Todos</option>
            <option value="REAL">Real</option>
            <option value="SIMULADOR">Simulador</option>
          </select>
        </label>
        <label className="field field-check">
          <input type="checkbox" checked={filtro.apenas_validas} onChange={(e) => setF('apenas_validas', e.target.checked)} />
          <span>Apenas voltas válidas</span>
        </label>
      </div>

      <section className="card">
        {loading ? <Loading /> : (
          <DataTable
            rows={data}
            rowKey="id_volta"
            rowClass={(r) => (!r.volta_valida ? 'row-invalid' : '')}
            columns={[
              { key: 'sessao', label: 'Sessão', render: (r) => <span title={r.circuito}>{TIPOS_SESSAO[r.tipo_sessao]} · #{r.id_sessao}</span> },
              { key: 'piloto', label: 'Piloto' },
              {
                key: 'veiculo', label: 'Veículo',
                render: (r) => <>{r.modelo} <span className="muted">({r.codigo_chassi || r.software})</span></>,
              },
              { key: 'numero_volta', label: 'Volta', align: 'right' },
              { key: 's1', label: 'S1', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s1_ms / 1000).toFixed(3)}s` },
              { key: 's2', label: 'S2', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s2_ms / 1000).toFixed(3)}s` },
              { key: 's3', label: 'S3', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s3_ms / 1000).toFixed(3)}s` },
              { key: 'total', label: 'Tempo total', align: 'right', className: 'mono highlight', render: (r) => formatMs(r.tempo_volta_ms) },
              { key: 'vmax', label: 'V. máx.', align: 'right', render: (r) => (r.velocidade_maxima_kmh ? `${r.velocidade_maxima_kmh} km/h` : '—') },
              {
                key: 'valida', label: 'Status',
                render: (r) => <span className={`tag ${r.volta_valida ? 'tag-ok' : 'tag-bad'}`}>{r.volta_valida ? 'Válida' : 'Inválida'}</span>,
              },
              {
                key: 'acoes', label: '', align: 'right',
                render: (r) => <RowActions onEdit={() => crud.setEditing(r)} onDelete={() => crud.remove(r, `a volta #${r.numero_volta} de ${r.piloto}`)} />,
              },
            ]}
          />
        )}
      </section>

      {crud.editing && sessoes.data && pilotos.data && veiculos.data && (
        <Modal title={crud.editing.id_volta ? 'Editar volta' : 'Registrar nova volta'} onClose={() => crud.setEditing(null)} wide>
          <EntityForm
            fields={fields(sessoes.data, pilotos.data, veiculos.data)}
            initial={crud.editing}
            onSubmit={crud.save}
            onCancel={() => crud.setEditing(null)}
          />
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(crud.removing)}
        title="Excluir volta"
        message={crud.removing ? `Tem certeza que deseja excluir ${crud.removing.descricao}?` : ''}
        confirmLabel="Excluir"
        loading={crud.deleting}
        onConfirm={crud.confirmRemove}
        onCancel={crud.cancelRemove}
      />
    </>
  )
}
