"""Repositório de Volta — SQL puro.

O tempo total da volta é sempre calculado como S1 + S2 + S3 (o banco também
garante essa regra via CHECK).
"""
from psycopg import Connection

_COLS = """
    id_volta, numero_volta, tempo_s1_ms, tempo_s2_ms, tempo_s3_ms, tempo_volta_ms,
    volta_valida, velocidade_maxima_kmh,
    fk_Sessao_id_sessao   AS id_sessao,
    fk_Piloto_id_piloto   AS id_piloto,
    fk_Veiculo_id_veiculo AS id_veiculo
"""


def listar(
    conn: Connection,
    id_sessao: int | None = None,
    id_piloto: int | None = None,
    limite: int = 200,
    offset: int = 0,
) -> list[dict]:
    filtros, params = [], []
    if id_sessao is not None:
        filtros.append("fk_Sessao_id_sessao = %s")
        params.append(id_sessao)
    if id_piloto is not None:
        filtros.append("fk_Piloto_id_piloto = %s")
        params.append(id_piloto)
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    params += [limite, offset]
    return conn.execute(
        f"SELECT {_COLS} FROM Volta{where} ORDER BY id_volta LIMIT %s OFFSET %s", params
    ).fetchall()


def buscar(conn: Connection, id_volta: int) -> dict | None:
    return conn.execute(f"SELECT {_COLS} FROM Volta WHERE id_volta = %s", (id_volta,)).fetchone()


def _params(dados: dict) -> dict:
    return {**dados, "tempo_volta_ms": dados["tempo_s1_ms"] + dados["tempo_s2_ms"] + dados["tempo_s3_ms"]}


def criar(conn: Connection, dados: dict) -> dict:
    return conn.execute(
        f"""
        INSERT INTO Volta (numero_volta, tempo_s1_ms, tempo_s2_ms, tempo_s3_ms, tempo_volta_ms,
                           volta_valida, velocidade_maxima_kmh,
                           fk_Sessao_id_sessao, fk_Piloto_id_piloto, fk_Veiculo_id_veiculo)
        VALUES (%(numero_volta)s, %(tempo_s1_ms)s, %(tempo_s2_ms)s, %(tempo_s3_ms)s, %(tempo_volta_ms)s,
                %(volta_valida)s, %(velocidade_maxima_kmh)s,
                %(id_sessao)s, %(id_piloto)s, %(id_veiculo)s)
        RETURNING {_COLS}
        """,
        _params(dados),
    ).fetchone()


def atualizar(conn: Connection, id_volta: int, dados: dict) -> dict | None:
    return conn.execute(
        f"""
        UPDATE Volta
           SET numero_volta = %(numero_volta)s,
               tempo_s1_ms = %(tempo_s1_ms)s, tempo_s2_ms = %(tempo_s2_ms)s,
               tempo_s3_ms = %(tempo_s3_ms)s, tempo_volta_ms = %(tempo_volta_ms)s,
               volta_valida = %(volta_valida)s, velocidade_maxima_kmh = %(velocidade_maxima_kmh)s,
               fk_Sessao_id_sessao = %(id_sessao)s, fk_Piloto_id_piloto = %(id_piloto)s,
               fk_Veiculo_id_veiculo = %(id_veiculo)s
         WHERE id_volta = %(id)s
        RETURNING {_COLS}
        """,
        {**_params(dados), "id": id_volta},
    ).fetchone()


def remover(conn: Connection, id_volta: int) -> bool:
    return conn.execute("DELETE FROM Volta WHERE id_volta = %s", (id_volta,)).rowcount > 0
