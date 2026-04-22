"""
migrate_to_supabase.py
======================
Complete one-shot migration of Gubernator data to Supabase PostgreSQL.

What it does:
  1. Creates all SQLAlchemy tables in Supabase (idempotent).
  2. Migrates data from shipping.db → Supabase (users, vessels, routes).
  3. Migrates aisdb_data.db → Supabase (coarsetype_ref AIS lookup table).
  4. Uploads Dataset CSV/Excel files to Supabase tables:
       - ais_data          ← AIS Data.csv
       - ports             ← Updated Pub 150.csv
       - ship_fuel_efficiency ← Ship Fuel Efficiency.csv
       - maritime_port_performance ← Maritime Port Performance.csv
       - canal_constraints ← Canal & Chokepoint Constraint.csv
       - country_codes     ← Country Codes.csv
       - subdivision_codes ← Subdivision Code.csv
       - global_cargo_ships ← Global Cargo Ships Dataset*.csv
       - imo_data          ← IMO Data.xlsx
       - fuel_conversion   ← Fuel Conversion.xlsx
       - efdb_output       ← EFDB_output.xlsx
       - shipping_lanes_geojson ← Shipping_Lanes_v1.geojson (as JSONB features)

Usage:
  cd Backend
  python migrate_to_supabase.py

Requirements: pip install psycopg2-binary sqlalchemy pandas openpyxl
"""

import sqlite3
import json
import os
import sys
import math
from pathlib import Path
from datetime import datetime

import pandas as pd
import sqlalchemy as sa
from sqlalchemy import (
    create_engine, text, MetaData, Table, Column,
    Integer, BigInteger, String, Float, Boolean, DateTime, Text
)
from sqlalchemy.dialects.postgresql import JSONB

# ─── Config ────────────────────────────────────────────────────────────────────

SUPABASE_URI = (
    "postgresql://postgres.pvlybsegrsxzggzsxghr:giriraju%401234"
    "@aws-1-ap-southeast-2.pooler.supabase.com:5432/postgres"
)

BACKEND_DIR = Path(__file__).parent
DATASET_DIR = BACKEND_DIR / "Dataset"

SQLITE_DBS = {
    "shipping":  BACKEND_DIR / "shipping.db",
    "aisdb":     BACKEND_DIR / "aisdb_data.db",
    "app":       BACKEND_DIR / "gubernator_app.db",
}

CHUNK_SIZE = 500   # rows per INSERT batch

# ─── Helpers ──────────────────────────────────────────────────────────────────

def banner(msg: str):
    print(f"\n{'='*60}")
    print(f"  {msg}")
    print(f"{'='*60}")


def ok(msg: str):
    print(f"  ✅ {msg}")


def warn(msg: str):
    print(f"  ⚠️  {msg}")


def info(msg: str):
    print(f"  ℹ️  {msg}")


def safe_dict(row_dict: dict) -> dict:
    """Convert NaN/Inf to None for PostgreSQL compatibility."""
    cleaned = {}
    for k, v in row_dict.items():
        if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
            cleaned[k] = None
        elif pd.isna(v) if not isinstance(v, (list, dict)) else False:
            cleaned[k] = None
        else:
            cleaned[k] = v
    return cleaned


def sanitize_col(name: str) -> str:
    """Make column name PostgreSQL-safe."""
    import re
    s = str(name).strip().lower()
    s = re.sub(r"[^a-z0-9_]", "_", s)
    s = re.sub(r"_+", "_", s).strip("_")
    if s and s[0].isdigit():
        s = "col_" + s
    return s or "col"


def df_to_pg(engine, df: pd.DataFrame, table_name: str,
             extra_cols: list = None, if_exists: str = "replace"):
    """
    Upload a DataFrame to PostgreSQL with sanitised column names.
    Drops the table first (if_exists='replace') or appends.
    """
    df = df.copy()

    # Sanitise column names
    df.columns = [sanitize_col(c) for c in df.columns]

    # Remove duplicate columns (keep first)
    df = df.loc[:, ~df.columns.duplicated()]

    # Replace NaN with None
    df = df.where(pd.notnull(df), None)

    # Add metadata columns if requested
    if extra_cols:
        for col, val in extra_cols:
            df[col] = val

    # Add a serial id if not present
    if "id" not in df.columns:
        df.insert(0, "id", range(1, len(df) + 1))

    row_count = len(df)

    # Write using pandas to_sql (handles DDL automatically)
    df.to_sql(
        table_name,
        engine,
        if_exists=if_exists,
        index=False,
        method="multi",
        chunksize=CHUNK_SIZE,
    )

    ok(f"Uploaded {row_count:,} rows → {table_name}")
    return row_count


# ─── Step 1: Create SQLAlchemy app tables ─────────────────────────────────────

