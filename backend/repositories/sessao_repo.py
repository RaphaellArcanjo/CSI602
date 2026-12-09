"""Repositório de Sessao — SQL puro."""
from psycopg import Connection

_SELECT = """
    SELECT s.id_sessao, s.tipo_sessao, s.data, s.inicio_hora,
           s.temperatura_asfalto_celsius, s.temperatura_ar_celsius,
           s.condicao_climatica, s.fk_Circuito_id_circuito AS id_circuito,
           c.nome AS nome_circuito
      FROM Sessao s
      JOIN Circuito c ON c.id_circuito = s.fk_Circuito_id_circuito
"""

_PARAMS_SQL = """
    %(tipo_sessao)s, %(data)s, %(inicio_hora)s, %(temperatura_asfalto_celsius)s,
    %(temperatura_ar_celsius)s, %(condicao_climatica)s, %(id_circuito)s
"""


def listar(
    conn: Connection,
    id_circuito: int | None = None,
    tipo_sessao: str | None = None,
    condicao_climatica: str | None = None,
) -> list[dict]:
    filtros, params = [], []
    if id_circuito is not None:
        filtros.append("s.fk_Circuito_id_circuito = %s")
        params.append(id_circuito)
    if tipo_sessao and tipo_sessao.strip():
        filtros.append("s.tipo_sessao = %s")
        params.append(tipo_sessao.strip().upper())
    if condicao_climatica and condicao_climatica.strip():
        filtros.append("s.condicao_climatica ILIKE %s")
        params.append(f"%{condicao_climatica.strip()}%")
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    return conn.execute(_SELECT + where + " ORDER BY s.data, s.inicio_hora", params).fetchall()


def buscar(conn: Connection, id_sessao: int) -> dict | None:
    return conn.execute(_SELECT + " WHERE s.id_sessao = %s", (id_sessao,)).fetchone()


def criar(conn: Connection, dados: dict) -> dict:
    row = conn.execute(
        f"""
        INSERT INTO Sessao (tipo_sessao, data, inicio_hora, temperatura_asfalto_celsius,
                            temperatura_ar_celsius, condicao_climatica, fk_Circuito_id_circuito)
        VALUES ({_PARAMS_SQL})
        RETURNING id_sessao
        """,
        dados,
    ).fetchone()
    return buscar(conn, row["id_sessao"])


def atualizar(conn: Connection, id_sessao: int, dados: dict) -> dict | None:
    row = conn.execute(
        """
        UPDATE Sessao
           SET tipo_sessao = %(tipo_sessao)s, data = %(data)s, inicio_hora = %(inicio_hora)s,
               temperatura_asfalto_celsius = %(temperatura_asfalto_celsius)s,
               temperatura_ar_celsius = %(temperatura_ar_celsius)s,
               condicao_climatica = %(condicao_climatica)s,
               fk_Circuito_id_circuito = %(id_circuito)s
         WHERE id_sessao = %(id)s
        RETURNING id_sessao
        """,
        {**dados, "id": id_sessao},
    ).fetchone()
    return buscar(conn, id_sessao) if row else None


def remover(conn: Connection, id_sessao: int) -> bool:
    return conn.execute("DELETE FROM Sessao WHERE id_sessao = %s", (id_sessao,)).rowcount > 0
