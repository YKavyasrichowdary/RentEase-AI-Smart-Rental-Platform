
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

INPUT = ROOT / "ml-service/data/processed/hyderabad_rent_cleaned.csv"
OUTPUT = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(INPUT)

# Correct size parsing
raw_size = df["Size"].astype("string").str.strip()
raw_size = raw_size.str.replace(
    r"(?i)square\s*feet", "", regex=True
).str.strip()

df["Size"] = pd.to_numeric(raw_size, errors="coerce")

# Convert numeric features
for col in ["BHK", "Bathroom"]:
    df[col] = pd.to_numeric(
        df[col].astype("string").str.extract(
            r"(\d+(?:\.\d+)?)", expand=False
        ),
        errors="coerce"
    )

# Initial model scope: Hyderabad, 1–3 BHK
training = df[
    df["BHK"].isin([1, 2, 3])
].copy()

# Require valid target and property size
training = training.dropna(subset=["Rent", "Size", "BHK"])

# Reject impossible/non-positive values
training = training[
    (training["Rent"] > 0) &
    (training["Size"] > 0)
]

# Keep only fields required for the first experiment
training = training[
    [
        "Rent",
        "BHK",
        "Size",
        "Bathroom",
        "Furnishing Status",
        "Area Locality"
    ]
].copy()

# Do not delete missing bathroom, furnishing or locality values.
# These will be handled by model preprocessing.
print("\n========== TRAINING DATA SUMMARY ==========")
print("Original Hyderabad records:", len(df))
print("Records after 1–3 BHK filter:", len(training))
print("Missing values:")
print(training.isnull().sum())

print("\n========== FEATURE SUMMARY ==========")
print(training.describe(include="all"))

training.to_csv(OUTPUT, index=False)

print("\nSaved training dataset:")
print(OUTPUT)
