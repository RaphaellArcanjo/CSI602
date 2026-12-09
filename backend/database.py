"""Gerenciamento de conexões com o PostgreSQL (psycopg3, SQL puro, sem ORM).

As credenciais são lidas de variáveis de ambiente. Um pool de conexões é
aberto no startup da aplicação e cada requisição recebe uma conexão própria,
com COMMIT automático ao final ou ROLLBACK em caso de exceção.
"""
import os
from collections.abc import Iterator

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def _build_conninfo() -> str:
    url = os.getenv("DATABASE_URL")
    if url:
        return url
    host = os.getenv("DB_HOST", "localhost")
    port = os.getenv("DB_PORT", "5432")
    name = os.getenv("DB_NAME", os.getenv("POSTGRES_DB", "telemetria"))
    user = os.getenv("DB_USER", os.getenv("POSTGRES_USER", "telemetria"))
    password = os.getenv("DB_PASSWORD", os.getenv("POSTGRES_PASSWORD", "telemetria"))
    return f"host={host} port={port} dbname={name} user={user} password={password}"


pool = ConnectionPool(
    conninfo=_build_conninfo(),
    min_size=int(os.getenv("DB_POOL_MIN", "1")),
    max_size=int(os.getenv("DB_POOL_MAX", "10")),
    kwargs={"row_factory": dict_row},  # linhas retornadas como dict -> JSON direto
    open=False,
)


def open_pool() -> None:
    pool.open(wait=True, timeout=float(os.getenv("DB_CONNECT_TIMEOUT", "30")))


def close_pool() -> None:
    pool.close()


def get_conn() -> Iterator[Connection]:
    """Dependência FastAPI: fornece uma conexão transacional do pool."""
    with pool.connection() as conn:
        yield conn
