# Telemetria e Gestão de Pista — Automobilismo

Sistema de Banco de Dados Relacional (SBD) completo — com **PostgreSQL 16**, **API REST em Python (FastAPI + SQL puro, sem ORM)** e **interface Web em React** — para **telemetria e gestão de pista** no automobilismo competitivo.

| Camada         | Tecnologia                                                         |
|----------------|--------------------------------------------------------------------|
| Banco de dados | PostgreSQL 16                                                      |
| Back-end       | Python 3.12 + FastAPI + Uvicorn                                    |
| Acesso a dados | **SQL puro** com `psycopg` 3 (queries parametrizadas), **sem ORM** |
| Front-end      | React 18 + Vite + React Router (servido via Nginx no Docker)       |
| Infraestrutura | Docker + Docker Compose                                            |

| Disciplina     | CSI602 — Banco de Dados I (UFOP / ICEA / DECSI)                    |
|----------------|--------------------------------------------------------------------|
| Discente       | Raphaell de Lima Arcanjo                        |


---

## Sobre o Projeto

Para entusiastas e analistas de automobilismo que acompanham sessões de pista e competições virtuais, dados de desempenho costumam ficar dispersos entre planilhas soltas, anotações manuais e plataformas isoladas. Ao longo de diferentes treinos e corridas, um mesmo piloto pode guiar vários veículos (alternando entre carros reais e simuladores), assim como um mesmo veículo pode ser conduzido por diferentes pilotos.

Este sistema centraliza esse histórico pessoal de telemetria em um banco de dados relacional (**PostgreSQL 16**), com foco exclusivo na **análise técnica de desempenho individual em pista** — sem abranger gestão administrativa de equipes ou campeonatos de construtores. A aplicação permite tanto o cadastro e a manutenção dos registros quanto consultas analíticas detalhadas (ranking por sessão, volta ideal teórica por setores, recordes de pista, veículos compartilhados e comparação entre desempenho real e em simulador).

---

## Requisitos e Regras de Negócio

As regras abaixo são garantidas diretamente no banco de dados (via `CHECK`, `UNIQUE`, chaves estrangeiras e *triggers* em `sql/schema.sql`) e validadas na aplicação:

1. **Pilotos e Licenças:**
   - Todo piloto possui nome, licença FIA válida (`S`, `A`, `B`, `C` ou `D`), data de nascimento e nacionalidade.
2. **Circuitos e Sessões:**
   - Cada circuito possui nome único e extensão positiva em quilômetros (`NUMERIC(6,3)`).
   - As sessões ocorrem em um circuito específico (`N:1`), com data, hora de início, condições climáticas (temperaturas do asfalto/ar e clima) e tipo restrito a `TREINO`, `CLASSIFICACAO` ou `CORRIDA`.
3. **Veículos e Especialização Exclusiva (`Real` | `Simulador`):**
   - Todo veículo é cadastrado na tabela genérica `Veiculo` com discriminador `tipo_veiculo` (`REAL` ou `SIMULADOR`), modelo, peso (> 0) e ano de fabricação.
   - **Disjunção garantida por trigger:** um veículo `REAL` só pode possuir registro na tabela `Real` (com `codigo_chassi` único e `km_acumulada >= 0`), enquanto um `SIMULADOR` só pode possuir registro na tabela `Simulador` (com `software`).
   - Não é permitido alterar o `tipo_veiculo` após o subtipo ter sido cadastrado.
4. **Vínculo Piloto ↔ Veículo (`Conduz` — N:M):**
   - Um piloto pode conduzir múltiplos veículos (diferentes modelos reais e simuladores), e um mesmo veículo pode ser compartilhado por vários pilotos.
   - A associação é controlada pela chave primária composta `(fk_Veiculo_id_veiculo, fk_Piloto_id_piloto)`.
5. **Voltas Cronometradas e Setorizadas:**
   - **Regra de vínculo (`trigger`):** uma volta só pode ser registrada se o par `(piloto, veículo)` estiver previamente vinculado na tabela `Conduz`.
   - **Consistência de tempos (`CHECK`):** os tempos dos três setores (`tempo_s1_ms`, `tempo_s2_ms`, `tempo_s3_ms`) devem ser positivos, e o tempo total (`tempo_volta_ms`) deve ser exatamente `S1 + S2 + S3`.
   - **Unicidade:** um piloto não pode ter duas voltas com o mesmo `numero_volta` dentro da mesma sessão.
   - Voltas podem ser marcadas como válidas ou inválidas (`volta_valida`), permitindo descartar voltas fora dos limites de pista nos rankings e recordes.
