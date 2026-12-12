"""MySQL database connection pool and helpers for CraveSphere."""

import os
from pathlib import Path
from dotenv import load_dotenv
import mysql.connector
from mysql.connector import pooling, Error

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

_pool = None


def _get_db_config():
    return {
        "host": os.getenv("MYSQL_HOST", "127.0.0.1"),
        "port": int(os.getenv("MYSQL_PORT", "3306")),
        "user": os.getenv("MYSQL_USER", "root"),
        "password": os.getenv("MYSQL_PASSWORD", ""),
        "database": os.getenv("MYSQL_DATABASE", "food_delivery_db"),
        "charset": "utf8mb4",
        "collation": "utf8mb4_unicode_ci",
        "autocommit": False,
    }


def get_pool():
    """Lazily initialize and return the MySQL connection pool."""
    global _pool
    if _pool is None:
        config = _get_db_config()
        _pool = pooling.MySQLConnectionPool(
            pool_name="cravesphere_pool",
            pool_size=8,
            pool_reset_session=True,
            **config,
        )
    return _pool


def get_connection():
    """Acquire a connection from the MySQL pool."""
    return get_pool().get_connection()


def test_db_connection():
    """Verify MySQL connectivity and return diagnostic status."""
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT DATABASE() AS db_name, VERSION() AS version")
        info = cursor.fetchone()
        cursor.execute("SELECT COUNT(*) AS count FROM menu_items")
        menu_count = cursor.fetchone()["count"]
        cursor.close()
        conn.close()
        return {
            "connected": True,
            "database": info["db_name"],
            "mysql_version": info["version"],
            "menu_items_count": menu_count,
        }
    except Error as exc:
        return {
            "connected": False,
            "error": str(exc),
        }
