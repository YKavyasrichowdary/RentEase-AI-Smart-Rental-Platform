
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/bhk_model_predictions.csv"

df = pd.read_csv(FILE)

df["Prediction_Difference"] = (
    df["Predicted_Rent"] - df["Actual_Rent"]
)

print("\n========== PREDICTION BIAS BY MODEL AND BHK ==========")

summary = df.groupby(["Model", "BHK"]).agg(
    Records=("Actual_Rent", "count"),
    Actual_Mean=("Actual_Rent", "mean"),
    Predicted_Mean=("Predicted_Rent", "mean"),
    Mean_Bias=("Prediction_Difference", "mean"),
    MAE=("Absolute_Error", "mean")
)

print(summary.round(2).to_string())

print("\n========== INTERPRETATION ==========")

print("Positive Mean Bias = Model overestimates rent.")
print("Negative Mean Bias = Model underestimates rent.")

print("\n========== BIAS BY RENT RANGE ==========")

df["Rent_Range"] = pd.cut(
    df["Actual_Rent"],
    bins=[0, 10000, 20000, 35000, 60000, float("inf")],
    labels=["Below 10K", "10K-20K", "20K-35K", "35K-60K", "Above 60K"]
)

bias_by_range = df.groupby(
    ["Model", "Rent_Range"],
    observed=False
).agg(
    Records=("Actual_Rent", "count"),
    Mean_Bias=("Prediction_Difference", "mean"),
    MAE=("Absolute_Error", "mean")
)

print(bias_by_range.round(2).to_string())

print("\nBias analysis completed.")