6. **Persistência sem ORM:**
   - Toda comunicação com o PostgreSQL utiliza apenas o driver `psycopg` 3 com instruções SQL escritas manualmente (`INSERT`, `SELECT`, `UPDATE`, `DELETE`, `JOIN`, agregações e funções de janela) nos módulos de `backend/repositories/`.

---

## Modelagem do Banco de Dados

```mermaid
erDiagram
    CIRCUITO ||--o{ SESSAO : "sedia"
    SESSAO   ||--o{ VOLTA  : "contém"
    PILOTO   ||--o{ VOLTA  : "completa"
    VEICULO  ||--o{ VOLTA  : "é usado em"
    PILOTO   ||--o{ CONDUZ : ""
    VEICULO  ||--o{ CONDUZ : ""
    VEICULO  ||--o| REAL      : "é um"
    VEICULO  ||--o| SIMULADOR : "é um"

    PILOTO    { int id_piloto PK
                varchar nome
                char licenca
                date data_nascimento
                varchar nacionalidade }
    CIRCUITO  { int id_circuito PK
                varchar nome
                varchar cidade
                varchar pais
                numeric extensao_km }
    SESSAO    { int id_sessao PK
                varchar tipo_sessao
                date data
                time inicio_hora
                float temperatura_asfalto_celsius
                float temperatura_ar_celsius
                varchar condicao_climatica
                int fk_Circuito_id_circuito FK }
    VEICULO   { int id_veiculo PK
                varchar modelo
                float peso
                varchar tipo_veiculo
                int ano_fabricacao }
    REAL      { int fk_Veiculo_id_veiculo PK
                varchar codigo_chassi
                float km_acumulada }
    SIMULADOR { int fk_Veiculo_id_veiculo PK
                varchar software }
    CONDUZ    { int fk_Veiculo_id_veiculo PK
                int fk_Piloto_id_piloto PK }
    VOLTA     { int id_volta PK
                int numero_volta
                int tempo_s1_ms
                int tempo_s2_ms
                int tempo_s3_ms
                int tempo_volta_ms
                bool volta_valida
                float velocidade_maxima_kmh
                int fk_Sessao_id_sessao FK
                int fk_Piloto_id_piloto FK
                int fk_Veiculo_id_veiculo FK }
```

> O diagrama acima é só um resumo em notação *crow's foot* (pé de galinha) do Mermaid. O **diagrama ER oficial** foi feito no **brModelo** em notação **Peter Chen estendida** ([`modelo_er.png`](modelo_er.png)). O diagrama lógico está em [`modelo_logico.png`](modelo_logico.png).

### Esquema Relacional (mapeamento conceitual → lógico)
Chaves primárias em **negrito**; chaves estrangeiras em *itálico* (com a tabela referenciada).

- **Piloto**(**id_piloto**, nome, licenca, data_nascimento, nacionalidade)
- **Circuito**(**id_circuito**, nome, cidade, pais, extensao_km)
- **Sessao**(**id_sessao**, tipo_sessao, data, inicio_hora, temperatura_asfalto_celsius, temperatura_ar_celsius, condicao_climatica, *fk_Circuito_id_circuito* → Circuito)
- **Veiculo**(**id_veiculo**, modelo, peso, tipo_veiculo, ano_fabricacao)
- **Real**(***fk_Veiculo_id_veiculo*** → Veiculo, codigo_chassi, km_acumulada)
- **Simulador**(***fk_Veiculo_id_veiculo*** → Veiculo, software)
- **Conduz**(***fk_Veiculo_id_veiculo*** → Veiculo, ***fk_Piloto_id_piloto*** → Piloto)
- **Volta**(**id_volta**, numero_volta, tempo_s1_ms, tempo_s2_ms, tempo_s3_ms, tempo_volta_ms, volta_valida, velocidade_maxima_kmh, *fk_Sessao_id_sessao* → Sessao, *fk_Piloto_id_piloto* → Piloto, *fk_Veiculo_id_veiculo* → Veiculo)

