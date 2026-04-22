
import pandas as pd
from sqlalchemy.orm import Session
from app.core.database import SessionLocal, engine, Base
from app.models.vessel import Vessel
import os

def seed_real_vessels():
    # Create tables
    Base.metadata.create_all(bind=engine)
    
    csv_path = os.path.join(os.path.dirname(__file__), "Dataset", "Ship Fuel Efficiency.csv")
    if not os.path.exists(csv_path):
        print("Dataset not found.")
        return

    df = pd.read_csv(csv_path)
    # Get unique ship_id and ship_type
    unique_vessels = df[['ship_id', 'ship_type']].drop_duplicates()

    db = SessionLocal()
    try:
        # Check if already seeded
        if db.query(Vessel).count() > 0:
            print("Database already contains vessels. Skipping seed.")
            return

        print(f"Seeding {len(unique_vessels)} vessels from historical data...")
        for _, row in unique_vessels.iterrows():
            v = Vessel(
                name=f"Ship {row['ship_id']}",
                imo_number=f"IMO_{row['ship_id']}", # Simplified IMO since CSV only has ship_id
                type=row['ship_type'],
                max_speed_knots=15.0, # Default for these types
                fuel_consumption_rate_mt_per_day=50.0, # Default
                fuel_type="HFO",
                draft_design_m=10.0 # Default
            )
            db.add(v)
        db.commit()
        print("Seeding complete.")
    except Exception as e:
        print(f"Error seeding: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    seed_real_vessels()
