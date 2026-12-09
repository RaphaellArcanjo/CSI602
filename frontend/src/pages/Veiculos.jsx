import { useState } from 'react'
import { api } from '../api'
import { Alert, DataTable, EntityForm, Loading, Modal, PageHeader, RowActions, useCrud, useDebounce, useFetch } from '../components'
import ConfirmModal from '../components/ConfirmModal'

const fields = (editando) => [
  { name: 'modelo', label: 'Modelo', required: true, full: true, placeholder: 'Ferrari SF-24' },
  {
    name: 'tipo_veiculo', label: 'Tipo', type: 'select', required: true, disabled: editando,
    options: [{ value: 'REAL', label: 'Real (carro físico)' }, { value: 'SIMULADOR', label: 'Simulador' }],
    help: editando ? 'O tipo não pode ser alterado após o cadastro.' : 'Define em qual tabela filha (Real ou Simulador) os dados serão gravados.',
  },
  { name: 'ano_fabricacao', label: 'Ano de fabricação', type: 'number', min: 1950, max: 2100, placeholder: '2024' },
  { name: 'peso', label: 'Peso (kg)', type: 'number', step: '0.1', min: '0.1', placeholder: '798' },
  // Atributos da especialização Real
  { name: 'codigo_chassi', label: 'Código do chassi', required: true, placeholder: 'SF24-16', show: (v) => v.tipo_veiculo === 'REAL' },
  { name: 'km_acumulada', label: 'Km acumulada', type: 'number', step: '0.1', min: '0', placeholder: '0', show: (v) => v.tipo_veiculo === 'REAL' },
  // Atributos da especialização Simulador
  { name: 'software', label: 'Software', required: true, placeholder: 'rFactor Pro', show: (v) => v.tipo_veiculo === 'SIMULADOR' },
]

function GerenciarConduz({ veiculo, onChange }) {
  const vinculados = useFetch(`/veiculos/${veiculo.id_veiculo}/pilotos`)
  const pilotos = useFetch('/pilotos')
  const [selecionado, setSelecionado] = useState('')
  const [erro, setErro] = useState(null)
  const [removendo, setRemovendo] = useState(null)
  const [desvinculando, setDesvinculando] = useState(false)

  const disponiveis = (pilotos.data || []).filter((p) => !(vinculados.data || []).some((v) => v.id_piloto === p.id_piloto))

  async function vincular(e) {
    e.preventDefault()
    setErro(null)
    try {
      await api.post(`/veiculos/${veiculo.id_veiculo}/pilotos/${selecionado}`)
      setSelecionado('')
      vinculados.reload()
      onChange?.()
    } catch (err) { setErro(err.message) }
  }

  async function confirmarDesvinculo() {
    if (!removendo) return
    setDesvinculando(true)
    try {
      await api.del(`/veiculos/${veiculo.id_veiculo}/pilotos/${removendo.id_piloto}`)
      setRemovendo(null)
      vinculados.reload()
    } catch (err) {
      setErro(err.message)
      setRemovendo(null)
    } finally {
      setDesvinculando(false)
    }
  }

  return (
    <>
      <p className="muted">Um veículo pode ser conduzido por vários pilotos (titular, reserva ou substituto).</p>
      <Alert onClose={() => setErro(null)}>{erro || vinculados.error}</Alert>
      <form className="inline-form" onSubmit={vincular}>
        <select value={selecionado} onChange={(e) => setSelecionado(e.target.value)} required>
          <option value="">Selecione um piloto…</option>
          {disponiveis.map((p) => <option key={p.id_piloto} value={p.id_piloto}>{p.nome}</option>)}
        </select>
        <button className="btn btn-primary" type="submit">Vincular</button>
      </form>
      {vinculados.loading ? <Loading /> : (
        <DataTable
          rows={vinculados.data}
          rowKey="id_piloto"
          empty="Nenhum piloto vinculado."
          columns={[
            { key: 'nome', label: 'Piloto' },
            { key: 'nacionalidade', label: 'Nacionalidade' },
            { key: 'acoes', label: '', align: 'right', render: (p) => <button className="btn btn-sm btn-danger" onClick={() => setRemovendo(p)}>Remover</button> },
          ]}
        />
      )}
      <ConfirmModal
        open={Boolean(removendo)}
        title="Remover vínculo"
        message={
          removendo
            ? `Tem certeza que deseja remover o vínculo de ${removendo.nome} com "${veiculo.modelo}"? As voltas já registradas permanecem no histórico.`
            : ''
        }
        confirmLabel="Remover"
        loading={desvinculando}
        onConfirm={confirmarDesvinculo}
        onCancel={() => !desvinculando && setRemovendo(null)}
      />
    </>
  )
}

