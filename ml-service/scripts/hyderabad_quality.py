
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / "ml-service" / "data" / "raw" / "indian_house_rent.csv"

df = pd.read_csv(FILE)

# Normalize city names
cities = "Bangalore|Hyderabad|Chennai|Mumbai|Delhi|Kolkata"

df["Normalized_City"] = (
    df["City"]
    .astype("string")
    .str.extract(f"(?i)({cities})", expand=False)
    .str.title()
)

# Select Hyderabad only
hyd = df[df["Normalized_City"] == "Hyderabad"].copy()

# Parse numeric columns without changing original values
for col in ["BHK", "Size", "Bathroom"]:
    hyd[col + "_num"] = pd.to_numeric(
        hyd[col].astype("string").str.extract(
            r"(\d+(?:\.\d+)?)", expand=False
        ),
        errors="coerce"
    )

print("\n========== HYDERABAD DATASET ==========")
print("Total records:", len(hyd))

print("\n========== MISSING VALUES ==========")
print(hyd.isnull().sum())

print("\n========== COMPLETE RECORD COUNTS ==========")
for fields in [
    ["Rent", "BHK_num"],
    ["Rent", "Size_num"],
    ["Rent", "BHK_num", "Size_num"],
    ["Rent", "BHK_num", "Size_num", "Bathroom_num"]
]:
    print(fields, ":", hyd.dropna(subset=fields).shape[0])

print("\n========== RENT DISTRIBUTION ==========")
print(hyd["Rent"].describe(
    percentiles=[0.10, 0.25, 0.50, 0.75, 0.90, 0.95, 0.99]
))

print("\n========== RENT BY BHK ==========")
print(
    hyd.groupby("BHK_num", dropna=False)["Rent"]
    .agg(["count", "median", "mean", "min", "max"])
)

print("\n========== TOP 15 HIGHEST HYDERABAD RENTS ==========")
print(
    hyd.nlargest(15, "Rent")[
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== TOP 20 LOCALITIES ==========")
print(hyd["Area Locality"].value_counts().head(20))

print("\n========== SIZE DISTRIBUTION ==========")
print(hyd["Size_num"].describe())

print("\n========== RAW BHK VALUES ==========")
print(hyd["BHK"].value_counts(dropna=False).head(20))

print("\n========== RAW SIZE VALUES ==========")
print(hyd["Size"].value_counts(dropna=False).head(20))

print("\nHyderabad quality check completed.")
