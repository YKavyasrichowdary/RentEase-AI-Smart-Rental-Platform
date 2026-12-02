
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / "ml-service" / "data" / "raw" / "indian_house_rent.csv"

df = pd.read_csv(FILE)

# 1. Normalize city names for inspection only
known_cities = [
    "Bangalore", "Hyderabad", "Chennai",
    "Mumbai", "Delhi", "Kolkata"
]

city_pattern = "|".join(known_cities)

df["Normalized_City"] = (
    df["City"]
    .astype("string")
    .str.extract(f"(?i)({city_pattern})", expand=False)
    .str.title()
)

print("\n========== NORMALIZED CITY COUNTS ==========")
print(df["Normalized_City"].value_counts(dropna=False))

print("\n========== UNRECOGNIZED CITY VALUES ==========")
unknown = df[df["Normalized_City"].isna()]["City"]
print(unknown.value_counts().head(30))

print("\n========== CITY CLEANING EXAMPLES ==========")
mapping = (
    df[["City", "Normalized_City"]]
    .drop_duplicates()
    .sort_values(["Normalized_City", "City"], na_position="last")
)
print(mapping.head(60).to_string(index=False))

# 2. Convert numeric-looking columns for inspection
for col in ["BHK", "Size", "Bathroom", "Rent"]:
    df[col + "_numeric"] = pd.to_numeric(
        df[col].astype("string").str.extract(r"(\d+(?:\.\d+)?)", expand=False),
        errors="coerce"
    )

print("\n========== NUMERIC DATA QUALITY ==========")
for col in ["BHK_numeric", "Size_numeric", "Bathroom_numeric", "Rent_numeric"]:
    print(f"\n{col}")
    print(df[col].describe())

# 3. Inspect unusually high rents
print("\n========== TOP 25 HIGHEST RENT LISTINGS ==========")
columns = [
    "City", "Normalized_City", "BHK", "Size",
    "Bathroom", "Furnishing Status", "Rent"
]
print(
    df.nlargest(25, "Rent")[columns].to_string(index=False)
)

# 4. Inspect Hyderabad records
print("\n========== HYDERABAD RECORDS ==========")
hyd = df[df["Normalized_City"] == "Hyderabad"]
print("Total Hyderabad records:", len(hyd))
print(hyd[columns].head(30).to_string(index=False))

# 5. Check missing values specifically in important fields
print("\n========== IMPORTANT FIELD MISSINGNESS ==========")
important = ["City", "BHK", "Size", "Bathroom", "Rent"]
print(df[important].isnull().sum())

print("\nInspection completed. No source data was modified.")
