import json
import math
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy import JSON, Column, Integer, MetaData, String, Table, inspect, text

from app.core.database import Base

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATASET_DIR = BACKEND_DIR / "Dataset"
SQLITE_SOURCES = {
    "shipping": BACKEND_DIR / "shipping.db",
    "app": BACKEND_DIR / "gubernator_app.db",
    "aisdb": BACKEND_DIR / "aisdb_data.db",
}

bootstrap_metadata = MetaData()
ais_coarse_types_table = Table(
    "ais_coarse_types",
    bootstrap_metadata,
    Column("coarse_type", Integer, primary_key=True),
    Column("coarse_type_txt", String(200), nullable=False),
)
shipping_lanes_geojson_table = Table(
    "shipping_lanes_geojson",
    bootstrap_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("properties", JSON, nullable=False),
    Column("geometry", JSON, nullable=False),
)

DATASET_TABLES = {
    "AIS Data.csv": "ais_data",
    "Updated Pub 150.csv": "ports",
    "Ship Fuel Efficiency.csv": "ship_fuel_efficiency",
    "Maritime Port Performance.csv": "maritime_port_performance",
    "Canal & Chokepoint Constraint.csv": "canal_constraints",
    "Country Codes.csv": "country_codes",
    "Subdivision Code.csv": "subdivision_codes",
}
EXCEL_DATASET_TABLES = {
    "IMO Data.xlsx": "imo_data",
    "Fuel Conversion.xlsx": "fuel_conversion",
    "EFDB_output.xlsx": "efdb_emissions",
}


def bootstrap_postgres_store(engine) -> dict[str, int]:
    Base.metadata.create_all(bind=engine)
    bootstrap_metadata.create_all(bind=engine)

    imported: dict[str, int] = {}
    imported.update(_import_core_sqlite(engine))
    imported.update(_import_dataset_files(engine))
    return imported


def _import_core_sqlite(engine) -> dict[str, int]:
    imported: dict[str, int] = {}
    imported["users"] = _copy_sqlite_table(
        engine,
        SQLITE_SOURCES["shipping"],
        "users",
        Base.metadata.tables["users"],
    )
    imported["vessels"] = _copy_sqlite_table(
        engine,
        SQLITE_SOURCES["shipping"],
        "vessels",
        Base.metadata.tables["vessels"],
        transform=_normalize_vessel_row,
    )
    imported["routes"] = _copy_sqlite_table(
        engine,
        SQLITE_SOURCES["shipping"],
        "routes",
        Base.metadata.tables["routes"],
        transform=_normalize_route_row,
    )
    imported["live_vessel_snapshots"] = _copy_sqlite_table(
        engine,
        SQLITE_SOURCES["app"],
        "live_vessel_snapshots",
        Base.metadata.tables["live_vessel_snapshots"],
    )
    imported["ais_coarse_types"] = _copy_sqlite_table(
        engine,
        SQLITE_SOURCES["aisdb"],
        "coarsetype_ref",
        ais_coarse_types_table,
        transform=lambda row: {
            "coarse_type": row.get("coarse_type"),
            "coarse_type_txt": row.get("coarse_type_txt"),
        },
    )
    return imported


def _import_dataset_files(engine) -> dict[str, int]:
    imported: dict[str, int] = {}
    if not DATASET_DIR.exists():
        return imported

    for filename, table_name in DATASET_TABLES.items():
        path = DATASET_DIR / filename
        if not path.exists() or _table_has_rows(engine, table_name):
            continue
        df = pd.read_csv(path, encoding="utf-8", on_bad_lines="skip", low_memory=False)
        imported[table_name] = _upload_dataframe(engine, df, table_name)

    for filename, table_name in EXCEL_DATASET_TABLES.items():
        path = DATASET_DIR / filename
        if not path.exists() or _table_has_rows(engine, table_name):
            continue
        imported[table_name] = _upload_excel(engine, path, table_name)

    geojson_path = DATASET_DIR / "Shipping_Lanes_v1.geojson"
    if geojson_path.exists() and not _table_has_rows(engine, "shipping_lanes_geojson"):
        imported["shipping_lanes_geojson"] = _upload_shipping_geojson(engine, geojson_path)

    return imported