export default function Veiculos() {
  const [tipo, setTipo] = useState('')
  const [busca, setBusca] = useState('')
  const buscaDebounced = useDebounce(busca)
  const { data, loading, error, reload } = useFetch('/veiculos', {
    tipo_veiculo: tipo,
    busca: buscaDebounced.trim(),
  })
  const crud = useCrud({ basePath: '/veiculos', idKey: 'id_veiculo', reload, entityLabel: 'Veículo' })
  const [conduz, setConduz] = useState(null)

  return (
    <>
      <PageHeader title="Veículos" subtitle="Cadastro de carros reais de pista e simuladores">
        <button className="btn btn-primary" onClick={() => crud.setEditing({ tipo_veiculo: 'REAL' })}>+ Novo veículo</button>
      </PageHeader>
      <Alert type="success" onClose={() => crud.setMessage(null)}>{crud.message}</Alert>
      <Alert onClose={() => crud.setError(null)}>{error || crud.error}</Alert>

      <div className="filters card">
        <div className="tabs" style={{ marginBottom: 0 }}>
          {[['', 'Todos'], ['REAL', 'Reais'], ['SIMULADOR', 'Simuladores']].map(([v, l]) => (
            <button key={v} className={`tab ${tipo === v ? 'active' : ''}`} onClick={() => setTipo(v)}>{l}</button>
          ))}
        </div>
        <label className="field field-grow">
          <span>Buscar por modelo, chassi ou software</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Ferrari, SF24-55, rFactor…" />
        </label>
        {(tipo || busca) && (
          <button type="button" className="btn btn-sm btn-danger" onClick={() => { setTipo(''); setBusca('') }}>
            ✕ Limpar
          </button>
        )}
      </div>

      <section className="card">
        {loading ? <Loading /> : (
          <DataTable
            rows={data}
            rowKey="id_veiculo"
            empty="Nenhum veículo encontrado para os filtros aplicados."
            columns={[
              { key: 'id_veiculo', label: 'ID', className: 'muted' },
              { key: 'modelo', label: 'Modelo' },
              { key: 'tipo_veiculo', label: 'Tipo', render: (r) => <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span> },
              { key: 'ano_fabricacao', label: 'Ano' },
              { key: 'peso', label: 'Peso', align: 'right', render: (r) => (r.peso ? `${r.peso} kg` : '—') },
              {
                key: 'esp', label: 'Chassi / Software',
                render: (r) => (r.tipo_veiculo === 'REAL'
                  ? <><span className="mono">{r.codigo_chassi}</span> <span className="muted">· {r.km_acumulada?.toLocaleString('pt-BR')} km</span></>
                  : r.software),
              },
              {
                key: 'acoes', label: '', align: 'right',
                render: (r) => (
                  <RowActions onEdit={() => crud.setEditing(r)} onDelete={() => crud.remove(r, `o veículo "${r.modelo}"`)}>
                    <button className="btn btn-sm btn-ghost" onClick={() => setConduz(r)}>Pilotos</button>
                  </RowActions>
                ),
              },
            ]}
          />
        )}
      </section>

      {crud.editing && (
        <Modal title={crud.editing.id_veiculo ? 'Editar veículo' : 'Novo veículo'} onClose={() => crud.setEditing(null)}>
          <EntityForm
            fields={fields(Boolean(crud.editing.id_veiculo))}
            initial={crud.editing}
            onSubmit={(p) => crud.save({ ...p, tipo_veiculo: p.tipo_veiculo || crud.editing.tipo_veiculo })}
            onCancel={() => crud.setEditing(null)}
          />
        </Modal>
      )}
      {conduz && (
        <Modal title={`Pilotos do veículo ${conduz.modelo}${conduz.codigo_chassi ? ` (${conduz.codigo_chassi})` : ''}`} onClose={() => setConduz(null)}>
          <GerenciarConduz veiculo={conduz} />
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(crud.removing)}
        title="Excluir veículo"
        message={crud.removing ? `Tem certeza que deseja excluir ${crud.removing.descricao}?` : ''}
        cascade
        cascadeNote="Os dados da especialização (Real/Simulador), vínculos em Conduz e voltas registradas com este veículo também serão removidos."
        confirmLabel="Excluir"
        loading={crud.deleting}
        onConfirm={crud.confirmRemove}
        onCancel={crud.cancelRemove}
      />
    </>
  )
}
