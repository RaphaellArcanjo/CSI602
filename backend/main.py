"""API REST — Telemetria e Gestão de Pista (FastAPI + psycopg3, SQL puro)."""
import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from psycopg import Connection, errors

from database import close_pool, get_conn, open_pool
from repositories import (
    circuito_repo,
    piloto_repo,
    sessao_repo,
    telemetria_repo,
    veiculo_repo,
    volta_repo,
)
from schemas import (
    CircuitoIn,
    CircuitoOut,
    ConduzOut,
    EstatisticaPiloto,
    MelhorSetorPiloto,
    PilotoDoVeiculo,
    PilotoIn,
    PilotoOut,
    RankingItem,
    RealVsSimulador,
    RecordeCircuito,
    SessaoIn,
    SessaoOut,
    VeiculoCompartilhado,
    VeiculoDoPiloto,
    VeiculoIn,
    VeiculoOut,
    VoltaIn,
    VoltaOut,
    VoltaTelemetria,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    open_pool()
    yield
    close_pool()


app = FastAPI(
    title="Telemetria e Gestão de Pista",
    description="API para gestão de circuitos, pilotos, veículos (reais e simuladores), "
    "sessões e voltas cronometradas. Todas as consultas usam SQL puro (psycopg3).",
    version="1.0.0",
    lifespan=lifespan,
)

_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ------------------------------------------------- erros do banco -> HTTP
def _detalhe(exc: errors.Error) -> str:
    diag = exc.diag
    return diag.message_detail or diag.message_primary or str(exc)


@app.exception_handler(errors.UniqueViolation)
async def _unique(_: Request, exc: errors.UniqueViolation):
    return JSONResponse(status_code=409, content={"detail": f"Registro duplicado: {_detalhe(exc)}"})


@app.exception_handler(errors.ForeignKeyViolation)
async def _fk(_: Request, exc: errors.ForeignKeyViolation):
    return JSONResponse(status_code=422, content={"detail": f"Referência inválida: {_detalhe(exc)}"})


@app.exception_handler(errors.CheckViolation)
async def _check(_: Request, exc: errors.CheckViolation):
    return JSONResponse(status_code=422, content={"detail": f"Regra de integridade violada: {_detalhe(exc)}"})


@app.exception_handler(errors.NotNullViolation)
async def _notnull(_: Request, exc: errors.NotNullViolation):
    return JSONResponse(status_code=422, content={"detail": f"Campo obrigatório ausente: {_detalhe(exc)}"})


def _404(entidade: str, feminino: bool = False):
    raise HTTPException(status_code=404, detail=f"{entidade} não encontrad{'a' if feminino else 'o'}")


Conn = Depends(get_conn)


# ------------------------------------------------------------------ health
@app.get("/", tags=["Status"])
def raiz():
    return {"api": app.title, "versao": app.version, "docs": "/docs"}


@app.get("/health", tags=["Status"])
def health(conn: Connection = Conn):
    conn.execute("SELECT 1")
    return {"status": "ok", "database": "ok"}


# --------------------------------------------------------------- Circuitos
@app.get("/circuitos", response_model=list[CircuitoOut], tags=["Circuitos"])
def listar_circuitos(
    busca: str | None = Query(None, description="Busca textual por nome, cidade ou país"),
    conn: Connection = Conn,
):
    return circuito_repo.listar(conn, busca)


@app.get("/circuitos/{id_circuito}", response_model=CircuitoOut, tags=["Circuitos"])
def obter_circuito(id_circuito: int, conn: Connection = Conn):
    return circuito_repo.buscar(conn, id_circuito) or _404("Circuito")


@app.get("/circuitos/{id_circuito}/sessoes", response_model=list[SessaoOut], tags=["Circuitos"])
def sessoes_do_circuito(id_circuito: int, conn: Connection = Conn):
    if not circuito_repo.buscar(conn, id_circuito):
        _404("Circuito")
    return circuito_repo.listar_sessoes(conn, id_circuito)


@app.post("/circuitos", response_model=CircuitoOut, status_code=201, tags=["Circuitos"])
def criar_circuito(body: CircuitoIn, conn: Connection = Conn):
    return circuito_repo.criar(conn, body.model_dump())


@app.put("/circuitos/{id_circuito}", response_model=CircuitoOut, tags=["Circuitos"])
def atualizar_circuito(id_circuito: int, body: CircuitoIn, conn: Connection = Conn):
    return circuito_repo.atualizar(conn, id_circuito, body.model_dump()) or _404("Circuito")


@app.delete("/circuitos/{id_circuito}", status_code=204, tags=["Circuitos"])
def remover_circuito(id_circuito: int, conn: Connection = Conn):
    if not circuito_repo.remover(conn, id_circuito):
        _404("Circuito")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ----------------------------------------------------------------- Pilotos
@app.get("/pilotos", response_model=list[PilotoOut], tags=["Pilotos"])
def listar_pilotos(
    busca: str | None = Query(None, description="Busca textual por nome ou nacionalidade"),
    nacionalidade: str | None = None,
    conn: Connection = Conn,
):
    return piloto_repo.listar(conn, busca=busca, nacionalidade=nacionalidade)


@app.get("/pilotos/{id_piloto}", response_model=PilotoOut, tags=["Pilotos"])
def obter_piloto(id_piloto: int, conn: Connection = Conn):
    return piloto_repo.buscar(conn, id_piloto) or _404("Piloto")


@app.get("/pilotos/{id_piloto}/veiculos", response_model=list[VeiculoDoPiloto], tags=["Pilotos"])
def veiculos_do_piloto(id_piloto: int, conn: Connection = Conn):
    if not piloto_repo.buscar(conn, id_piloto):
        _404("Piloto")
    return piloto_repo.listar_veiculos(conn, id_piloto)


@app.post("/pilotos", response_model=PilotoOut, status_code=201, tags=["Pilotos"])
def criar_piloto(body: PilotoIn, conn: Connection = Conn):
    return piloto_repo.criar(conn, body.model_dump())


@app.put("/pilotos/{id_piloto}", response_model=PilotoOut, tags=["Pilotos"])
def atualizar_piloto(id_piloto: int, body: PilotoIn, conn: Connection = Conn):
    return piloto_repo.atualizar(conn, id_piloto, body.model_dump()) or _404("Piloto")


@app.delete("/pilotos/{id_piloto}", status_code=204, tags=["Pilotos"])
def remover_piloto(id_piloto: int, conn: Connection = Conn):
    if not piloto_repo.remover(conn, id_piloto):
        _404("Piloto")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- Veículos
@app.get("/veiculos", response_model=list[VeiculoOut], tags=["Veículos"])
def listar_veiculos(
    tipo_veiculo: str | None = Query(None, description="Filtra pela especialização (REAL ou SIMULADOR)"),
    tipo: str | None = Query(None, description="Alias para tipo_veiculo"),
    busca: str | None = Query(None, description="Busca textual por modelo, chassi ou software"),
    conn: Connection = Conn,
):
    return veiculo_repo.listar(conn, tipo_veiculo=tipo_veiculo or tipo, busca=busca)


@app.get("/veiculos/{id_veiculo}", response_model=VeiculoOut, tags=["Veículos"])
def obter_veiculo(id_veiculo: int, conn: Connection = Conn):
    return veiculo_repo.buscar(conn, id_veiculo) or _404("Veículo")


@app.post("/veiculos", response_model=VeiculoOut, status_code=201, tags=["Veículos"])
def criar_veiculo(body: VeiculoIn, conn: Connection = Conn):
    return veiculo_repo.criar(conn, body.model_dump())


@app.put("/veiculos/{id_veiculo}", response_model=VeiculoOut, tags=["Veículos"])
def atualizar_veiculo(id_veiculo: int, body: VeiculoIn, conn: Connection = Conn):
    atual = veiculo_repo.buscar(conn, id_veiculo) or _404("Veículo")
    if atual["tipo_veiculo"] != body.tipo_veiculo:
        raise HTTPException(status_code=422, detail="Não é permitido alterar o tipo do veículo")
    return veiculo_repo.atualizar(conn, id_veiculo, body.model_dump())


@app.delete("/veiculos/{id_veiculo}", status_code=204, tags=["Veículos"])
def remover_veiculo(id_veiculo: int, conn: Connection = Conn):
    if not veiculo_repo.remover(conn, id_veiculo):
        _404("Veículo")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------- Conduz (Piloto x Veículo)
@app.get("/veiculos/{id_veiculo}/pilotos", response_model=list[PilotoDoVeiculo], tags=["Conduz"])
def pilotos_do_veiculo(id_veiculo: int, conn: Connection = Conn):
    if not veiculo_repo.buscar(conn, id_veiculo):
        _404("Veículo")
    return veiculo_repo.listar_pilotos(conn, id_veiculo)


@app.post("/veiculos/{id_veiculo}/pilotos/{id_piloto}", response_model=ConduzOut, status_code=201, tags=["Conduz"])
def vincular_piloto(id_veiculo: int, id_piloto: int, conn: Connection = Conn):
    return veiculo_repo.vincular_piloto(conn, id_veiculo, id_piloto)


@app.delete("/veiculos/{id_veiculo}/pilotos/{id_piloto}", status_code=204, tags=["Conduz"])
def desvincular_piloto(id_veiculo: int, id_piloto: int, conn: Connection = Conn):
    if not veiculo_repo.desvincular_piloto(conn, id_veiculo, id_piloto):
        _404("Vínculo")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ----------------------------------------------------------------- Sessões
@app.get("/sessoes", response_model=list[SessaoOut], tags=["Sessões"])
def listar_sessoes(
    id_circuito: int | None = None,
    tipo_sessao: str | None = Query(None, description="TREINO, CLASSIFICACAO ou CORRIDA"),
    tipo: str | None = Query(None, description="Alias para tipo_sessao"),
    condicao_climatica: str | None = Query(None, description="Busca textual pela condição climática"),
    conn: Connection = Conn,
):
    return sessao_repo.listar(
        conn,
        id_circuito=id_circuito,
        tipo_sessao=tipo_sessao or tipo,
        condicao_climatica=condicao_climatica,
    )


@app.get("/sessoes/{id_sessao}", response_model=SessaoOut, tags=["Sessões"])
def obter_sessao(id_sessao: int, conn: Connection = Conn):
    return sessao_repo.buscar(conn, id_sessao) or _404("Sessão", feminino=True)


@app.post("/sessoes", response_model=SessaoOut, status_code=201, tags=["Sessões"])
def criar_sessao(body: SessaoIn, conn: Connection = Conn):
    return sessao_repo.criar(conn, body.model_dump())


@app.put("/sessoes/{id_sessao}", response_model=SessaoOut, tags=["Sessões"])
def atualizar_sessao(id_sessao: int, body: SessaoIn, conn: Connection = Conn):
    return sessao_repo.atualizar(conn, id_sessao, body.model_dump()) or _404("Sessão", feminino=True)


@app.delete("/sessoes/{id_sessao}", status_code=204, tags=["Sessões"])
def remover_sessao(id_sessao: int, conn: Connection = Conn):
    if not sessao_repo.remover(conn, id_sessao):
        _404("Sessão", feminino=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ Voltas
@app.get("/voltas", response_model=list[VoltaOut], tags=["Voltas"])
def listar_voltas(
    id_sessao: int | None = None,
    id_piloto: int | None = None,
    limite: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    conn: Connection = Conn,
):
    return volta_repo.listar(conn, id_sessao, id_piloto, limite, offset)


@app.get("/voltas/{id_volta}", response_model=VoltaOut, tags=["Voltas"])
def obter_volta(id_volta: int, conn: Connection = Conn):
    return volta_repo.buscar(conn, id_volta) or _404("Volta", feminino=True)


@app.post("/voltas", response_model=VoltaOut, status_code=201, tags=["Voltas"])
def criar_volta(body: VoltaIn, conn: Connection = Conn):
    return volta_repo.criar(conn, body.model_dump())


@app.put("/voltas/{id_volta}", response_model=VoltaOut, tags=["Voltas"])
def atualizar_volta(id_volta: int, body: VoltaIn, conn: Connection = Conn):
    return volta_repo.atualizar(conn, id_volta, body.model_dump()) or _404("Volta", feminino=True)


@app.delete("/voltas/{id_volta}", status_code=204, tags=["Voltas"])
def remover_volta(id_volta: int, conn: Connection = Conn):
    if not volta_repo.remover(conn, id_volta):
        _404("Volta", feminino=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# -------------------------------------------------------------- Telemetria
@app.get("/telemetria/voltas", response_model=list[VoltaTelemetria], tags=["Telemetria"])
def telemetria_voltas(
    id_sessao: int | None = None,
    tipo_sessao: str | None = Query(None, description="TREINO, CLASSIFICACAO ou CORRIDA"),
    sessao: str | None = Query(None, description="ID numérico ou tipo da sessão"),
    id_piloto: int | None = None,
    piloto: str | None = Query(None, description="Busca textual pelo nome do piloto"),
    id_circuito: int | None = None,
    circuito: str | None = Query(None, description="Busca textual pelo nome do circuito"),
    id_veiculo: int | None = None,
    veiculo: str | None = Query(None, description="Busca textual por modelo, chassi ou software"),
    tipo_veiculo: str | None = Query(None, description="REAL ou SIMULADOR"),
    apenas_validas: bool = False,
    limite: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    conn: Connection = Conn,
):
    """Voltas completas e setorizadas (JOIN Volta × Piloto × Veículo × Sessão × Circuito)."""
    return telemetria_repo.voltas_completas(
        conn,
        id_sessao=id_sessao,
        tipo_sessao=tipo_sessao,
        sessao=sessao,
        id_piloto=id_piloto,
        piloto=piloto,
        id_circuito=id_circuito,
        circuito=circuito,
        id_veiculo=id_veiculo,
        veiculo=veiculo,
        tipo_veiculo=tipo_veiculo,
        apenas_validas=apenas_validas,
        limite=limite,
        offset=offset,
    )


@app.get("/telemetria/ranking/{id_sessao}", response_model=list[RankingItem], tags=["Telemetria"])
def telemetria_ranking(id_sessao: int, conn: Connection = Conn):
    """Classificação da sessão pela melhor volta válida de cada piloto, com gaps."""
    if not sessao_repo.buscar(conn, id_sessao):
        _404("Sessão", feminino=True)
    return telemetria_repo.ranking_sessao(conn, id_sessao)


@app.get("/telemetria/setores/{id_sessao}", response_model=list[MelhorSetorPiloto], tags=["Telemetria"])
def telemetria_setores(id_sessao: int, conn: Connection = Conn):
    """Melhores setores por piloto e volta ideal teórica."""
    if not sessao_repo.buscar(conn, id_sessao):
        _404("Sessão", feminino=True)
    return telemetria_repo.melhores_setores(conn, id_sessao)


@app.get("/telemetria/estatisticas/pilotos", response_model=list[EstatisticaPiloto], tags=["Telemetria"])
def telemetria_estatisticas(
    id_sessao: int | None = None,
    tipo_sessao: str | None = None,
    sessao: str | None = None,
    id_piloto: int | None = None,
    piloto: str | None = None,
    id_circuito: int | None = None,
    circuito: str | None = None,
    id_veiculo: int | None = None,
    veiculo: str | None = None,
    tipo_veiculo: str | None = None,
    apenas_validas: bool = False,
    conn: Connection = Conn,
):
    return telemetria_repo.estatisticas_pilotos(
        conn,
        id_sessao=id_sessao,
        tipo_sessao=tipo_sessao,
        sessao=sessao,
        id_piloto=id_piloto,
        piloto=piloto,
        id_circuito=id_circuito,
        circuito=circuito,
        id_veiculo=id_veiculo,
        veiculo=veiculo,
        tipo_veiculo=tipo_veiculo,
        apenas_validas=apenas_validas,
    )


@app.get("/telemetria/recordes", response_model=list[RecordeCircuito], tags=["Telemetria"])
def telemetria_recordes(
    id_sessao: int | None = None,
    tipo_sessao: str | None = None,
    sessao: str | None = None,
    id_piloto: int | None = None,
    piloto: str | None = None,
    id_circuito: int | None = None,
    circuito: str | None = None,
    id_veiculo: int | None = None,
    veiculo: str | None = None,
    tipo_veiculo: str | None = None,
    conn: Connection = Conn,
):
    return telemetria_repo.recordes_circuitos(
        conn,
        id_sessao=id_sessao,
        tipo_sessao=tipo_sessao,
        sessao=sessao,
        id_piloto=id_piloto,
        piloto=piloto,
        id_circuito=id_circuito,
        circuito=circuito,
        id_veiculo=id_veiculo,
        veiculo=veiculo,
        tipo_veiculo=tipo_veiculo,
    )


@app.get("/telemetria/veiculos-compartilhados", response_model=list[VeiculoCompartilhado], tags=["Telemetria"])
def telemetria_compartilhados(conn: Connection = Conn):
    """Veículos com mais de um piloto vinculado (substituições/reservas)."""
    return telemetria_repo.veiculos_compartilhados(conn)


@app.get("/telemetria/real-vs-simulador", response_model=list[RealVsSimulador], tags=["Telemetria"])
def telemetria_real_vs_sim(conn: Connection = Conn):
    """Correlação entre a melhor volta no carro real e no simulador, por piloto/circuito."""
    return telemetria_repo.real_vs_simulador(conn)