**Decisões de projeto:**
- **Especialização `Veiculo → Real | Simulador`:** uma tabela por subclasse, reaproveitando a PK da superclasse como PK + FK. Assim a tabela genérica não fica cheia de `NULL` e os atributos específicos ficam separados. A disjunção é garantida pelo discriminador `tipo_veiculo` e por *triggers*.
- **N:M `Conduz`:** tabela associativa com PK composta.
- **Integridade referencial:** todas as FKs usam `ON DELETE CASCADE`.

### Carga Inicial (`sql/seed.sql`)
O arquivo [sql/seed.sql](sql/seed.sql) popula o banco na primeira inicialização com uma carga fictícia inspirada na temporada 2024 da Fórmula 1:
- **5 circuitos:** Interlagos, Monza, Silverstone, Spa-Francorchamps e Mônaco.
- **10 pilotos** e **12 veículos** (8 carros reais: RB20, SF-24, W15, MCL38; e 4 simuladores: rFactor Pro, VI-grade DiM).
- **19 vínculos em `Conduz`**, incluindo o compartilhamento do chassi **SF24-55** entre Carlos Sainz Jr. e Oliver Bearman.
- **11 sessões** (treinos, classificações e corridas, incluindo sessão com chuva e sessões de simulador) e **600 voltas cronometradas** com tempos setorizados em milissegundos.

Com o Docker, os dois scripts rodam automaticamente na primeira subida do container (`/docker-entrypoint-initdb.d`). Tudo o que for inserido, alterado ou excluído pela interface fica salvo no volume persistente `pgdata`.

---

## Estrutura do Projeto

```
.
├── README.md
├── documentacao.tex            # Documentação técnica (LaTeX) entregue no Moodle
├── modelo_er.png               # Diagrama ER exportado do brModelo (usado no .tex)
├── modelo_logico.png           # Diagrama lógico exportado do brModelo (usado no .tex)
├── docker-compose.yml          # Orquestração: db (PostgreSQL), backend (FastAPI), frontend (Nginx)
├── .env.example                # Modelo de variáveis de ambiente
├── .gitignore
├── sql/
│   ├── schema.sql              # DDL PostgreSQL (executado como 01_schema.sql)
│   └── seed.sql                # Carga inicial (executado como 02_seed.sql)
├── backend/
│   ├── Dockerfile              # Python 3.12-slim, usuário não-root, healthcheck em /health
│   ├── requirements.txt        # FastAPI, Uvicorn, psycopg3, psycopg-pool, Pydantic
│   ├── database.py             # Pool de conexões psycopg (variáveis de ambiente)
│   ├── schemas.py              # Modelos Pydantic (apenas validação de JSON da API)
│   ├── main.py                 # App FastAPI, CORS, rotas CRUD e analíticas
│   └── repositories/           # SQL puro por entidade (sem ORM)
│       ├── circuito_repo.py
│       ├── piloto_repo.py
│       ├── veiculo_repo.py     # Veiculo + Real/Simulador + Conduz
│       ├── sessao_repo.py
│       ├── volta_repo.py
│       └── telemetria_repo.py  # JOINs, agregações e Window Functions
├── frontend/
│   ├── Dockerfile              # Build multi-stage (Node 22 -> Nginx)
│   ├── nginx.conf              # SPA + proxy reverso /api -> backend:8000
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api.js              # Cliente HTTP e formatadores de tempo (ms -> M:SS.mmm)
│       ├── main.jsx            # Ponto de entrada React
│       ├── styles.css          # Tema visual "Pit Wall"
│       ├── components.jsx      # Tabela, Modal, Formulário dinâmico, hooks useFetch/useDebounce
│       ├── App.jsx             # Layout Pit Wall + rotas
│       └── pages/
│           ├── Dashboard.jsx   # KPIs, recordes por circuito e atividade dos pilotos
│           ├── Circuitos.jsx   # CRUD de circuitos
│           ├── Pilotos.jsx     # CRUD de pilotos + veículos vinculados (Conduz)
│           ├── Veiculos.jsx    # CRUD Real/Simulador + gerenciamento de Conduz
│           ├── Sessoes.jsx     # CRUD de sessões + filtros
│           ├── Voltas.jsx      # Registro e filtros de voltas setorizadas
│           ├── Ranking.jsx     # Classificação da sessão + melhores setores + volta ideal
│           └── Analises.jsx    # Veículos compartilhados, Real × Simulador e estatísticas
```

