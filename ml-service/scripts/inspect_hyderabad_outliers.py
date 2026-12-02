
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / "ml-service" / "data" / "raw" / "indian_house_rent.csv"

df = pd.read_csv(FILE)

cities = "Bangalore|Hyderabad|Chennai|Mumbai|Delhi|Kolkata"

df["Normalized_City"] = (
    df["City"]
    .astype("string")
    .str.extract(f"(?i)({cities})", expand=False)
    .str.title()
)

hyd = df[df["Normalized_City"] == "Hyderabad"].copy()

# Extract numeric values for inspection only
for col in ["BHK", "Size", "Bathroom"]:
    hyd[col + "_num"] = pd.to_numeric(
        hyd[col].astype("string").str.extract(
            r"(\d+(?:\.\d+)?)", expand=False
        ),
        errors="coerce"
    )

print("\n========== SIZE BELOW 200 ==========")
print(
    hyd[hyd["Size_num"] < 200][
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== SIZE ABOVE 5000 ==========")
print(
    hyd[hyd["Size_num"] > 5000][
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== RENT ABOVE 100000 ==========")
print(
    hyd[hyd["Rent"] > 100000][
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== BATHROOM COUNT ABOVE 6 ==========")
print(
    hyd[hyd["Bathroom_num"] > 6][
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== BHK ABOVE 4 ==========")
print(
    hyd[hyd["BHK_num"] > 4][
        ["Area Locality", "BHK", "Size", "Bathroom", "Rent"]
    ].to_string(index=False)
)

print("\n========== ALL SUSPICIOUS RECORD COUNTS ==========")
print("Size below 200:", (hyd["Size_num"] < 200).sum())
print("Size above 5000:", (hyd["Size_num"] > 5000).sum())
print("Rent above 100000:", (hyd["Rent"] > 100000).sum())
print("Bathrooms above 6:", (hyd["Bathroom_num"] > 6).sum())
print("BHK above 4:", (hyd["BHK_num"] > 4).sum())

print("\nNo records have been deleted or modified.")
