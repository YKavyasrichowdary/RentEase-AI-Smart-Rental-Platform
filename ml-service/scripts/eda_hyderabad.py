
import pandas as pd
import matplotlib.pyplot as plt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/hyderabad_rent_cleaned.csv"
OUTPUT = ROOT / "ml-service/data/processed/eda"

OUTPUT.mkdir(parents=True, exist_ok=True)

df = pd.read_csv(FILE)

raw_size = df["Size"].astype("string").str.strip()

raw_size = raw_size.str.replace(
    r"(?i)square\s*feet",
    "",
    regex=True
).str.strip()

df["Size_validated"] = pd.to_numeric(
    raw_size,
    errors="coerce"
)

# Keep records with usable rent
df = df.dropna(subset=["Rent"])

print("\n========== EDA DATASET ==========")
print("Total records:", len(df))

# 1. Rent distribution
plt.figure(figsize=(9, 5))
plt.hist(df["Rent"], bins=40)
plt.title("Hyderabad Rental Price Distribution")
plt.xlabel("Monthly Rent (INR)")
plt.ylabel("Number of Properties")
plt.tight_layout()
plt.savefig(OUTPUT / "rent_distribution.png")
plt.close()

# 2. Rent by BHK
plt.figure(figsize=(9, 5))
df.boxplot(column="Rent", by="BHK_numeric")
plt.title("Rent Distribution by BHK")
plt.suptitle("")
plt.xlabel("BHK")
plt.ylabel("Monthly Rent (INR)")
plt.tight_layout()
plt.savefig(OUTPUT / "rent_by_bhk.png")
plt.close()

# 3. Size vs Rent
valid_size = df.dropna(subset=["Size_validated"])

plt.figure(figsize=(9, 5))
plt.scatter(valid_size["Size_validated"], valid_size["Rent"], alpha=0.5)
plt.title("Property Size vs Monthly Rent")
plt.xlabel("Size (sq. ft., as recorded)")
plt.ylabel("Monthly Rent (INR)")
plt.tight_layout()
plt.savefig(OUTPUT / "size_vs_rent.png")
plt.close()

# 4. Furnishing vs Rent
plt.figure(figsize=(9, 5))
df.boxplot(column="Rent", by="Furnishing Status", rot=20)
plt.title("Rent by Furnishing Status")
plt.suptitle("")
plt.xlabel("Furnishing Status")
plt.ylabel("Monthly Rent (INR)")
plt.tight_layout()
plt.savefig(OUTPUT / "rent_by_furnishing.png")
plt.close()

# 5. Locality median rent
locality = (
    df.dropna(subset=["Area Locality"])
    .groupby("Area Locality")["Rent"]
    .agg(["count", "median"])
    .query("count >= 5")
    .sort_values("median", ascending=False)
)

print("\n========== LOCALITY MEDIAN RENT ==========")
print(locality.head(20))

print("\n========== RENT BY BHK ==========")
print(
    df.groupby("BHK_numeric")["Rent"]
    .agg(["count", "median", "mean"])
)

print("\n========== FURNISHING SUMMARY ==========")
print(
    df.groupby("Furnishing Status")["Rent"]
    .agg(["count", "median", "mean"])
)

print("\n========== CORRELATION ==========")
print(
    df[["Rent", "BHK_numeric", "Size_validated", "Bathroom_numeric"]]
    .corr()
)

print("\n========== GENERATED CHARTS ==========")
for file in OUTPUT.glob("*.png"):
    print(file)

print("\nEDA completed.")
