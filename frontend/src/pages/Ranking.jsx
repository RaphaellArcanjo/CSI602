import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatData, formatGap, formatMs, TIPOS_SESSAO } from '../api'
import { Alert, DataTable, Loading, PageHeader, useFetch } from '../components'

export default function Ranking() {
  const [params, setParams] = useSearchParams()
  const sessoes = useFetch('/sessoes')
  const [idSessao, setIdSessao] = useState(params.get('sessao') || '')

  useEffect(() => {
    if (!idSessao && sessoes.data?.length) {
      setIdSessao(String(sessoes.data[0].id_sessao))
    }
  }, [sessoes.data, idSessao])

  const ranking = useFetch(idSessao ? `/telemetria/ranking/${idSessao}` : null)
  const setores = useFetch(idSessao ? `/telemetria/setores/${idSessao}` : null)
  const sessaoAtual = sessoes.data?.find((s) => String(s.id_sessao) === String(idSessao))

  // Melhores setores absolutos da sessão (para destacar em roxo estilo F1)
  const minS1 = ranking.data?.length ? Math.min(...ranking.data.map((r) => r.tempo_s1_ms)) : null
  const minS2 = ranking.data?.length ? Math.min(...ranking.data.map((r) => r.tempo_s2_ms)) : null
  const minS3 = ranking.data?.length ? Math.min(...ranking.data.map((r) => r.tempo_s3_ms)) : null

  function trocarSessao(v) {
    setIdSessao(v)
    setParams(v ? { sessao: v } : {})
  }

  return (
    <>
      <PageHeader title="Ranking e Setores da Sessão" subtitle="Classificação pela melhor volta válida de cada piloto" />
      <Alert>{sessoes.error || ranking.error || setores.error}</Alert>

      <div className="filters card">
        <label className="field" style={{ flex: 1 }}>
          <span>Selecione a sessão</span>
          <select value={idSessao} onChange={(e) => trocarSessao(e.target.value)}>
            {sessoes.data?.map((s) => (
              <option key={s.id_sessao} value={s.id_sessao}>
                #{s.id_sessao} — {s.nome_circuito} · {TIPOS_SESSAO[s.tipo_sessao]} ({formatData(s.data)} · {s.condicao_climatica || 'Sem clima'})
              </option>
            ))}
          </select>
        </label>
        {sessaoAtual && (
          <div className="session-chips">
            <span className={`tag tag-${sessaoAtual.tipo_sessao.toLowerCase()}`}>{TIPOS_SESSAO[sessaoAtual.tipo_sessao]}</span>
            <span className="tag">🌡️ Asfalto: {sessaoAtual.temperatura_asfalto_celsius ?? '—'}°C</span>
            <span className="tag">🌬️ Ar: {sessaoAtual.temperatura_ar_celsius ?? '—'}°C</span>
            <span className="tag">☁️ {sessaoAtual.condicao_climatica ?? '—'}</span>
          </div>
        )}
      </div>

      <section className="card">
        <h2>🏆 Classificação — Melhor Volta Válida</h2>
        <p className="muted">Setores em <span className="purple-text">roxo</span> indicam o melhor setor absoluto da sessão.</p>
        {ranking.loading ? <Loading /> : (
          <DataTable
            rows={ranking.data}
            rowKey="id_piloto"
            columns={[
              { key: 'posicao', label: 'Pos.', render: (r) => <span className={`pos pos-${r.posicao}`}>{r.posicao}º</span> },
              { key: 'piloto', label: 'Piloto' },
              { key: 'modelo', label: 'Veículo', render: (r) => <>{r.modelo} <span className={`tag tag-${r.tipo_veiculo.toLowerCase()}`}>{r.tipo_veiculo}</span></> },
              { key: 'numero_volta', label: 'Volta', align: 'right' },
              {
                key: 's1', label: 'Setor 1', align: 'right', className: 'mono',
                render: (r) => <span className={r.tempo_s1_ms === minS1 ? 'purple-sector' : ''}>{(r.tempo_s1_ms / 1000).toFixed(3)}s</span>,
              },
              {
                key: 's2', label: 'Setor 2', align: 'right', className: 'mono',
                render: (r) => <span className={r.tempo_s2_ms === minS2 ? 'purple-sector' : ''}>{(r.tempo_s2_ms / 1000).toFixed(3)}s</span>,
              },
              {
                key: 's3', label: 'Setor 3', align: 'right', className: 'mono',
                render: (r) => <span className={r.tempo_s3_ms === minS3 ? 'purple-sector' : ''}>{(r.tempo_s3_ms / 1000).toFixed(3)}s</span>,
              },
              { key: 'melhor', label: 'Melhor volta', align: 'right', className: 'mono highlight', render: (r) => formatMs(r.melhor_volta_ms) },
              { key: 'gap_lider', label: 'Gap líder', align: 'right', className: 'mono', render: (r) => formatGap(r.gap_lider_ms) },
              { key: 'gap_ant', label: 'Int.', align: 'right', className: 'mono muted', render: (r) => (r.gap_anterior_ms ? `+${(r.gap_anterior_ms / 1000).toFixed(3)}s` : '—') },
              { key: 'vmax', label: 'V. máx.', align: 'right', render: (r) => (r.velocidade_maxima_kmh ? `${r.velocidade_maxima_kmh} km/h` : '—') },
              { key: 'voltas_validas', label: 'Voltas válidas', align: 'right' },
            ]}
          />
        )}
      </section>

      <section className="card">
        <h2>⚡ Melhores Setores e Volta Ideal Teórica</h2>
        <p className="muted">Soma do melhor S1 + S2 + S3 de cada piloto na sessão comparado com sua melhor volta real.</p>
        {setores.loading ? <Loading /> : (
          <DataTable
            rows={setores.data}
            rowKey="id_piloto"
            columns={[
              { key: 'piloto', label: 'Piloto' },
              { key: 's1', label: 'Melhor S1', align: 'right', className: 'mono', render: (r) => `${(r.melhor_s1_ms / 1000).toFixed(3)}s` },
              { key: 's2', label: 'Melhor S2', align: 'right', className: 'mono', render: (r) => `${(r.melhor_s2_ms / 1000).toFixed(3)}s` },
              { key: 's3', label: 'Melhor S3', align: 'right', className: 'mono', render: (r) => `${(r.melhor_s3_ms / 1000).toFixed(3)}s` },
              { key: 'ideal', label: 'Volta ideal', align: 'right', className: 'mono highlight', render: (r) => formatMs(r.volta_ideal_ms) },
              { key: 'real', label: 'Melhor volta real', align: 'right', className: 'mono', render: (r) => formatMs(r.melhor_volta_real_ms) },
              {
                key: 'ganho', label: 'Ganho potencial', align: 'right', className: 'mono',
                render: (r) => (r.potencial_ganho_ms > 0 ? `-${(r.potencial_ganho_ms / 1000).toFixed(3)}s` : 'Volta perfeita'),
              },
            ]}
          />
        )}
      </section>
    </>
  )
}
