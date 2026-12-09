import { useState } from 'react'
import { api, formatData } from '../api'
import { Alert, DataTable, EntityForm, Loading, Modal, PageHeader, RowActions, useCrud, useDebounce, useFetch } from '../components'
import ConfirmModal from '../components/ConfirmModal'

const FIELDS = [
  { name: 'nome', label: 'Nome', required: true, full: true, placeholder: 'Ayrton Senna' },
  {
    name: 'licenca', label: 'Licença FIA', type: 'select', required: true,
    options: [
      { value: 'S', label: 'S — Superlicença' },
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
      { value: 'C', label: 'C' },
      { value: 'D', label: 'D' },
    ],
  },
  { name: 'data_nascimento', label: 'Data de nascimento', type: 'date' },
  { name: 'nacionalidade', label: 'Nacionalidade', placeholder: 'Brasil' },
]

function idade(d) {
  if (!d) return '—'
  const n = new Date(d)
  const hoje = new Date()
  let a = hoje.getFullYear() - n.getFullYear()
  if (hoje < new Date(hoje.getFullYear(), n.getMonth(), n.getDate())) a--
  return `${a} anos`
}

function VeiculosDoPiloto({ piloto }) {
  const vinculados = useFetch(`/pilotos/${piloto.id_piloto}/veiculos`)
  const veiculos = useFetch('/veiculos')
  const [selecionado, setSelecionado] = useState('')
  const [erro, setErro] = useState(null)
  const [removendo, setRemovendo] = useState(null)
  const [desvinculando, setDesvinculando] = useState(false)

  const disponiveis = (veiculos.data || []).filter(
    (v) => !(vinculados.data || []).some((x) => x.id_veiculo === v.id_veiculo),
  )

  async function vincular(e) {
    e.preventDefault()
    setErro(null)
    try {
      await api.post(`/veiculos/${selecionado}/pilotos/${piloto.id_piloto}`)
      setSelecionado('')
      vinculados.reload()
    } catch (err) { setErro(err.message) }
  }

  async function confirmarDesvinculo() {
    if (!removendo) return
    setDesvinculando(true)
    try {
      await api.del(`/veiculos/${removendo.id_veiculo}/pilotos/${piloto.id_piloto}`)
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
      <p className="muted">Um piloto pode conduzir vários veículos (carro titular, reserva e simulador).</p>
      <Alert onClose={() => setErro(null)}>{erro || vinculados.error}</Alert>
      <form className="inline-form" onSubmit={vincular}>
        <select value={selecionado} onChange={(e) => setSelecionado(e.target.value)} required>
          <option value="">Selecione um veículo…</option>
          {disponiveis.map((v) => (
            <option key={v.id_veiculo} value={v.id_veiculo}>
              {v.modelo} ({v.codigo_chassi || v.software})
            </option>
          ))}
        </select>
        <button className="btn btn-primary" type="submit">Vincular</button>
      </form>
      {vinculados.loading ? <Loading /> : (
        <DataTable
          rows={vinculados.data}
          rowKey="id_veiculo"
          empty="Este piloto não está vinculado a nenhum veículo."
          columns={[
            { key: 'modelo', label: 'Modelo' },
            { key: 'tipo_veiculo', label: 'Tipo', render: (r) => <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span> },
            { key: 'detalhe', label: 'Chassi / Software', render: (r) => r.codigo_chassi || r.software },
            { key: 'acoes', label: '', align: 'right', render: (v) => <button className="btn btn-sm btn-danger" onClick={() => setRemovendo(v)}>Remover</button> },
          ]}
        />
      )}
      <ConfirmModal
        open={Boolean(removendo)}
        title="Remover vínculo"
        message={
          removendo
            ? `Tem certeza que deseja remover o vínculo do veículo "${removendo.modelo}" (${removendo.codigo_chassi || removendo.software}) com ${piloto.nome}? As voltas já registradas permanecem no histórico.`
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

export default function Pilotos() {
  const [busca, setBusca] = useState('')
  const buscaDebounced = useDebounce(busca)
  const { data, loading, error, reload } = useFetch('/pilotos', { busca: buscaDebounced.trim() })
  const crud = useCrud({ basePath: '/pilotos', idKey: 'id_piloto', reload, entityLabel: 'Piloto' })
  const [verVeiculos, setVerVeiculos] = useState(null)

  return (
    <>
      <PageHeader title="Pilotos" subtitle="Pilotos titulares, reservas e de simulador">
        <button className="btn btn-primary" onClick={() => crud.setEditing({})}>+ Novo piloto</button>
      </PageHeader>
      <Alert type="success" onClose={() => crud.setMessage(null)}>{crud.message}</Alert>
      <Alert onClose={() => crud.setError(null)}>{error || crud.error}</Alert>

      <div className="filters card">
        <label className="field field-grow">
          <span>Buscar piloto (nome ou nacionalidade)</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Verstappen, Brasil, Reino Unido…" />
        </label>
        {busca && (
          <button type="button" className="btn btn-sm btn-danger" onClick={() => setBusca('')}>✕ Limpar</button>
        )}
      </div>

      <section className="card">
        {loading ? <Loading /> : (
          <DataTable
            rows={data}
            rowKey="id_piloto"
            empty="Nenhum piloto encontrado para a busca informada."
            columns={[
              { key: 'id_piloto', label: 'ID', className: 'muted' },
              { key: 'nome', label: 'Nome' },
              { key: 'licenca', label: 'Licença', render: (r) => <span className="tag">{r.licenca}</span> },
              { key: 'nacionalidade', label: 'Nacionalidade' },
              { key: 'data_nascimento', label: 'Nascimento', render: (r) => `${formatData(r.data_nascimento)} (${idade(r.data_nascimento)})` },
              {
                key: 'acoes', label: '', align: 'right',
                render: (r) => (
                  <RowActions onEdit={() => crud.setEditing(r)} onDelete={() => crud.remove(r, `o piloto "${r.nome}"`)}>
                    <button className="btn btn-sm btn-ghost" onClick={() => setVerVeiculos(r)}>Veículos</button>
                  </RowActions>
                ),
              },
            ]}
          />
        )}
      </section>

      {crud.editing && (
        <Modal title={crud.editing.id_piloto ? 'Editar piloto' : 'Novo piloto'} onClose={() => crud.setEditing(null)}>
          <EntityForm fields={FIELDS} initial={crud.editing} onSubmit={crud.save} onCancel={() => crud.setEditing(null)} />
        </Modal>
      )}
      {verVeiculos && (
        <Modal title={`Veículos de ${verVeiculos.nome}`} onClose={() => setVerVeiculos(null)}>
          <VeiculosDoPiloto piloto={verVeiculos} />
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(crud.removing)}
        title="Excluir piloto"
        message={crud.removing ? `Tem certeza que deseja excluir ${crud.removing.descricao}?` : ''}
        cascade
        cascadeNote="Os vínculos em Conduz e todas as voltas registradas por este piloto também serão removidos."
        confirmLabel="Excluir"
        loading={crud.deleting}
        onConfirm={crud.confirmRemove}
        onCancel={crud.cancelRemove}
      />
    </>
  )
}
