"""Repositório de Piloto (e consultas da associativa Conduz) — SQL puro."""
from psycopg import Connection

_COLS = "id_piloto, nome, licenca, data_nascimento, nacionalidade"


def listar(
    conn: Connection,
    busca: str | None = None,
    nacionalidade: str | None = None,
) -> list[dict]:
    filtros, params = [], []
    if busca and busca.strip():
        like = f"%{busca.strip()}%"
        filtros.append("(nome ILIKE %s OR nacionalidade ILIKE %s)")
        params.extend([like, like])
    if nacionalidade and nacionalidade.strip():
        filtros.append("nacionalidade ILIKE %s")
        params.append(f"%{nacionalidade.strip()}%")
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    return conn.execute(f"SELECT {_COLS} FROM Piloto{where} ORDER BY nome", params).fetchall()


def buscar(conn: Connection, id_piloto: int) -> dict | None:
    return conn.execute(f"SELECT {_COLS} FROM Piloto WHERE id_piloto = %s", (id_piloto,)).fetchone()


def criar(conn: Connection, dados: dict) -> dict:
    return conn.execute(
        f"""
        INSERT INTO Piloto (nome, licenca, data_nascimento, nacionalidade)
        VALUES (%(nome)s, %(licenca)s, %(data_nascimento)s, %(nacionalidade)s)
        RETURNING {_COLS}
        """,
        dados,
    ).fetchone()


def atualizar(conn: Connection, id_piloto: int, dados: dict) -> dict | None:
    return conn.execute(
        f"""
        UPDATE Piloto
           SET nome = %(nome)s, licenca = %(licenca)s,
               data_nascimento = %(data_nascimento)s, nacionalidade = %(nacionalidade)s
         WHERE id_piloto = %(id)s
        RETURNING {_COLS}
        """,
        {**dados, "id": id_piloto},
    ).fetchone()


def remover(conn: Connection, id_piloto: int) -> bool:
    return conn.execute("DELETE FROM Piloto WHERE id_piloto = %s", (id_piloto,)).rowcount > 0


def listar_veiculos(conn: Connection, id_piloto: int) -> list[dict]:
    """Veículos (reais e simuladores) que o piloto conduz — JOIN com Conduz e subtipos."""
    return conn.execute(
        """
        SELECT v.id_veiculo, v.modelo, v.tipo_veiculo, r.codigo_chassi, s.software
          FROM Conduz c
          JOIN Veiculo v        ON v.id_veiculo = c.fk_Veiculo_id_veiculo
          LEFT JOIN Real r      ON r.fk_Veiculo_id_veiculo = v.id_veiculo
          LEFT JOIN Simulador s ON s.fk_Veiculo_id_veiculo = v.id_veiculo
         WHERE c.fk_Piloto_id_piloto = %s
         ORDER BY v.tipo_veiculo, v.modelo
        """,
        (id_piloto,),
    ).fetchall()
