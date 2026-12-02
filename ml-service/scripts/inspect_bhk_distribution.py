
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(FILE)

print("\n========== RECORD COUNT BY BHK ==========")

print(
    df.groupby("BHK")["Rent"]
    .agg(["count", "mean", "median", "min", "max"])
    .round(2)
)

print("\n========== 3 BHK RENT BY LOCALITY ==========")

three_bhk = df[df["BHK"] == 3].copy()

locality_summary = (
    three_bhk.groupby("Area Locality")["Rent"]
    .agg(["count", "mean", "median"])
    .sort_values("count", ascending=False)
)

print(locality_summary.head(25).round(2).to_string())

print("\n========== 3 BHK RENT DISTRIBUTION ==========")

print(
    three_bhk["Rent"]
    .describe(percentiles=[0.25, 0.50, 0.75, 0.90, 0.95])
    .round(2)
)

print("\nTotal 3 BHK records:", len(three_bhk))
