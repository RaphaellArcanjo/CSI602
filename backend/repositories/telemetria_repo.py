"""Consultas analíticas de telemetria (JOINs, agregações e funções de janela) — SQL puro."""
from psycopg import Connection


def _fmt(col: str) -> str:
    """Expressão SQL que formata milissegundos como M:SS.mmm (ex.: 1:10.512)."""
    return f"TO_CHAR(make_interval(secs => ({col}) / 1000.0::double precision), 'FMMI:SS.MS')"


def _build_filtros_telemetria(
    *,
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
) -> tuple[list[str], list]:
    """Constrói cláusulas WHERE parametrizadas (%s) para consultas de telemetria."""
    filtros, params = [], []
    if id_sessao is not None:
        filtros.append("s.id_sessao = %s")
        params.append(id_sessao)
    if tipo_sessao and tipo_sessao.strip():
        filtros.append("s.tipo_sessao = %s")
        params.append(tipo_sessao.strip().upper())
    if sessao and sessao.strip():
        s_val = sessao.strip()
        if s_val.isdigit():
            filtros.append("s.id_sessao = %s")
            params.append(int(s_val))
        else:
            filtros.append("s.tipo_sessao = %s")
            params.append(s_val.upper())
    if id_piloto is not None:
        filtros.append("p.id_piloto = %s")
        params.append(id_piloto)
    if piloto and piloto.strip():
        filtros.append("p.nome ILIKE %s")
        params.append(f"%{piloto.strip()}%")
    if id_circuito is not None:
        filtros.append("c.id_circuito = %s")
        params.append(id_circuito)
    if circuito and circuito.strip():
        filtros.append("c.nome ILIKE %s")
        params.append(f"%{circuito.strip()}%")
    if id_veiculo is not None:
        filtros.append("ve.id_veiculo = %s")
        params.append(id_veiculo)
    if veiculo and veiculo.strip():
        like = f"%{veiculo.strip()}%"
        filtros.append("(ve.modelo ILIKE %s OR r.codigo_chassi ILIKE %s OR si.software ILIKE %s)")
        params.extend([like, like, like])
    if tipo_veiculo and tipo_veiculo.strip():
        filtros.append("ve.tipo_veiculo = %s")
        params.append(tipo_veiculo.strip().upper())
    if apenas_validas:
        filtros.append("v.volta_valida = TRUE")
    return filtros, params


