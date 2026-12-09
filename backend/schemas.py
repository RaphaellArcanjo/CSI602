"""Modelos Pydantic usados SOMENTE para validar a entrada/saída JSON da API.

Não há mapeamento objeto-relacional: os repositórios executam SQL puro e
retornam dicionários, que o FastAPI valida/serializa com estes modelos.
"""
from datetime import date, time
from typing import Literal

from pydantic import BaseModel, Field, model_validator

TipoSessao = Literal["TREINO", "CLASSIFICACAO", "CORRIDA"]
TipoVeiculo = Literal["REAL", "SIMULADOR"]
Licenca = Literal["S", "A", "B", "C", "D"]


# ----------------------------------------------------------------- Circuito
class CircuitoIn(BaseModel):
    nome: str = Field(..., min_length=1, max_length=100, examples=["Autódromo José Carlos Pace (Interlagos)"])
    cidade: str | None = Field(None, max_length=80, examples=["São Paulo"])
    pais: str | None = Field(None, max_length=60, examples=["Brasil"])
    extensao_km: float | None = Field(None, gt=0, lt=1000, examples=[4.309])


class CircuitoOut(CircuitoIn):
    id_circuito: int


# ------------------------------------------------------------------- Piloto
class PilotoIn(BaseModel):
    nome: str = Field(..., min_length=1, max_length=100, examples=["Ayrton Senna"])
    licenca: Licenca = Field(..., examples=["S"])
    data_nascimento: date | None = Field(None, examples=["1960-03-21"])
    nacionalidade: str | None = Field(None, max_length=60, examples=["Brasil"])


class PilotoOut(PilotoIn):
    id_piloto: int


# ------------------------------------------------------------------ Veiculo
class VeiculoIn(BaseModel):
    """Veículo genérico + atributos da especialização (Real ou Simulador)."""

    modelo: str = Field(..., min_length=1, max_length=100, examples=["Ferrari SF-24"])
    peso: float | None = Field(None, gt=0, examples=[798.0])
    tipo_veiculo: TipoVeiculo = Field(..., examples=["REAL"])
    ano_fabricacao: int | None = Field(None, ge=1950, le=2100, examples=[2024])
    # Real
    codigo_chassi: str | None = Field(None, max_length=40, examples=["SF24-16"])
    km_acumulada: float | None = Field(None, ge=0, examples=[1200.5])
    # Simulador
    software: str | None = Field(None, max_length=60, examples=["rFactor Pro"])

    @model_validator(mode="after")
    def _valida_especializacao(self):
        if self.tipo_veiculo == "REAL":
            if not self.codigo_chassi:
                raise ValueError("Veículo REAL exige 'codigo_chassi'")
            if self.software is not None:
                raise ValueError("Veículo REAL não possui 'software'")
        else:
            if not self.software:
                raise ValueError("Veículo SIMULADOR exige 'software'")
            if self.codigo_chassi is not None or self.km_acumulada is not None:
                raise ValueError("Veículo SIMULADOR não possui 'codigo_chassi'/'km_acumulada'")
        return self


class VeiculoOut(BaseModel):
    id_veiculo: int
    modelo: str
    peso: float | None
    tipo_veiculo: TipoVeiculo
    ano_fabricacao: int | None
    codigo_chassi: str | None = None
    km_acumulada: float | None = None
    software: str | None = None


# ------------------------------------------------------------------- Conduz
class ConduzOut(BaseModel):
    id_veiculo: int
    id_piloto: int


class PilotoDoVeiculo(BaseModel):
    id_piloto: int
    nome: str
    nacionalidade: str | None
    licenca: str


class VeiculoDoPiloto(BaseModel):
    id_veiculo: int
    modelo: str
    tipo_veiculo: TipoVeiculo
    codigo_chassi: str | None = None
    software: str | None = None


