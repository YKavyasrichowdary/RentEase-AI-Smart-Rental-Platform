
import pandas as pd
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/rent_prediction_errors.csv"

df = pd.read_csv(FILE)

df["Absolute_Percentage_Error"] = (
    df["Absolute_Error"] / df["Actual_Rent"].replace(0, np.nan)
) * 100

print("\n========== ERROR BY BHK ==========")

bhk_summary = df.groupby("BHK").agg(
    Records=("Actual_Rent", "count"),
    Average_Actual_Rent=("Actual_Rent", "mean"),
    MAE=("Absolute_Error", "mean"),
    Average_Percentage_Error=("Absolute_Percentage_Error", "mean")
)

print(bhk_summary.round(2).to_string())

print("\n========== ERROR BY RENT RANGE ==========")

df["Rent_Range"] = pd.cut(
    df["Actual_Rent"],
    bins=[0, 10000, 20000, 35000, 60000, float("inf")],
    labels=["Below 10K", "10K-20K", "20K-35K", "35K-60K", "Above 60K"]
)

rent_summary = df.groupby("Rent_Range", observed=False).agg(
    Records=("Actual_Rent", "count"),
    MAE=("Absolute_Error", "mean"),
    Average_Actual_Rent=("Actual_Rent", "mean"),
    Average_Predicted_Rent=("Predicted_Rent", "mean")
)

print(rent_summary.round(2).to_string())

print("\n========== MISSING FEATURE ANALYSIS ==========")

for col in ["Bathroom", "Furnishing Status", "Area Locality"]:
    missing = df[col].isna() | df[col].astype(str).str.strip().eq("")
    print(
        f"{col}: {missing.sum()} of {len(df)} test records "
        f"({missing.mean() * 100:.1f}%)"
    )

print("\nAnalysis completed.")
