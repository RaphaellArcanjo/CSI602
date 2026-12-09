import { formatMs } from '../api'
import { Alert, DataTable, Loading, PageHeader, useFetch } from '../components'

export default function Analises() {
  const realVsSim = useFetch('/telemetria/real-vs-simulador')
  const compartilhados = useFetch('/telemetria/veiculos-compartilhados')
  const estatisticas = useFetch('/telemetria/estatisticas/pilotos')

  const erro = [realVsSim, compartilhados, estatisticas].find((r) => r.error)?.error

  return (
    <>
      <PageHeader
        title="Análises de Telemetria"
        subtitle="Comparativos de desempenho entre carros reais, simuladores e veículos compartilhados"
      />
      <Alert>{erro}</Alert>

      <section className="card">
        <h2>🔄 Veículos Compartilhados (Substituições e Reservas)</h2>
        <p className="muted">
          Veículos conduzidos por mais de um piloto. No chassi <strong>SF24-55</strong>, por exemplo, Carlos Sainz e o reserva Oliver Bearman dividem o mesmo carro.
        </p>
        {compartilhados.loading ? <Loading /> : (
          <DataTable
            rows={compartilhados.data}
            rowKey="id_veiculo"
            columns={[
              { key: 'modelo', label: 'Modelo' },
              { key: 'tipo_veiculo', label: 'Tipo', render: (r) => <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span> },
              { key: 'detalhe', label: 'Chassi / Software', render: (r) => <span className="mono">{r.codigo_chassi || r.software}</span> },
              { key: 'qtd_pilotos', label: 'Qtd. pilotos', align: 'right' },
              { key: 'pilotos', label: 'Pilotos vinculados', render: (r) => r.pilotos.join(', ') },
            ]}
          />
        )}
      </section>

      <section className="card">
        <h2>🖥️ Correlação Pista Real × Simulador</h2>
        <p className="muted">
          Comparação entre a melhor volta válida no carro real e no simulador por piloto e circuito.
        </p>
        {realVsSim.loading ? <Loading /> : (
          <DataTable
            rows={realVsSim.data}
            columns={[
              { key: 'circuito', label: 'Circuito' },
              { key: 'piloto', label: 'Piloto' },
              { key: 'real', label: 'Melhor no Real', align: 'right', className: 'mono', render: (r) => formatMs(r.melhor_real_ms) },
              { key: 'sim', label: 'Melhor no Simulador', align: 'right', className: 'mono', render: (r) => formatMs(r.melhor_simulador_ms) },
              {
                key: 'dif', label: 'Diferença (Sim − Real)', align: 'right', className: 'mono',
                render: (r) => {
                  if (r.diferenca_ms === null || r.diferenca_ms === undefined) return <span className="muted">Apenas simulador</span>
                  const s = (r.diferenca_ms / 1000).toFixed(3)
                  return <span className={r.diferenca_ms > 0 ? 'muted' : 'highlight'}>{r.diferenca_ms > 0 ? `+${s}s` : `${s}s`}</span>
                },
              },
            ]}
          />
        )}
      </section>

      <section className="card">
        <h2>📊 Estatísticas Gerais por Piloto</h2>
        {estatisticas.loading ? <Loading /> : (
          <DataTable
            rows={estatisticas.data}
            rowKey="id_piloto"
            columns={[
              { key: 'piloto', label: 'Piloto' },
              { key: 'total_voltas', label: 'Total de voltas', align: 'right' },
              { key: 'voltas_validas', label: 'Válidas', align: 'right' },
              { key: 'voltas_invalidas', label: 'Inválidas', align: 'right' },
              { key: 'percentual_validas', label: '% válidas', align: 'right', render: (r) => `${r.percentual_validas}%` },
              { key: 'sessoes_disputadas', label: 'Sessões', align: 'right' },
              { key: 'circuitos_distintos', label: 'Circuitos', align: 'right' },
              { key: 'velocidade_maxima_kmh', label: 'V. máx.', align: 'right', render: (r) => (r.velocidade_maxima_kmh ? `${r.velocidade_maxima_kmh} km/h` : '—') },
              { key: 'tempo_total', label: 'Tempo total em pista', align: 'right', className: 'mono', render: (r) => formatMs(r.tempo_total_pista_ms) },
            ]}
          />
        )}
      </section>
    </>
  )
}