---

## Interface Web (React — Pit Wall)

Todas as operações de inserção, atualização, exclusão e consulta são feitas diretamente pela interface web:
- **Painel (`/`):** KPIs gerais, recordes de cada circuito e atividade dos pilotos. Tem um painel de **filtros dinâmicos** (piloto, circuito, veículo, tipo de veículo, tipo de sessão e apenas voltas válidas) que recalcula métricas, recordes e a lista de voltas direto no PostgreSQL, com botão **Limpar Filtros**.
- **Circuitos (`/circuitos`):** CRUD de autódromos, com busca textual (*debounce*) por nome, cidade ou país.
- **Pilotos (`/pilotos`):** CRUD de pilotos, busca textual por nome/nacionalidade e modal para vincular/desvincular veículos (`Conduz`).
- **Veículos (`/veiculos`):** CRUD com formulário que muda conforme a especialização (`REAL` exige chassi/km; `SIMULADOR` exige software), filtro por tipo, busca por modelo/chassi/software e modal de pilotos vinculados (`Conduz`).
- **Sessões (`/sessoes`):** CRUD de treinos, classificações e corridas, com filtros por circuito, tipo e condição climática e atalho para o ranking.
- **Voltas (`/voltas`):** cadastro com cálculo automático de `S1 + S2 + S3`, edição, exclusão e filtros combinados por circuito, sessão, piloto, tipo de veículo e validade (`JOIN` entre 5 tabelas).
- **Ranking da sessão (`/ranking`):** classificação pela melhor volta válida, gaps para o líder e carro à frente, destaque em roxo para os melhores setores absolutos e tabela de **volta ideal teórica**.
- **Análises (`/analises`):** veículos compartilhados por múltiplos pilotos, correlação Pista Real × Simulador e estatísticas gerais por piloto.

---

## Pré-requisitos