def create_app_tables(engine):
    banner("Step 1: Creating app tables in Supabase")

    # Import models so metadata is populated
    sys.path.insert(0, str(BACKEND_DIR))
    os.environ.setdefault("SQLALCHEMY_DATABASE_URI", SUPABASE_URI)

    try:
        from app.core.database import Base
        import app.models.user   # noqa
        import app.models.vessel # noqa

        Base.metadata.create_all(bind=engine)
        ok("Created tables: users, vessels, routes, live_vessel_snapshots")
    except Exception as e:
        warn(f"Could not auto-create via SQLAlchemy models: {e}")
        info("Creating tables manually with raw SQL...")
        _create_tables_raw(engine)


def _create_tables_raw(engine):
    """Fallback: create tables with raw SQL if model import fails."""
    with engine.begin() as conn:
        conn.execute(text("""
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            email VARCHAR UNIQUE NOT NULL,
            hashed_password VARCHAR,
            full_name VARCHAR,
            is_active BOOLEAN DEFAULT TRUE,
            role VARCHAR DEFAULT 'planner'
        );
        """))
        conn.execute(text("""
        CREATE TABLE IF NOT EXISTS vessels (
            id SERIAL PRIMARY KEY,
            name VARCHAR,
            imo_number VARCHAR UNIQUE,
            type VARCHAR,
            length_overall_m FLOAT,
            beam_m FLOAT,
            draft_design_m FLOAT,
            gross_tonnage INTEGER,
            deadweight_tonnage INTEGER,
            year_built INTEGER,
            max_speed_knots FLOAT,
            fuel_consumption_rate_mt_per_day FLOAT,
            engine_power_kw FLOAT,
            fuel_type VARCHAR,
            created_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
        );
        """))
        conn.execute(text("""
        CREATE TABLE IF NOT EXISTS routes (
            id SERIAL PRIMARY KEY,
            vessel_id INTEGER REFERENCES vessels(id),
            origin_port VARCHAR,
            destination_port VARCHAR,
            waypoints_json JSONB,
            total_distance_nm FLOAT,
            estimated_fuel_consumption_mt FLOAT,
            estimated_co2_emissions_mt FLOAT,
            estimated_duration_hours FLOAT,
            created_at TIMESTAMP DEFAULT NOW()
        );
        """))
        conn.execute(text("""
        CREATE TABLE IF NOT EXISTS live_vessel_snapshots (
            id SERIAL PRIMARY KEY,
            mmsi VARCHAR UNIQUE NOT NULL,
            ship_name VARCHAR,
            imo_number VARCHAR,
            vessel_type VARCHAR,
            latitude FLOAT,
            longitude FLOAT,
            speed_knots FLOAT,
            course_over_ground FLOAT,
            heading FLOAT,
            navigation_status VARCHAR,
            destination VARCHAR,
            last_received_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
        );
        """))
        ok("Tables created via raw SQL")


# ─── Step 2: Migrate shipping.db data ─────────────────────────────────────────

def migrate_sqlite_data(pg_engine):
    banner("Step 2: Migrating SQLite data → Supabase")

    # Pick shipping.db (has real data) over the empty app db
    db_path = SQLITE_DBS["shipping"]
    if not db_path.exists():
        db_path = SQLITE_DBS["app"]
    if not db_path.exists():
        warn("No SQLite source database found — skipping")
        return

    info(f"Source: {db_path}")
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row

    # Users
    _migrate_table(conn, pg_engine, "users",
                   pk_col="id",
                   transform=None)

    # Vessels
    _migrate_table(conn, pg_engine, "vessels",
                   pk_col="id",
                   transform=_vessel_transform)

    # Routes
    _migrate_table(conn, pg_engine, "routes",
                   pk_col="id",
                   transform=_route_transform)

    conn.close()

    # Migrate aisdb coarse type reference
    aisdb_path = SQLITE_DBS["aisdb"]
    if aisdb_path.exists():
        _migrate_aisdb(aisdb_path, pg_engine)


def _vessel_transform(row: dict) -> dict:
    """Ensure vessels have created_at/updated_at."""
    now = datetime.utcnow().isoformat()
    row.setdefault("created_at", now)
    row.setdefault("updated_at", now)
    return row


def _route_transform(row: dict) -> dict:
    """Parse waypoints_json if it's a string."""
    row.setdefault("created_at", datetime.utcnow().isoformat())
    wj = row.get("waypoints_json")
    if isinstance(wj, str):
        try:
            row["waypoints_json"] = json.loads(wj)
        except Exception:
            pass
    return row


