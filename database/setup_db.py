"""Automated MySQL database initializer for CraveSphere Food Delivery System."""

import argparse
import os
from pathlib import Path
from dotenv import load_dotenv
import mysql.connector
from werkzeug.security import generate_password_hash

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATABASE_DIR = PROJECT_ROOT / "database"
load_dotenv(PROJECT_ROOT / ".env")


def run_sql_statements(cursor, sql_text: str):
    """Execute semicolon-separated SQL statements safely."""
    statements = [s.strip() for s in sql_text.split(";") if s.strip()]
    for stmt in statements:
        cursor.execute(stmt)


def main():
    parser = argparse.ArgumentParser(description="Initialize MySQL database for CraveSphere.")
    parser.add_argument("--host", default=os.getenv("MYSQL_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.getenv("MYSQL_PORT", "3306")))
    parser.add_argument("--user", default=os.getenv("MYSQL_USER", "root"))
    parser.add_argument("--password", default=os.getenv("MYSQL_PASSWORD", ""))
    args = parser.parse_args()

    print(f"Connecting to MySQL at {args.host}:{args.port} as '{args.user}'...")
    conn = mysql.connector.connect(
        host=args.host,
        port=args.port,
        user=args.user,
        password=args.password,
        charset="utf8mb4",
    )
    cursor = conn.cursor()

    print("1. Creating database and tables from schema.sql...")
    schema_sql = (DATABASE_DIR / "schema.sql").read_text(encoding="utf-8")
    run_sql_statements(cursor, schema_sql)
    conn.commit()

    cursor.execute("USE food_delivery_db")
    cursor.execute("SELECT COUNT(*) FROM menu_items")
    existing_menu = cursor.fetchone()[0]

    if existing_menu == 0:
        print("2. Seeding 12 signature menu items from seed.sql...")
        seed_sql = (DATABASE_DIR / "seed.sql").read_text(encoding="utf-8")
        run_sql_statements(cursor, seed_sql)
        conn.commit()
    else:
        print(f"2. Menu already has {existing_menu} items; skipping duplicate seed.")

    cursor.execute("SELECT COUNT(*) FROM customers WHERE email = %s", ("demo@cravesphere.com",))
    if cursor.fetchone()[0] == 0:
        print("3. Creating demo customer account (demo@cravesphere.com / Demo@123)...")
        cursor.execute(
            """
            INSERT INTO customers (full_name, email, phone, password_hash, address, city, pincode)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                "Aniket Kumar",
                "demo@cravesphere.com",
                "9876543210",
                generate_password_hash("Demo@123"),
                "42, 12th Main Road, Indiranagar",
                "Bengaluru",
                "560038",
            ),
        )
        conn.commit()
    else:
        print("3. Demo customer account already exists.")

    cursor.close()
    conn.close()
    print("Done! MySQL database 'food_delivery_db' is configured and ready.")


if __name__ == "__main__":
    main()
