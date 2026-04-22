import sqlite3
import os

dbs = [
    "gubernator.db",
    "gubernator_app.db",
    "shipping.db",
    "aisdb_data.db",
]

for db_name in dbs:
    if not os.path.exists(db_name):
        print(f"\n[SKIP] {db_name} - not found")
        continue
    print(f"\n{'='*50}")
    print(f"Database: {db_name} ({os.path.getsize(db_name)} bytes)")
    try:
        conn = sqlite3.connect(db_name)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = cursor.fetchall()
        print(f"Tables: {[t[0] for t in tables]}")
        for (table,) in tables:
            cursor.execute(f"SELECT COUNT(*) FROM [{table}]")
            count = cursor.fetchone()[0]
            cursor.execute(f"PRAGMA table_info([{table}])")
            cols = cursor.fetchall()
            col_names = [c[1] for c in cols]
            print(f"  {table}: {count} rows, columns: {col_names}")
        conn.close()
    except Exception as e:
        print(f"  Error: {e}")