def _migrate_table(sqlite_conn, pg_engine, table: str,
                   pk_col: str = "id", transform=None):
    try:
        rows = sqlite_conn.execute(f"SELECT * FROM [{table}]").fetchall()
    except Exception as e:
        warn(f"{table}: not found in source — {e}")
        return

    if not rows:
        info(f"{table}: 0 rows — skipping")
        return

    info(f"{table}: {len(rows)} rows found")
    col_names = [d[0] for d in sqlite_conn.execute(f"PRAGMA table_info([{table}])")]

    records = []
    for row in rows:
        d = dict(zip(col_names, list(row)))
        d = safe_dict(d)
        if transform:
            d = transform(d)
        records.append(d)

    with pg_engine.begin() as conn:
        # Truncate first to avoid duplicate key errors
        conn.execute(text(f"TRUNCATE TABLE {table} RESTART IDENTITY CASCADE"))

        for i in range(0, len(records), CHUNK_SIZE):
            chunk = records[i:i + CHUNK_SIZE]
            conn.execute(
                text(f"INSERT INTO {table} ({','.join(chunk[0].keys())}) "
                     f"VALUES ({','.join(':' + k for k in chunk[0].keys())})"),
                chunk,
            )

    ok(f"Migrated {len(records)} rows → {table}")


