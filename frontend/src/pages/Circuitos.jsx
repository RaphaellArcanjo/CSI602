import { useState } from 'react'
import { Alert, DataTable, EntityForm, Loading, Modal, PageHeader, RowActions, useCrud, useDebounce, useFetch } from '../components'
import ConfirmModal from '../components/ConfirmModal'

const FIELDS = [
  { name: 'nome', label: 'Nome', required: true, full: true, placeholder: 'Autódromo José Carlos Pace (Interlagos)' },
  { name: 'cidade', label: 'Cidade', placeholder: 'São Paulo' },
  { name: 'pais', label: 'País', placeholder: 'Brasil' },
  { name: 'extensao_km', label: 'Extensão (km)', type: 'number', step: '0.001', min: '0.001', placeholder: '4.309' },
]

export default function Circuitos() {
  const [busca, setBusca] = useState('')
  const buscaDebounced = useDebounce(busca)
  const { data, loading, error, reload } = useFetch('/circuitos', { busca: buscaDebounced.trim() })
  const crud = useCrud({ basePath: '/circuitos', idKey: 'id_circuito', reload, entityLabel: 'Circuito' })

  return (
    <>
      <PageHeader title="Circuitos" subtitle="Cadastro dos autódromos onde as sessões acontecem">
        <button className="btn btn-primary" onClick={() => crud.setEditing({})}>+ Novo circuito</button>
      </PageHeader>
      <Alert type="success" onClose={() => crud.setMessage(null)}>{crud.message}</Alert>
      <Alert onClose={() => crud.setError(null)}>{error || crud.error}</Alert>

      <div className="filters card">
        <label className="field field-grow">
          <span>Buscar circuito (nome, cidade ou país)</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Interlagos, Monza, Brasil…" />
        </label>
        {busca && (
          <button type="button" className="btn btn-sm btn-danger" onClick={() => setBusca('')}>✕ Limpar</button>
        )}
      </div>

      <section className="card">
        {loading ? <Loading /> : (
          <DataTable
            rows={data}
            rowKey="id_circuito"
            empty="Nenhum circuito encontrado para a busca informada."
            columns={[
              { key: 'id_circuito', label: 'ID', className: 'muted' },
              { key: 'nome', label: 'Nome' },
              { key: 'cidade', label: 'Cidade' },
              { key: 'pais', label: 'País' },
              { key: 'extensao_km', label: 'Extensão', align: 'right', render: (r) => (r.extensao_km ? `${r.extensao_km.toFixed(3)} km` : '—') },
              {
                key: 'acoes', label: '', align: 'right',
                render: (r) => <RowActions onEdit={() => crud.setEditing(r)} onDelete={() => crud.remove(r, `o circuito "${r.nome}"`)} />,
              },
            ]}
          />
        )}
      </section>

      {crud.editing && (
        <Modal title={crud.editing.id_circuito ? 'Editar circuito' : 'Novo circuito'} onClose={() => crud.setEditing(null)}>
          <EntityForm fields={FIELDS} initial={crud.editing} onSubmit={crud.save} onCancel={() => crud.setEditing(null)} />
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(crud.removing)}
        title="Excluir circuito"
        message={crud.removing ? `Tem certeza que deseja excluir ${crud.removing.descricao}?` : ''}
        cascade
        cascadeNote="Todas as sessões e voltas vinculadas a este circuito também serão removidas."
        confirmLabel="Excluir"
        loading={crud.deleting}
        onConfirm={crud.confirmRemove}
        onCancel={crud.cancelRemove}
      />
    </>
  )
}
