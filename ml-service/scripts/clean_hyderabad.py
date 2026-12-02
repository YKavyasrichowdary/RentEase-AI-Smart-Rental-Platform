
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "ml-service/data/raw/indian_house_rent.csv"
OUTPUT_FILE = ROOT / "ml-service/data/processed/hyderabad_rent_cleaned.csv"

OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)

df = pd.read_csv(INPUT_FILE)
original_count = len(df)

# Normalize city names
cities = "Bangalore|Hyderabad|Chennai|Mumbai|Delhi|Kolkata"

df["Normalized_City"] = (
    df["City"]
    .astype("string")
    .str.extract(f"(?i)({cities})", expand=False)
    .str.title()
)

# Keep Hyderabad only
hyd = df[df["Normalized_City"] == "Hyderabad"].copy()

# Parse numeric fields while preserving original columns
for col in ["BHK", "Size", "Bathroom"]:
    hyd[col + "_numeric"] = pd.to_numeric(
        hyd[col].astype("string").str.extract(
            r"(\d+(?:\.\d+)?)", expand=False
        ),
        errors="coerce"
    )

# Mark invalid or suspicious values
hyd["invalid_size"] = (
    hyd["Size_numeric"].isna() |
    (hyd["Size_numeric"] <= 0)
)

hyd["suspicious_size"] = (
    (hyd["Size_numeric"] < 200) |
    (hyd["Size_numeric"] > 5000)
)

hyd["suspicious_rent"] = hyd["Rent"] > 100000

hyd["suspicious_bathrooms"] = (
    hyd["Bathroom_numeric"] > 6
)

hyd["suspicious_bhk"] = (
    hyd["BHK_numeric"] > 4
)

# Do not delete suspicious records.
# Keep them flagged for later review.
hyd["needs_review"] = (
    hyd["suspicious_size"] |
    hyd["suspicious_rent"] |
    hyd["suspicious_bathrooms"] |
    hyd["suspicious_bhk"]
)

# Save all Hyderabad records, including flagged ones.
hyd.to_csv(OUTPUT_FILE, index=False)

print("\n========== CLEANING SUMMARY ==========")
print("Original dataset records:", original_count)
print("Hyderabad records:", len(hyd))
print("Output records:", len(hyd))
print("Flagged for review:", hyd["needs_review"].sum())

print("\n========== FLAG COUNTS ==========")
for col in [
    "invalid_size",
    "suspicious_size",
    "suspicious_rent",
    "suspicious_bathrooms",
    "suspicious_bhk"
]:
    print(col, ":", hyd[col].sum())

print("\n========== OUTPUT FILE ==========")
print(OUTPUT_FILE)

print("\nCleaning completed. Original dataset was not modified.")