def _migrate_aisdb(db_path: Path, pg_engine):
    """Migrate AIS coarse type reference from aisdb_data.db."""
    try:
        conn = sqlite3.connect(str(db_path))
        rows = conn.execute("SELECT * FROM coarsetype_ref").fetchall()
        conn.close()
        if not rows:
            return

        with pg_engine.begin() as conn:
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS ais_coarse_types (
                    coarse_type INTEGER PRIMARY KEY,
                    coarse_type_txt VARCHAR(200)
                )
            """))
            conn.execute(text("TRUNCATE TABLE ais_coarse_types"))
            conn.execute(
                text("INSERT INTO ais_coarse_types (coarse_type, coarse_type_txt) "
                     "VALUES (:ct, :txt)"),
                [{"ct": r[0], "txt": r[1]} for r in rows],
            )
        ok(f"Migrated {len(rows)} AIS coarse type codes → ais_coarse_types")
    except Exception as e:
        warn(f"aisdb migration failed: {e}")


# ─── Step 3: Upload Dataset files ─────────────────────────────────────────────

def upload_datasets(pg_engine):
    banner("Step 3: Uploading Dataset files → Supabase")

    if not DATASET_DIR.exists():
        warn(f"Dataset directory not found at {DATASET_DIR}")
        return

    _upload_csv(pg_engine, DATASET_DIR / "AIS Data.csv",
                "ais_data", low_memory=False, chunk=5000)

    _upload_csv(pg_engine, DATASET_DIR / "Updated Pub 150.csv",
                "ports", encoding="utf-8", on_bad_lines="skip")

    _upload_csv(pg_engine, DATASET_DIR / "Ship Fuel Efficiency.csv",
                "ship_fuel_efficiency")

    _upload_csv(pg_engine, DATASET_DIR / "Maritime Port Performance.csv",
                "maritime_port_performance")

    _upload_csv(pg_engine, DATASET_DIR / "Canal & Chokepoint Constraint.csv",
                "canal_constraints")

    _upload_csv(pg_engine, DATASET_DIR / "Country Codes.csv",
                "country_codes")

    _upload_csv(pg_engine, DATASET_DIR / "Subdivision Code.csv",
                "subdivision_codes")

    # Global Cargo Ships (search by prefix)
    for f in DATASET_DIR.glob("Global Cargo Ships*.csv"):
        _upload_csv(pg_engine, f, "global_cargo_ships")
        break  # only first match

    _upload_excel(pg_engine, DATASET_DIR / "IMO Data.xlsx",
                  "imo_data")

    _upload_excel(pg_engine, DATASET_DIR / "Fuel Conversion.xlsx",
                  "fuel_conversion")

    _upload_excel(pg_engine, DATASET_DIR / "EFDB_output.xlsx",
                  "efdb_emissions")

    _upload_geojson(pg_engine, DATASET_DIR / "Shipping_Lanes_v1.geojson",
                    "shipping_lanes_geojson")


def _upload_csv(pg_engine, path: Path, table: str,
                encoding: str = "utf-8",
                on_bad_lines: str = "skip",
                low_memory: bool = True,
                chunk: int = None):
    if not path.exists():
        warn(f"File not found: {path.name} — skipping {table}")
        return

    info(f"Loading {path.name} ({path.stat().st_size // 1024:,} KB)...")
    try:
        if chunk and path.stat().st_size > 5_000_000:
            # Stream large files in chunks
            _stream_csv(pg_engine, path, table, encoding, on_bad_lines, chunk)
        else:
            df = pd.read_csv(path, encoding=encoding,
                             on_bad_lines=on_bad_lines,
                             low_memory=low_memory)
            df_to_pg(pg_engine, df, table, if_exists="replace")
    except Exception as e:
        warn(f"Failed to upload {table}: {e}")


def _stream_csv(pg_engine, path: Path, table: str,
                encoding: str, on_bad_lines: str, chunk: int):
    """Upload large CSV files in streaming chunks."""
    first = True
    total = 0
    for df_chunk in pd.read_csv(path, encoding=encoding,
                                 on_bad_lines=on_bad_lines,
                                 low_memory=False,
                                 chunksize=chunk):
        mode = "replace" if first else "append"
        total += df_to_pg(pg_engine, df_chunk, table, if_exists=mode)
        first = False
    ok(f"  → {total:,} total rows uploaded to {table}")


def _upload_excel(pg_engine, path: Path, table: str):
    if not path.exists():
        warn(f"File not found: {path.name} — skipping {table}")
        return

    info(f"Loading {path.name} ({path.stat().st_size // 1024:,} KB)...")
    try:
        # Read all sheets; if multiple, stack them
        xl = pd.ExcelFile(path)
        sheet_dfs = []
        for sheet in xl.sheet_names:
            df = xl.parse(sheet)
            if not df.empty:
                df["_sheet"] = sheet
                sheet_dfs.append(df)

        if not sheet_dfs:
            warn(f"{path.name}: no data found")
            return

        combined = pd.concat(sheet_dfs, ignore_index=True)
        df_to_pg(pg_engine, combined, table, if_exists="replace")
    except Exception as e:
        warn(f"Failed to upload {table}: {e}")


def _upload_geojson(pg_engine, path: Path, table: str):
    if not path.exists():
        warn(f"File not found: {path.name} — skipping {table}")
        return

    info(f"Loading {path.name} ({path.stat().st_size // 1024:,} KB)...")
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)

        features = data.get("features", [])
        info(f"  {len(features):,} GeoJSON features found")

        # Create table with JSONB column
        with pg_engine.begin() as conn:
            conn.execute(text(f"DROP TABLE IF EXISTS {table}"))
            conn.execute(text(f"""
                CREATE TABLE {table} (
                    id SERIAL PRIMARY KEY,
                    feature_type VARCHAR(50),
                    properties JSONB,
                    geometry JSONB,
                    bbox FLOAT[]
                )
            """))

        records = []
        for feat in features:
            records.append({
                "feature_type": feat.get("type", "Feature"),
                "properties":   json.dumps(feat.get("properties") or {}),
                "geometry":     json.dumps(feat.get("geometry") or {}),
                "bbox":         feat.get("bbox"),
            })

        with pg_engine.begin() as conn:
            for i in range(0, len(records), CHUNK_SIZE):
                chunk = records[i:i + CHUNK_SIZE]
                conn.execute(
                    text(f"""
                        INSERT INTO {table}
                            (feature_type, properties, geometry, bbox)
                        VALUES
                            (:feature_type, :properties::jsonb,
                             :geometry::jsonb, :bbox)
                    """),
                    chunk,
                )

        ok(f"Uploaded {len(features):,} GeoJSON features → {table}")
    except Exception as e:
        warn(f"Failed to upload {table}: {e}")


# ─── Step 4: Verify ────────────────────────────────────────────────────────────

def verify(pg_engine):
    banner("Step 4: Verification — Row counts in Supabase")

    tables = [
        "users", "vessels", "routes", "live_vessel_snapshots",
        "ais_coarse_types",
        "ais_data", "ports", "ship_fuel_efficiency",
        "maritime_port_performance", "canal_constraints",
        "country_codes", "subdivision_codes", "global_cargo_ships",
        "imo_data", "fuel_conversion", "efdb_emissions",
        "shipping_lanes_geojson",
    ]

    with pg_engine.connect() as conn:
        for t in tables:
            try:
                count = conn.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar()
                ok(f"{t:<35} {count:>8,} rows")
            except Exception:
                warn(f"{t:<35} (table not found)")


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    print("\n🚢 Gubernator → Supabase Migration Tool")
    print(f"   Target: {SUPABASE_URI[:60]}...")

    try:
        pg_engine = create_engine(
            SUPABASE_URI,
            pool_pre_ping=True,
            connect_args={"connect_timeout": 30},
        )
        # Test connection
        with pg_engine.connect() as conn:
            ver = conn.execute(text("SELECT version()")).scalar()
            ok(f"Connected to Supabase: {ver[:60]}...")
    except Exception as e:
        print(f"\n❌ Failed to connect to Supabase: {e}")
        sys.exit(1)

    create_app_tables(pg_engine)
    migrate_sqlite_data(pg_engine)
    upload_datasets(pg_engine)
    verify(pg_engine)

    print("\n✅ Migration complete! Your Supabase database is ready.")
    print("\n   Update Backend/.env → SQLALCHEMY_DATABASE_URI is already set.")
    print("   Run: uvicorn app.main:app --reload\n")


if __name__ == "__main__":
    main()