def _copy_sqlite_table(engine, sqlite_path: Path, sqlite_table: str, target_table, transform=None) -> int:
    if not sqlite_path.exists() or _table_has_rows(engine, target_table.name):
        return 0

    conn = sqlite3.connect(str(sqlite_path))
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(f"SELECT * FROM [{sqlite_table}]").fetchall()
    except sqlite3.Error:
        conn.close()
        return 0

    records = []
    for row in rows:
        payload = {key: _clean_value(row[key]) for key in row.keys()}
        if transform:
            payload = transform(payload)
        _fill_required_timestamp_defaults(payload, target_table)
        records.append(payload)
    conn.close()

    if not records:
        return 0

    with engine.begin() as db:
        db.execute(target_table.insert(), records)
    return len(records)


def _upload_dataframe(engine, df: pd.DataFrame, table_name: str) -> int:
    df = df.copy()
    df.columns = [_sanitize_column_name(column) for column in df.columns]
    df = df.loc[:, ~df.columns.duplicated()]
    df = df.where(pd.notnull(df), None)
    df.to_sql(table_name, engine, if_exists="replace", index=False, method="multi", chunksize=500)
    return len(df.index)


def _upload_excel(engine, path: Path, table_name: str) -> int:
    excel_file = pd.ExcelFile(path)
    frames = []
    for sheet_name in excel_file.sheet_names:
        sheet_df = excel_file.parse(sheet_name)
        if sheet_df.empty:
            continue
        sheet_df["_sheet"] = sheet_name
        frames.append(sheet_df)
    if not frames:
        return 0
    combined = pd.concat(frames, ignore_index=True)
    return _upload_dataframe(engine, combined, table_name)


def _upload_shipping_geojson(engine, path: Path) -> int:
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    features = data.get("features", [])
    rows = [
        {
            "properties": feature.get("properties") or {},
            "geometry": feature.get("geometry") or {},
        }
        for feature in features
    ]
    if not rows:
        return 0
    with engine.begin() as db:
        db.execute(text("TRUNCATE TABLE shipping_lanes_geojson RESTART IDENTITY"))
        db.execute(shipping_lanes_geojson_table.insert(), rows)
    return len(rows)


def _normalize_route_row(row: dict[str, Any]) -> dict[str, Any]:
    waypoints = row.get("waypoints_json")
    if isinstance(waypoints, str) and waypoints:
        try:
            row["waypoints_json"] = json.loads(waypoints)
        except json.JSONDecodeError:
            row["waypoints_json"] = []
    elif waypoints is None:
        row["waypoints_json"] = []
    row["created_at"] = row.get("created_at") or datetime.utcnow()
    return row


def _normalize_vessel_row(row: dict[str, Any]) -> dict[str, Any]:
    row["created_at"] = row.get("created_at") or datetime.utcnow()
    row["updated_at"] = row.get("updated_at") or row["created_at"]
    return row


def _fill_required_timestamp_defaults(payload: dict[str, Any], target_table) -> None:
    now = datetime.utcnow()
    for column in target_table.columns:
        if column.name not in payload:
            continue
        if payload[column.name] is not None:
            continue
        if column.nullable:
            continue
        if column.name not in {"created_at", "updated_at", "last_received_at"}:
            continue
        payload[column.name] = now


def _table_has_rows(engine, table_name: str) -> bool:
    inspector = inspect(engine)
    if not inspector.has_table(table_name):
        return False
    with engine.connect() as db:
        count = db.execute(text(f'SELECT COUNT(*) FROM "{table_name}"')).scalar()
    return bool(count)


def _sanitize_column_name(name: Any) -> str:
    cleaned = "".join(ch.lower() if ch.isalnum() else "_" for ch in str(name).strip())
    cleaned = "_".join(part for part in cleaned.split("_") if part)
    if not cleaned:
        return "column"
    if cleaned[0].isdigit():
        cleaned = f"col_{cleaned}"
    return cleaned


def _clean_value(value: Any) -> Any:
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    return value
