import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatData, formatMs, TIPOS_SESSAO } from '../api'
import { Alert, DataTable, Loading, PageHeader, useFetch } from '../components'

const FILTROS_INICIAIS = {
  id_piloto: '',
  id_circuito: '',
  id_veiculo: '',
  tipo_veiculo: '',
  tipo_sessao: '',
  apenas_validas: false,
}

function Kpi({ label, value, to, icon }) {
  const inner = (
    <>
      <span className="kpi-icon">{icon}</span>
      <div>
        <strong>{value ?? '—'}</strong>
        <span>{label}</span>
      </div>
    </>
  )
  return to ? <Link to={to} className="kpi">{inner}</Link> : <div className="kpi">{inner}</div>
}

export default function Dashboard() {
  const [filtros, setFiltros] = useState(FILTROS_INICIAIS)

  const setF = (k, v) => setFiltros((old) => ({ ...old, [k]: v }))
  const limparFiltros = () => setFiltros(FILTROS_INICIAIS)

  const temFiltro = Boolean(
    filtros.id_piloto ||
    filtros.id_circuito ||
    filtros.id_veiculo ||
    filtros.tipo_veiculo ||
    filtros.tipo_sessao ||
    filtros.apenas_validas,
  )

  const queryTelemetria = {
    id_piloto: filtros.id_piloto,
    id_circuito: filtros.id_circuito,
    id_veiculo: filtros.id_veiculo,
    tipo_veiculo: filtros.tipo_veiculo,
    tipo_sessao: filtros.tipo_sessao,
    apenas_validas: filtros.apenas_validas,
  }

  // Dados base para KPIs gerais e autocomplete
  const circuitos = useFetch('/circuitos')
  const pilotos = useFetch('/pilotos')
  const veiculos = useFetch('/veiculos')
  const sessoes = useFetch('/sessoes')

  // Dados analíticos filtrados diretamente no PostgreSQL (SQL puro)
  const recordes = useFetch('/telemetria/recordes', queryTelemetria)
  const stats = useFetch('/telemetria/estatisticas/pilotos', queryTelemetria)
  const voltasFiltradas = useFetch(temFiltro ? '/telemetria/voltas' : null, { ...queryTelemetria, limite: 100 })

  const totalVoltas = stats.data?.reduce((acc, p) => acc + p.total_voltas, 0)
  const totalValidas = stats.data?.reduce((acc, p) => acc + p.voltas_validas, 0)
  const melhorVoltaRecorte = recordes.data?.length
    ? Math.min(...recordes.data.map((r) => r.tempo_volta_ms))
    : null
  const vmaxRecorte = stats.data?.reduce(
    (max, p) => (p.velocidade_maxima_kmh && p.velocidade_maxima_kmh > (max || 0) ? p.velocidade_maxima_kmh : max),
    null,
  )

  const carregandoBusca = recordes.loading || stats.loading || (temFiltro && voltasFiltradas.loading)
  const erro = [circuitos, pilotos, veiculos, sessoes, recordes, stats, voltasFiltradas].find((r) => r.error)?.error

  return (
    <>
      <PageHeader
        title="Painel de Telemetria"
        subtitle={
          temFiltro
            ? 'Exibindo resultados e métricas para os filtros selecionados'
            : 'Visão geral dos dados de pista e desempenho dos pilotos'
        }
      />
      <Alert>{erro}</Alert>

      <section className="card filter-panel">
        <div className="filter-panel-header">
          <strong>🔎 Busca e Filtros Dinâmicos</strong>
          <div className="filter-panel-actions">
            {carregandoBusca && <span className="filter-status"><span className="spinner" /> Consultando…</span>}
            {temFiltro && (
              <button type="button" className="btn btn-sm btn-danger" onClick={limparFiltros}>
                ✕ Limpar Filtros
              </button>
            )}
          </div>
        </div>

        <div className="filters">
          <label className="field field-grow">
            <span>Piloto</span>
            <select value={filtros.id_piloto} onChange={(e) => setF('id_piloto', e.target.value)}>
              <option value="">Todos os pilotos</option>
              {pilotos.data?.map((p) => <option key={p.id_piloto} value={p.id_piloto}>{p.nome}</option>)}
            </select>
          </label>

          <label className="field field-grow">
            <span>Circuito</span>
            <select value={filtros.id_circuito} onChange={(e) => setF('id_circuito', e.target.value)}>
              <option value="">Todos os circuitos</option>
              {circuitos.data?.map((c) => <option key={c.id_circuito} value={c.id_circuito}>{c.nome}</option>)}
            </select>
          </label>

          <label className="field field-grow">
            <span>Veículo</span>
            <select value={filtros.id_veiculo} onChange={(e) => setF('id_veiculo', e.target.value)}>
              <option value="">Todos os veículos</option>
              {veiculos.data?.map((v) => (
                <option key={v.id_veiculo} value={v.id_veiculo}>
                  {v.modelo} ({v.codigo_chassi || v.software})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Tipo de veículo</span>
            <select value={filtros.tipo_veiculo} onChange={(e) => setF('tipo_veiculo', e.target.value)}>
              <option value="">Real e Simulador</option>
              <option value="REAL">Real</option>
              <option value="SIMULADOR">Simulador</option>
            </select>
          </label>

          <label className="field">
            <span>Tipo de sessão</span>
            <select value={filtros.tipo_sessao} onChange={(e) => setF('tipo_sessao', e.target.value)}>
              <option value="">Todas as sessões</option>
              {Object.entries(TIPOS_SESSAO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>

          <label className="field field-check">
            <input
              type="checkbox"
              checked={filtros.apenas_validas}
              onChange={(e) => setF('apenas_validas', e.target.checked)}
            />
            <span>Apenas voltas válidas</span>
          </label>
        </div>
      </section>

      {temFiltro ? (
        <div className="kpis">
          <Kpi icon="🧑‍✈️" label="Pilotos no filtro" value={stats.data?.length} />
          <Kpi icon="⏱️" label="Voltas encontradas" value={totalVoltas} />
          <Kpi icon="✅" label="Voltas válidas" value={totalValidas} />
          <Kpi icon="⚡" label="Melhor volta válida" value={formatMs(melhorVoltaRecorte)} />
          <Kpi icon="🚀" label="Vel. máxima" value={vmaxRecorte ? `${vmaxRecorte} km/h` : '—'} />
        </div>
      ) : (
        <div className="kpis">
          <Kpi icon="🗺️" label="Circuitos" value={circuitos.data?.length} to="/circuitos" />
          <Kpi icon="🧑‍✈️" label="Pilotos" value={pilotos.data?.length} to="/pilotos" />
          <Kpi icon="🏎️" label="Veículos" value={veiculos.data?.length} to="/veiculos" />
          <Kpi icon="📅" label="Sessões" value={sessoes.data?.length} to="/sessoes" />
          <Kpi icon="⏱️" label="Voltas" value={totalVoltas} to="/voltas" />
        </div>
      )}

      {temFiltro && (
        <section className="card">
          <h2>⏱️ Voltas encontradas ({voltasFiltradas.data?.length ?? 0}{voltasFiltradas.data?.length === 100 ? '+' : ''})</h2>
          {voltasFiltradas.loading ? <Loading /> : (
            <DataTable
              rows={voltasFiltradas.data}
              rowKey="id_volta"
              empty="Nenhuma volta corresponde aos filtros aplicados. Tente ajustar ou limpar os filtros."
              rowClass={(r) => (!r.volta_valida ? 'row-invalid' : '')}
              columns={[
                { key: 'circuito', label: 'Circuito' },
                { key: 'sessao', label: 'Sessão', render: (r) => <span className={`tag tag-${r.tipo_sessao.toLowerCase()}`}>{TIPOS_SESSAO[r.tipo_sessao]}</span> },
                { key: 'piloto', label: 'Piloto' },
                {
                  key: 'veiculo', label: 'Veículo',
                  render: (r) => <>{r.modelo} <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span></>,
                },
                { key: 'numero_volta', label: 'Volta', align: 'right' },
                { key: 's1', label: 'S1', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s1_ms / 1000).toFixed(3)}s` },
                { key: 's2', label: 'S2', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s2_ms / 1000).toFixed(3)}s` },
                { key: 's3', label: 'S3', align: 'right', className: 'mono', render: (r) => `${(r.tempo_s3_ms / 1000).toFixed(3)}s` },
                { key: 'total', label: 'Tempo total', align: 'right', className: 'mono highlight', render: (r) => formatMs(r.tempo_volta_ms) },
                {
                  key: 'valida', label: 'Status',
                  render: (r) => <span className={`tag ${r.volta_valida ? 'tag-ok' : 'tag-bad'}`}>{r.volta_valida ? 'Válida' : 'Inválida'}</span>,
                },
              ]}
            />
          )}
        </section>
      )}

      <section className="card">
        <h2>🏆 {temFiltro ? 'Melhores voltas por circuito (recorte filtrado)' : 'Recordes por circuito'}</h2>
        {recordes.loading ? <Loading /> : (
          <DataTable
            rows={recordes.data}
            rowKey="id_circuito"
            empty="Nenhum recorde válido encontrado para os filtros aplicados."
            columns={[
              { key: 'circuito', label: 'Circuito' },
              { key: 'tempo', label: 'Melhor volta', className: 'mono highlight', render: (r) => formatMs(r.tempo_volta_ms) },
              { key: 'velocidade_media_kmh', label: 'Vel. média', align: 'right', render: (r) => `${r.velocidade_media_kmh} km/h` },
              { key: 'piloto', label: 'Piloto' },
              { key: 'modelo', label: 'Veículo', render: (r) => <>{r.modelo} <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span></> },
              { key: 'sessao', label: 'Sessão', render: (r) => `${TIPOS_SESSAO[r.tipo_sessao]} · ${formatData(r.data)}` },
            ]}
          />
        )}
      </section>

      <section className="card">
        <h2>🧑‍✈️ {temFiltro ? 'Atividade dos pilotos (recorte filtrado)' : 'Atividade dos pilotos'}</h2>
        {stats.loading ? <Loading /> : (
          <DataTable
            rows={stats.data}
            rowKey="id_piloto"
            empty="Nenhum piloto encontrado para os filtros aplicados."
            columns={[
              { key: 'piloto', label: 'Piloto' },
              { key: 'total_voltas', label: 'Voltas', align: 'right' },
              { key: 'voltas_validas', label: 'Válidas', align: 'right' },
              {
                key: 'percentual_validas', label: '% válidas',
                render: (r) => (
                  <div className="bar"><div style={{ width: `${r.percentual_validas}%` }} /><span>{r.percentual_validas}%</span></div>
                ),
              },
              { key: 'sessoes_disputadas', label: 'Sessões', align: 'right' },
              { key: 'velocidade_maxima_kmh', label: 'V. máx.', align: 'right', render: (r) => r.velocidade_maxima_kmh ? `${r.velocidade_maxima_kmh} km/h` : '—' },
            ]}
          />
        )}
      </section>
    </>
  )
}
