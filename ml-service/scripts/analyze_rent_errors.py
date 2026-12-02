
import pandas as pd
import numpy as np

from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error

ROOT = Path(__file__).resolve().parents[2]

DATA_FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"
OUTPUT_FILE = ROOT / "ml-service/data/processed/rent_prediction_errors.csv"

df = pd.read_csv(DATA_FILE)

numeric_features = ["BHK", "Size", "Bathroom"]
categorical_features = ["Furnishing Status", "Area Locality"]

X = df[numeric_features + categorical_features].copy()
y = df["Rent"].astype(float)

for col in numeric_features:
    X[col] = pd.to_numeric(X[col], errors="coerce").astype(float)

for col in categorical_features:
    X[col] = (
        X[col].fillna("Unknown")
        .astype(str).str.strip()
        .replace("", "Unknown")
    )

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)

numeric_pipeline = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler())
])

categorical_pipeline = Pipeline([
    ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
    ("encoder", OneHotEncoder(handle_unknown="ignore", min_frequency=5))
])

preprocessor = ColumnTransformer([
    ("numeric", numeric_pipeline, numeric_features),
    ("categorical", categorical_pipeline, categorical_features)
])

model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestRegressor(
        n_estimators=300,
        max_depth=10,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1
    ))
])

model.fit(X_train, y_train)
predictions = model.predict(X_test)

results = X_test.copy()
results["Actual_Rent"] = y_test
results["Predicted_Rent"] = predictions
results["Absolute_Error"] = np.abs(
    results["Actual_Rent"] - results["Predicted_Rent"]
)

results = results.sort_values(
    "Absolute_Error", ascending=False
)

OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
results.to_csv(OUTPUT_FILE, index=False)

print("\n========== ERROR ANALYSIS ==========")
print("Test records:", len(results))
print("MAE: ₹", round(mean_absolute_error(y_test, predictions), 2))

print("\n15 LARGEST PREDICTION ERRORS:")
print(results.head(15).to_string(index=False))

print("\nSaved report to:", OUTPUT_FILE)
