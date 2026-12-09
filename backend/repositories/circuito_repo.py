"""Repositório de Circuito — apenas SQL puro parametrizado."""
from psycopg import Connection

_COLS = "id_circuito, nome, cidade, pais, extensao_km"


def listar(conn: Connection, busca: str | None = None) -> list[dict]:
    termo = busca.strip() if busca else ""
    if termo:
        like = f"%{termo}%"
        return conn.execute(
            f"""
            SELECT {_COLS}
              FROM Circuito
             WHERE nome ILIKE %s OR cidade ILIKE %s OR pais ILIKE %s
             ORDER BY nome
            """,
            (like, like, like),
        ).fetchall()
    return conn.execute(f"SELECT {_COLS} FROM Circuito ORDER BY nome").fetchall()


def buscar(conn: Connection, id_circuito: int) -> dict | None:
    return conn.execute(
        f"SELECT {_COLS} FROM Circuito WHERE id_circuito = %s", (id_circuito,)
    ).fetchone()


def criar(conn: Connection, dados: dict) -> dict:
    return conn.execute(
        f"""
        INSERT INTO Circuito (nome, cidade, pais, extensao_km)
        VALUES (%(nome)s, %(cidade)s, %(pais)s, %(extensao_km)s)
        RETURNING {_COLS}
        """,
        dados,
    ).fetchone()


def atualizar(conn: Connection, id_circuito: int, dados: dict) -> dict | None:
    return conn.execute(
        f"""
        UPDATE Circuito
           SET nome = %(nome)s, cidade = %(cidade)s, pais = %(pais)s, extensao_km = %(extensao_km)s
         WHERE id_circuito = %(id)s
        RETURNING {_COLS}
        """,
        {**dados, "id": id_circuito},
    ).fetchone()


def remover(conn: Connection, id_circuito: int) -> bool:
    cur = conn.execute("DELETE FROM Circuito WHERE id_circuito = %s", (id_circuito,))
    return cur.rowcount > 0


def listar_sessoes(conn: Connection, id_circuito: int) -> list[dict]:
    return conn.execute(
        """
        SELECT s.id_sessao, s.tipo_sessao, s.data, s.inicio_hora,
               s.temperatura_asfalto_celsius, s.temperatura_ar_celsius,
               s.condicao_climatica, s.fk_Circuito_id_circuito AS id_circuito,
               c.nome AS nome_circuito
          FROM Sessao s
          JOIN Circuito c ON c.id_circuito = s.fk_Circuito_id_circuito
         WHERE c.id_circuito = %s
         ORDER BY s.data, s.inicio_hora
        """,
        (id_circuito,),
    ).fetchall()