def voltas_completas(
    conn: Connection,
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
    limite: int = 200,
    offset: int = 0,
) -> list[dict]:
    """Voltas com JOIN entre Volta, Piloto, Veiculo (+ subtipos), Sessao e Circuito."""
    filtros, params = _build_filtros_telemetria(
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
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    params += [limite, offset]
    sql = f"""
        SELECT v.id_volta, v.numero_volta,
               v.tempo_s1_ms, v.tempo_s2_ms, v.tempo_s3_ms, v.tempo_volta_ms,
               {_fmt('v.tempo_volta_ms')} AS tempo_volta_formatado,
               v.volta_valida, v.velocidade_maxima_kmh,
               s.id_sessao, s.tipo_sessao, s.data, s.condicao_climatica,
               c.id_circuito, c.nome AS circuito, c.pais,
               p.id_piloto, p.nome AS piloto,
               ve.id_veiculo, ve.modelo, ve.tipo_veiculo,
               r.codigo_chassi, si.software
          FROM Volta v
          JOIN Sessao s          ON s.id_sessao   = v.fk_Sessao_id_sessao
          JOIN Circuito c        ON c.id_circuito = s.fk_Circuito_id_circuito
          JOIN Piloto p          ON p.id_piloto   = v.fk_Piloto_id_piloto
          JOIN Veiculo ve        ON ve.id_veiculo = v.fk_Veiculo_id_veiculo
          LEFT JOIN Real r       ON r.fk_Veiculo_id_veiculo  = ve.id_veiculo
          LEFT JOIN Simulador si ON si.fk_Veiculo_id_veiculo = ve.id_veiculo
        {where}
         ORDER BY s.data, s.id_sessao, p.nome, v.numero_volta
         LIMIT %s OFFSET %s
    """
    return conn.execute(sql, params).fetchall()


def ranking_sessao(conn: Connection, id_sessao: int) -> list[dict]:
    """Melhor volta VÁLIDA de cada piloto na sessão, ordenada, com gaps."""
    sql = f"""
        WITH melhores AS (
            SELECT DISTINCT ON (v.fk_Piloto_id_piloto)
                   v.id_volta, v.numero_volta, v.tempo_s1_ms, v.tempo_s2_ms, v.tempo_s3_ms,
                   v.tempo_volta_ms, v.velocidade_maxima_kmh,
                   v.fk_Piloto_id_piloto AS id_piloto, v.fk_Veiculo_id_veiculo AS id_veiculo
              FROM Volta v
             WHERE v.fk_Sessao_id_sessao = %(sessao)s AND v.volta_valida
             ORDER BY v.fk_Piloto_id_piloto, v.tempo_volta_ms, v.numero_volta
        ),
        contagem AS (
            SELECT fk_Piloto_id_piloto AS id_piloto, COUNT(*) AS voltas_validas
              FROM Volta
             WHERE fk_Sessao_id_sessao = %(sessao)s AND volta_valida
             GROUP BY fk_Piloto_id_piloto
        )
        SELECT ROW_NUMBER() OVER (ORDER BY m.tempo_volta_ms, m.id_volta)::int AS posicao,
               p.id_piloto, p.nome AS piloto, p.nacionalidade,
               ve.id_veiculo, ve.modelo, ve.tipo_veiculo,
               m.id_volta, m.numero_volta, m.tempo_s1_ms, m.tempo_s2_ms, m.tempo_s3_ms,
               m.tempo_volta_ms AS melhor_volta_ms,
               {_fmt('m.tempo_volta_ms')} AS melhor_volta_formatada,
               m.tempo_volta_ms - MIN(m.tempo_volta_ms) OVER () AS gap_lider_ms,
               m.tempo_volta_ms - LAG(m.tempo_volta_ms) OVER (ORDER BY m.tempo_volta_ms, m.id_volta)
                   AS gap_anterior_ms,
               m.velocidade_maxima_kmh,
               ct.voltas_validas::int AS voltas_validas
          FROM melhores m
          JOIN Piloto p   ON p.id_piloto   = m.id_piloto
          JOIN Veiculo ve ON ve.id_veiculo = m.id_veiculo
          JOIN contagem ct ON ct.id_piloto = m.id_piloto
         ORDER BY posicao
    """
    return conn.execute(sql, {"sessao": id_sessao}).fetchall()


def melhores_setores(conn: Connection, id_sessao: int) -> list[dict]:
    """Melhores setores de cada piloto e a 'volta ideal' (soma dos melhores setores)."""
    sql = f"""
        SELECT p.id_piloto, p.nome AS piloto,
               MIN(v.tempo_s1_ms) AS melhor_s1_ms,
               MIN(v.tempo_s2_ms) AS melhor_s2_ms,
               MIN(v.tempo_s3_ms) AS melhor_s3_ms,
               (MIN(v.tempo_s1_ms) + MIN(v.tempo_s2_ms) + MIN(v.tempo_s3_ms)) AS volta_ideal_ms,
               {_fmt('MIN(v.tempo_s1_ms) + MIN(v.tempo_s2_ms) + MIN(v.tempo_s3_ms)')} AS volta_ideal_formatada,
               MIN(v.tempo_volta_ms) AS melhor_volta_real_ms,
               MIN(v.tempo_volta_ms) - (MIN(v.tempo_s1_ms) + MIN(v.tempo_s2_ms) + MIN(v.tempo_s3_ms))
                   AS potencial_ganho_ms
          FROM Volta v
          JOIN Piloto p ON p.id_piloto = v.fk_Piloto_id_piloto
         WHERE v.fk_Sessao_id_sessao = %s AND v.volta_valida
         GROUP BY p.id_piloto, p.nome
         ORDER BY volta_ideal_ms
    """
    return conn.execute(sql, (id_sessao,)).fetchall()


def estatisticas_pilotos(
    conn: Connection,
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
) -> list[dict]:
    """Agregados por piloto (LEFT JOIN quando sem filtros de volta; dinâmico com filtros)."""
    filtros, params = _build_filtros_telemetria(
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
    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""
    sql = f"""
        SELECT p.id_piloto, p.nome AS piloto,
               COUNT(v.id_volta)::int                                   AS total_voltas,
               COUNT(v.id_volta) FILTER (WHERE v.volta_valida)::int      AS voltas_validas,
               COUNT(v.id_volta) FILTER (WHERE NOT v.volta_valida)::int  AS voltas_invalidas,
               COALESCE(ROUND(100.0 * COUNT(v.id_volta) FILTER (WHERE v.volta_valida)
                              / NULLIF(COUNT(v.id_volta), 0), 2), 0)::float AS percentual_validas,
               COUNT(DISTINCT s.id_sessao)::int                         AS sessoes_disputadas,
               COUNT(DISTINCT s.fk_Circuito_id_circuito)::int           AS circuitos_distintos,
               MAX(v.velocidade_maxima_kmh)                             AS velocidade_maxima_kmh,
               COALESCE(SUM(v.tempo_volta_ms), 0)::bigint               AS tempo_total_pista_ms
          FROM Piloto p
          LEFT JOIN Volta v      ON v.fk_Piloto_id_piloto = p.id_piloto
          LEFT JOIN Sessao s     ON s.id_sessao = v.fk_Sessao_id_sessao
          LEFT JOIN Circuito c   ON c.id_circuito = s.fk_Circuito_id_circuito
          LEFT JOIN Veiculo ve   ON ve.id_veiculo = v.fk_Veiculo_id_veiculo
          LEFT JOIN Real r       ON r.fk_Veiculo_id_veiculo = ve.id_veiculo
          LEFT JOIN Simulador si ON si.fk_Veiculo_id_veiculo = ve.id_veiculo
        {where}
         GROUP BY p.id_piloto, p.nome
         ORDER BY total_voltas DESC, p.nome
    """
    return conn.execute(sql, params).fetchall()


def recordes_circuitos(
    conn: Connection,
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
) -> list[dict]:
    """Volta mais rápida (válida) registrada em cada circuito + velocidade média."""
    filtros, params = _build_filtros_telemetria(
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
        apenas_validas=True,
    )
    where = " WHERE " + " AND ".join(filtros)
    sql = f"""
        SELECT DISTINCT ON (c.id_circuito)
               c.id_circuito, c.nome AS circuito, c.pais, c.extensao_km,
               v.id_volta, v.tempo_volta_ms,
               {_fmt('v.tempo_volta_ms')} AS tempo_volta_formatado,
               ROUND((c.extensao_km / (v.tempo_volta_ms / 3600000.0))::numeric, 2)::float
                   AS velocidade_media_kmh,
               p.nome AS piloto, ve.modelo, ve.tipo_veiculo, s.tipo_sessao, s.data
          FROM Circuito c
          JOIN Sessao s          ON s.fk_Circuito_id_circuito = c.id_circuito
          JOIN Volta v           ON v.fk_Sessao_id_sessao = s.id_sessao
          JOIN Piloto p          ON p.id_piloto = v.fk_Piloto_id_piloto
          JOIN Veiculo ve        ON ve.id_veiculo = v.fk_Veiculo_id_veiculo
          LEFT JOIN Real r       ON r.fk_Veiculo_id_veiculo = ve.id_veiculo
          LEFT JOIN Simulador si ON si.fk_Veiculo_id_veiculo = ve.id_veiculo
        {where}
         ORDER BY c.id_circuito, v.tempo_volta_ms, v.id_volta
    """
    return conn.execute(sql, params).fetchall()


def veiculos_compartilhados(conn: Connection) -> list[dict]:
    """Veículos conduzidos por mais de um piloto (substituições / reservas) — N:M Conduz."""
    sql = """
        SELECT ve.id_veiculo, ve.modelo, ve.tipo_veiculo, r.codigo_chassi, si.software,
               COUNT(*)::int AS qtd_pilotos,
               ARRAY_AGG(p.nome ORDER BY p.nome) AS pilotos
          FROM Conduz cd
          JOIN Veiculo ve        ON ve.id_veiculo = cd.fk_Veiculo_id_veiculo
          JOIN Piloto p          ON p.id_piloto   = cd.fk_Piloto_id_piloto
          LEFT JOIN Real r       ON r.fk_Veiculo_id_veiculo  = ve.id_veiculo
          LEFT JOIN Simulador si ON si.fk_Veiculo_id_veiculo = ve.id_veiculo
         GROUP BY ve.id_veiculo, ve.modelo, ve.tipo_veiculo, r.codigo_chassi, si.software
        HAVING COUNT(*) > 1
         ORDER BY qtd_pilotos DESC, ve.id_veiculo
    """
    return conn.execute(sql).fetchall()


def real_vs_simulador(conn: Connection) -> list[dict]:
    """Compara, por piloto e circuito, a melhor volta no carro real e no simulador."""
    sql = """
        SELECT p.id_piloto, p.nome AS piloto, c.id_circuito, c.nome AS circuito,
               MIN(v.tempo_volta_ms) FILTER (WHERE ve.tipo_veiculo = 'REAL')      AS melhor_real_ms,
               MIN(v.tempo_volta_ms) FILTER (WHERE ve.tipo_veiculo = 'SIMULADOR') AS melhor_simulador_ms,
               MIN(v.tempo_volta_ms) FILTER (WHERE ve.tipo_veiculo = 'SIMULADOR')
             - MIN(v.tempo_volta_ms) FILTER (WHERE ve.tipo_veiculo = 'REAL')      AS diferenca_ms
          FROM Volta v
          JOIN Veiculo ve ON ve.id_veiculo = v.fk_Veiculo_id_veiculo
          JOIN Piloto p   ON p.id_piloto   = v.fk_Piloto_id_piloto
          JOIN Sessao s   ON s.id_sessao   = v.fk_Sessao_id_sessao
          JOIN Circuito c ON c.id_circuito = s.fk_Circuito_id_circuito
         WHERE v.volta_valida
         GROUP BY p.id_piloto, p.nome, c.id_circuito, c.nome
        HAVING COUNT(*) FILTER (WHERE ve.tipo_veiculo = 'SIMULADOR') > 0
         ORDER BY c.nome, p.nome
    """
    return conn.execute(sql).fetchall()
