"""Repositório de Veiculo e suas especializações (Real / Simulador) + Conduz.

A especialização é persistida em duas tabelas: a linha genérica em Veiculo e
a linha específica em Real ou Simulador, ambas na mesma transação.
"""
from psycopg import Connection

_SELECT = """
    SELECT v.id_veiculo, v.modelo, v.peso, v.tipo_veiculo, v.ano_fabricacao,
           r.codigo_chassi, r.km_acumulada, s.software
      FROM Veiculo v
      LEFT JOIN Real r      ON r.fk_Veiculo_id_veiculo = v.id_veiculo
      LEFT JOIN Simulador s ON s.fk_Veiculo_id_veiculo = v.id_veiculo
"""


def listar(
    conn: Connection,
    tipo_veiculo: str | None = None,
    busca: str | None = None,
) -> list[dict]:
    filtros, params = [], []
    if tipo_veiculo and tipo_veiculo.strip():
        filtros.append("v.tipo_veiculo = %s")
        params.append(tipo_veiculo.strip().upper())
    if busca and busca.strip():
        like = f"%{busca.strip()}%"
        filtros.append("(v.modelo ILIKE %s OR r.codigo_chassi ILIKE %s OR s.software ILIKE %s)")
        params.extend([like, like, like])
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    return conn.execute(_SELECT + where + " ORDER BY v.id_veiculo", params).fetchall()


def buscar(conn: Connection, id_veiculo: int) -> dict | None:
    return conn.execute(_SELECT + " WHERE v.id_veiculo = %s", (id_veiculo,)).fetchone()


def _inserir_subtipo(conn: Connection, id_veiculo: int, dados: dict) -> None:
    if dados["tipo_veiculo"] == "REAL":
        conn.execute(
            "INSERT INTO Real (fk_Veiculo_id_veiculo, codigo_chassi, km_acumulada) VALUES (%s, %s, %s)",
            (id_veiculo, dados["codigo_chassi"], dados.get("km_acumulada") or 0),
        )
    else:
        conn.execute(
            "INSERT INTO Simulador (fk_Veiculo_id_veiculo, software) VALUES (%s, %s)",
            (id_veiculo, dados["software"]),
        )


def criar(conn: Connection, dados: dict) -> dict:
    with conn.transaction():
        row = conn.execute(
            """
            INSERT INTO Veiculo (modelo, peso, tipo_veiculo, ano_fabricacao)
            VALUES (%(modelo)s, %(peso)s, %(tipo_veiculo)s, %(ano_fabricacao)s)
            RETURNING id_veiculo
            """,
            dados,
        ).fetchone()
        _inserir_subtipo(conn, row["id_veiculo"], dados)
    return buscar(conn, row["id_veiculo"])


def atualizar(conn: Connection, id_veiculo: int, dados: dict) -> dict | None:
    """Atualiza a generalização e a especialização. O tipo não pode ser alterado
    (regra também garantida por trigger no banco)."""
    with conn.transaction():
        row = conn.execute(
            """
            UPDATE Veiculo
               SET modelo = %(modelo)s, peso = %(peso)s,
                   tipo_veiculo = %(tipo_veiculo)s, ano_fabricacao = %(ano_fabricacao)s
             WHERE id_veiculo = %(id)s
            RETURNING id_veiculo
            """,
            {**dados, "id": id_veiculo},
        ).fetchone()
        if row is None:
            return None
        if dados["tipo_veiculo"] == "REAL":
            conn.execute(
                "UPDATE Real SET codigo_chassi = %s, km_acumulada = %s WHERE fk_Veiculo_id_veiculo = %s",
                (dados["codigo_chassi"], dados.get("km_acumulada") or 0, id_veiculo),
            )
        else:
            conn.execute(
                "UPDATE Simulador SET software = %s WHERE fk_Veiculo_id_veiculo = %s",
                (dados["software"], id_veiculo),
            )
    return buscar(conn, id_veiculo)


def remover(conn: Connection, id_veiculo: int) -> bool:
    # ON DELETE CASCADE remove Real/Simulador, Conduz e Voltas associadas.
    return conn.execute("DELETE FROM Veiculo WHERE id_veiculo = %s", (id_veiculo,)).rowcount > 0


# ------------------------------------------------------------------ Conduz
def listar_pilotos(conn: Connection, id_veiculo: int) -> list[dict]:
    return conn.execute(
        """
        SELECT p.id_piloto, p.nome, p.nacionalidade, p.licenca
          FROM Conduz c
          JOIN Piloto p ON p.id_piloto = c.fk_Piloto_id_piloto
         WHERE c.fk_Veiculo_id_veiculo = %s
         ORDER BY p.nome
        """,
        (id_veiculo,),
    ).fetchall()


def vincular_piloto(conn: Connection, id_veiculo: int, id_piloto: int) -> dict:
    return conn.execute(
        """
        INSERT INTO Conduz (fk_Veiculo_id_veiculo, fk_Piloto_id_piloto)
        VALUES (%s, %s)
        RETURNING fk_Veiculo_id_veiculo AS id_veiculo, fk_Piloto_id_piloto AS id_piloto
        """,
        (id_veiculo, id_piloto),
    ).fetchone()


def desvincular_piloto(conn: Connection, id_veiculo: int, id_piloto: int) -> bool:
    return conn.execute(
        "DELETE FROM Conduz WHERE fk_Veiculo_id_veiculo = %s AND fk_Piloto_id_piloto = %s",
        (id_veiculo, id_piloto),
    ).rowcount > 0
