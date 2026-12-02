
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/bhk_model_predictions.csv"

df = pd.read_csv(FILE)

df = df[df["BHK"] == 3].copy()

df["Bias"] = df["Predicted_Rent"] - df["Actual_Rent"]

comparison = df.pivot_table(
    index=[
        "BHK",
        "Size",
        "Bathroom",
        "Furnishing Status",
        "Area Locality",
        "Actual_Rent"
    ],
    columns="Model",
    values="Predicted_Rent"
).reset_index()

comparison["Current_Bias"] = (
    comparison["Current Locality"] - comparison["Actual_Rent"]
)

comparison["Grouped_Bias"] = (
    comparison["Grouped Locality"] - comparison["Actual_Rent"]
)

comparison["Current_Absolute_Error"] = (
    comparison["Current_Bias"].abs()
)

comparison["Grouped_Absolute_Error"] = (
    comparison["Grouped_Bias"].abs()
)

print("\n========== ALL 3 BHK TEST PREDICTIONS ==========")

print(
    comparison.sort_values("Actual_Rent")[
        [
            "Size",
            "Area Locality",
            "Actual_Rent",
            "Current Locality",
            "Grouped Locality",
            "Current_Bias",
            "Grouped_Bias"
        ]
    ].round(2).to_string(index=False)
)

print("\n========== OVERALL 3 BHK BIAS ==========")

print(
    comparison[
        [
            "Current_Bias",
            "Grouped_Bias"
        ]
    ].mean().round(2)
)

print("\n========== MODEL ERROR IMPROVEMENT ==========")

comparison["Improvement"] = (
    comparison["Current_Absolute_Error"] -
    comparison["Grouped_Absolute_Error"]
)

print("Properties improved:", (comparison["Improvement"] > 0).sum())
print("Properties worsened:", (comparison["Improvement"] < 0).sum())
print("Properties unchanged:", (comparison["Improvement"] == 0).sum())

print("\n3 BHK prediction inspection completed.")
