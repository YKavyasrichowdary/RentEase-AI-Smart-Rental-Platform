
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / "ml-service/data/processed/hyderabad_rent_cleaned.csv"

df = pd.read_csv(FILE)

# Normalize size strings and remove the Square Feet suffix
raw_size = df["Size"].astype("string").str.strip()

raw_size = raw_size.str.replace(
    r"(?i)square\s*feet",
    "",
    regex=True
).str.strip()

# Create the validated numeric size column
df["Size_validated"] = pd.to_numeric(
    raw_size,
    errors="coerce"
)

print("\n========== SIZE VALIDATION ==========")
print("Total Hyderabad records:", len(df))
print("Valid size records:", df["Size_validated"].notna().sum())
print("Invalid or missing sizes:", df["Size_validated"].isna().sum())

print("\n========== INVALID RAW SIZE VALUES ==========")
invalid = df[df["Size_validated"].isna()]["Size"]
print(invalid.value_counts(dropna=False).head(40))

print("\n========== VALIDATED SIZE SUMMARY ==========")
print(df["Size_validated"].describe())

print("\nValidation completed. No files modified.")
