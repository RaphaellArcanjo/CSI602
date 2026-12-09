import { NavLink, Route, Routes } from 'react-router-dom'
import { useFetch } from './components'
import Dashboard from './pages/Dashboard'
import Circuitos from './pages/Circuitos'
import Pilotos from './pages/Pilotos'
import Veiculos from './pages/Veiculos'
import Sessoes from './pages/Sessoes'
import Voltas from './pages/Voltas'
import Ranking from './pages/Ranking'
import Analises from './pages/Analises'

const MENU = [
  { to: '/', label: 'Painel', icon: '📊', end: true },
  { section: 'Cadastros' },
  { to: '/circuitos', label: 'Circuitos', icon: '🗺️' },
  { to: '/pilotos', label: 'Pilotos', icon: '🧑‍✈️' },
  { to: '/veiculos', label: 'Veículos', icon: '🏎️' },
  { to: '/sessoes', label: 'Sessões', icon: '📅' },
  { to: '/voltas', label: 'Voltas', icon: '⏱️' },
  { section: 'Telemetria' },
  { to: '/ranking', label: 'Ranking da sessão', icon: '🏆' },
  { to: '/analises', label: 'Análises', icon: '📈' },
]

export default function App() {
  const health = useFetch('/health')
  const online = health.data?.status === 'ok'

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-flag">🏁</span>
          <div>
            <strong>Pit Wall</strong>
            <small>Telemetria e Gestão de Pista</small>
          </div>
        </div>
        <nav>
          {MENU.map((m, i) =>
            m.section ? (
              <div key={i} className="nav-section">{m.section}</div>
            ) : (
              <NavLink key={m.to} to={m.to} end={m.end} className="nav-link">
                <span className="nav-icon">{m.icon}</span>{m.label}
              </NavLink>
            ),
          )}
        </nav>
        <div className={`status ${health.loading ? '' : online ? 'ok' : 'off'}`}>
          <span className="dot" />
          {health.loading ? 'Verificando API…' : online ? 'API e banco online' : 'API indisponível'}
        </div>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/circuitos" element={<Circuitos />} />
          <Route path="/pilotos" element={<Pilotos />} />
          <Route path="/veiculos" element={<Veiculos />} />
          <Route path="/sessoes" element={<Sessoes />} />
          <Route path="/voltas" element={<Voltas />} />
          <Route path="/ranking" element={<Ranking />} />
          <Route path="/analises" element={<Analises />} />
          <Route path="*" element={<h1>Página não encontrada</h1>} />
        </Routes>
      </main>
    </div>
  )
}