# ------------------------------------------------------------------- Sessao
class SessaoIn(BaseModel):
    tipo_sessao: TipoSessao = Field(..., examples=["CLASSIFICACAO"])
    data: date = Field(..., examples=["2024-11-02"])
    inicio_hora: time | None = Field(None, examples=["15:00:00"])
    temperatura_asfalto_celsius: float | None = Field(None, examples=[42.5])
    temperatura_ar_celsius: float | None = Field(None, examples=[27.0])
    condicao_climatica: str | None = Field(None, max_length=30, examples=["Ensolarado"])
    id_circuito: int = Field(..., examples=[1])


class SessaoOut(SessaoIn):
    id_sessao: int
    nome_circuito: str | None = None


# -------------------------------------------------------------------- Volta
class VoltaIn(BaseModel):
    numero_volta: int = Field(..., gt=0, examples=[12])
    tempo_s1_ms: int = Field(..., gt=0, examples=[17950])
    tempo_s2_ms: int = Field(..., gt=0, examples=[34880])
    tempo_s3_ms: int = Field(..., gt=0, examples=[17620])
    volta_valida: bool = True
    velocidade_maxima_kmh: float | None = Field(None, gt=0, examples=[327.4])
    id_sessao: int = Field(..., examples=[7])
    id_piloto: int = Field(..., examples=[1])
    id_veiculo: int = Field(..., examples=[1])


class VoltaOut(VoltaIn):
    id_volta: int
    tempo_volta_ms: int


# --------------------------------------------------------------- Telemetria
class VoltaTelemetria(BaseModel):
    id_volta: int
    numero_volta: int
    tempo_s1_ms: int
    tempo_s2_ms: int
    tempo_s3_ms: int
    tempo_volta_ms: int
    tempo_volta_formatado: str
    volta_valida: bool
    velocidade_maxima_kmh: float | None
    id_sessao: int
    tipo_sessao: str
    data: date
    condicao_climatica: str | None
    id_circuito: int
    circuito: str
    pais: str | None
    id_piloto: int
    piloto: str
    id_veiculo: int
    modelo: str
    tipo_veiculo: str
    codigo_chassi: str | None
    software: str | None


class RankingItem(BaseModel):
    posicao: int
    id_piloto: int
    piloto: str
    nacionalidade: str | None
    id_veiculo: int
    modelo: str
    tipo_veiculo: str
    id_volta: int
    numero_volta: int
    tempo_s1_ms: int
    tempo_s2_ms: int
    tempo_s3_ms: int
    melhor_volta_ms: int
    melhor_volta_formatada: str
    gap_lider_ms: int
    gap_anterior_ms: int | None
    velocidade_maxima_kmh: float | None
    voltas_validas: int


class MelhorSetorPiloto(BaseModel):
    id_piloto: int
    piloto: str
    melhor_s1_ms: int
    melhor_s2_ms: int
    melhor_s3_ms: int
    volta_ideal_ms: int
    volta_ideal_formatada: str
    melhor_volta_real_ms: int
    potencial_ganho_ms: int


class EstatisticaPiloto(BaseModel):
    id_piloto: int
    piloto: str
    total_voltas: int
    voltas_validas: int
    voltas_invalidas: int
    percentual_validas: float
    sessoes_disputadas: int
    circuitos_distintos: int
    velocidade_maxima_kmh: float | None
    tempo_total_pista_ms: int


class RecordeCircuito(BaseModel):
    id_circuito: int
    circuito: str
    pais: str | None
    extensao_km: float | None
    id_volta: int
    tempo_volta_ms: int
    tempo_volta_formatado: str
    velocidade_media_kmh: float | None
    piloto: str
    modelo: str
    tipo_veiculo: str
    tipo_sessao: str
    data: date


class VeiculoCompartilhado(BaseModel):
    id_veiculo: int
    modelo: str
    tipo_veiculo: str
    codigo_chassi: str | None
    software: str | None
    qtd_pilotos: int
    pilotos: list[str]


class RealVsSimulador(BaseModel):
    id_piloto: int
    piloto: str
    id_circuito: int
    circuito: str
    melhor_real_ms: int | None
    melhor_simulador_ms: int | None
    diferenca_ms: int | None
