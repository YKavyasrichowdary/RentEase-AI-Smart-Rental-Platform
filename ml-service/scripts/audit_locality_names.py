
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(FILE)

df["Primary_Locality"] = (
    df["Area Locality"]
    .fillna("Unknown")
    .astype(str)
    .str.split(",")
    .str[0]
    .str.strip()
    .str.title()
)

print("\n========== RAW LOCALITY COUNT ==========")
print("Unique locality names:", df["Area Locality"].nunique())

print("\n========== PRIMARY LOCALITY COUNT ==========")
print("Unique primary localities:", df["Primary_Locality"].nunique())

print("\n========== MOST COMMON PRIMARY LOCALITIES ==========")

print(
    df["Primary_Locality"]
    .value_counts()
    .head(30)
    .to_string()
)

print("\n========== 3 BHK PRIMARY LOCALITY ANALYSIS ==========")

three_bhk = df[df["BHK"] == 3].copy()

summary = (
    three_bhk.groupby("Primary_Locality")["Rent"]
    .agg(["count", "median", "min", "max"])
    .sort_values("count", ascending=False)
)

print(summary.head(30).round(2).to_string())

print("\n========== SUMMARY ==========")
print("Total records:", len(df))
print("3 BHK records:", len(three_bhk))
print("Raw locality categories:", df["Area Locality"].nunique())
print("Primary locality categories:", df["Primary_Locality"].nunique())

print("\nAudit completed. Original dataset unchanged.")