- [Docker](https://docs.docker.com/get-docker/) 24+
- [Docker Compose](https://docs.docker.com/compose/) v2 (`docker compose`)

---

## Como Executar

```bash
# (opcional) personalizar credenciais/portas
cp .env.example .env

# Primeira execução (faz build das imagens e inicia db + backend + frontend)
docker compose up --build
```

Nas execuções seguintes (sem alterações no código), não é necessário reconstruir as imagens:
```bash
docker compose up -d
```

### Endereços
- **Interface Web (React):** <http://localhost:5173>
- **API REST (FastAPI):** <http://localhost:8000>
- **Documentação interativa (Swagger):** <http://localhost:8000/docs>
- **PostgreSQL:** `localhost:5432` — banco/usuário/senha `telemetria` (padrão)

O back-end aguarda o `healthcheck` do PostgreSQL passar (`condition: service_healthy`) antes de iniciar.

### Resetar o banco de dados (reaplicar `schema.sql` e `seed.sql`)
Os scripts em `/docker-entrypoint-initdb.d` executam apenas quando o volume `pgdata` está vazio:

```bash
docker compose down -v        # remove containers e o volume de dados
docker compose up --build
```

### Inspecionar o banco via terminal (opcional)
```bash
docker compose exec db psql -U telemetria -d telemetria
```

---

## Endpoints da API REST

### CRUD
| Recurso   | Rotas |
|-----------|-------|
| Status    | `GET /` (informações da API), `GET /health` (verifica conexão com o banco) |
| Circuitos | `GET/POST /circuitos` (`?busca=`), `GET/PUT/DELETE /circuitos/{id}`, `GET /circuitos/{id}/sessoes` |
| Pilotos   | `GET/POST /pilotos` (`?busca=&nacionalidade=`), `GET/PUT/DELETE /pilotos/{id}`, `GET /pilotos/{id}/veiculos` |
| Veículos  | `GET/POST /veiculos` (`?tipo_veiculo=REAL\|SIMULADOR&busca=`), `GET/PUT/DELETE /veiculos/{id}` |
| Conduz    | `GET /veiculos/{id}/pilotos`, `POST/DELETE /veiculos/{id_veiculo}/pilotos/{id_piloto}` |
| Sessões   | `GET/POST /sessoes` (`?id_circuito=&tipo_sessao=&condicao_climatica=`), `GET/PUT/DELETE /sessoes/{id}` |
| Voltas    | `GET/POST /voltas` (`?id_sessao=&id_piloto=&limite=&offset=`), `GET/PUT/DELETE /voltas/{id}` |

### Consultas Analíticas de Telemetria
As rotas `/telemetria/voltas`, `/telemetria/estatisticas/pilotos` e `/telemetria/recordes` aceitam filtros combináveis: `id_sessao`, `tipo_sessao`, `sessao`, `id_piloto`, `piloto` (texto), `id_circuito`, `circuito` (texto), `id_veiculo`, `veiculo` (modelo/chassi/software), `tipo_veiculo` e `apenas_validas`. Os filtros viram cláusulas `WHERE` parametrizadas (`%s`), e as buscas textuais usam `ILIKE`.

| Rota | Descrição | Recursos SQL |
|------|-----------|--------------|
| `GET /telemetria/voltas` | Voltas completas e setorizadas com circuito, sessão, piloto e veículo | `JOIN` de 5 tabelas + `LEFT JOIN` subtipos |
| `GET /telemetria/ranking/{id_sessao}` | Classificação pela melhor volta válida + gaps | `DISTINCT ON`, `ROW_NUMBER()`, `LAG()` |
| `GET /telemetria/setores/{id_sessao}` | Melhores setores e volta ideal teórica por piloto | `MIN()`, `GROUP BY` |
| `GET /telemetria/estatisticas/pilotos` | Total de voltas, % válidas, sessões, circuitos, v. máxima | `LEFT JOIN`, `COUNT FILTER`, `COUNT DISTINCT` |
| `GET /telemetria/recordes` | Volta mais rápida de cada circuito e velocidade média | `DISTINCT ON` |
| `GET /telemetria/veiculos-compartilhados` | Veículos conduzidos por mais de um piloto | `GROUP BY ... HAVING`, `ARRAY_AGG` |
| `GET /telemetria/real-vs-simulador` | Melhor volta no carro real × simulador | Agregação condicional `FILTER` |

### Códigos de Erro HTTP
| Situação | HTTP |
|----------|------|
| Registro não encontrado | `404` |
| Violação de unicidade (`UNIQUE` / PK composta) | `409` |
| Payload inválido, FK inexistente, campo `NOT NULL` ausente ou violação de `CHECK`/trigger | `422` |

---

## Atendimento à Especificação (CSI602)

| Exigência | Como o projeto atende |
|-----------|-----------------------|
| SBD relacional acessado por interface própria (web/mobile/desktop) | Interface web em React; nenhum acesso por linha de comando ou ferramenta de administração |
| Inserção **e** consulta de dados pela interface | CRUD completo das entidades + telas analíticas (Painel, Ranking, Análises) |
| **Sem ORM** / sem bibliotecas que substituam o SQL | Só o driver `psycopg` 3 (conexão/pool); todo `SELECT/INSERT/UPDATE/DELETE` é escrito à mão em `backend/repositories/` |
| Domínio diferente dos exemplos dos livros-texto | Telemetria de automobilismo (pista real + simulador) |
| Etapa 1 — Definição do problema e requisitos | Seções *Sobre o Projeto* e *Requisitos* (README e `documentacao.tex`) |
| Etapa 2 — Projeto conceitual (ER, notação indicada) | `modelo_er.png` — brModelo, Peter Chen estendida |
| Etapa 3 — Mapeamento conceitual → lógico | `modelo_logico.png` + esquema relacional em texto |
| Etapa 4 — Scripts SQL de criação e povoamento + base disponibilizada | `sql/schema.sql` e `sql/seed.sql` |
| Etapa 5 — Sistema finalizado, código hospedado (GitHub) e vídeo de 5 a 10 min | Código neste repositório; vídeo entregue no Moodle |

---

## Modo Desenvolvimento Local (fora do Docker, opcional)

```bash
# 1. Subir apenas o PostgreSQL
docker compose up -d db

# 2. Back-end FastAPI
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DB_HOST=localhost uvicorn main:app --reload

# 3. Front-end React (em outro terminal)
cd frontend
npm install
npm run dev   # http://localhost:5173 (proxy /api -> localhost:8000)
```