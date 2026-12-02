
import pandas as pd
from pathlib import Path

# Locate the dataset relative to this script
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = PROJECT_ROOT / "ml-service" / "data" / "raw" / "indian_house_rent.csv"

df = pd.read_csv(DATASET_PATH)

print("\n========== DATASET OVERVIEW ==========")
print("Rows:", df.shape[0])
print("Columns:", df.shape[1])
print("\nColumn names:")
print(df.columns.tolist())

print("\n========== DATA TYPES ==========")
print(df.dtypes)

print("\n========== MISSING VALUES ==========")
print(df.isnull().sum())

print("\n========== DUPLICATE RECORDS ==========")
print("Duplicate rows:", df.duplicated().sum())

print("\n========== CITY DISTRIBUTION ==========")
if "City" in df.columns:
    city = (
        df["City"]
        .astype("string")
        .str.replace(r"(?i)^india[-!\s]*", "", regex=True)
        .str.strip()
        .str.title()
    )
    print(city.value_counts(dropna=False))

print("\n========== NUMERIC SUMMARY ==========")
numeric_columns = [
    col for col in ["Rent", "Size", "BHK", "Bathroom"]
    if col in df.columns
]

print(df[numeric_columns].describe())

print("\n========== POSTING DATE RANGE ==========")
if "Posted On" in df.columns:
    dates = pd.to_datetime(df["Posted On"], errors="coerce")
    print("Earliest:", dates.min())
    print("Latest:", dates.max())
    print("Invalid dates:", dates.isna().sum())

print("\n========== SAMPLE RECORDS ==========")
print(df.head(5).to_string(index=False))

print("\nDataset audit completed.")
