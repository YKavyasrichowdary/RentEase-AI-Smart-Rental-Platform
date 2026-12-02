
import pandas as pd
import numpy as np

from pathlib import Path

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.base import BaseEstimator, TransformerMixin


ROOT = Path(__file__).resolve().parents[2]

DATA_FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(DATA_FILE)

NUMERIC_FEATURES = ["BHK", "Size", "Bathroom"]
CATEGORICAL_FEATURES = ["Furnishing Status"]


class LocalityGrouper(BaseEstimator, TransformerMixin):

    def __init__(self, min_count=5):
        self.min_count = min_count

    def fit(self, X, y=None):
        series = pd.Series(np.asarray(X).ravel())
        counts = series.value_counts()

        self.frequent_localities_ = set(
            counts[counts >= self.min_count].index
        )

        return self

    def transform(self, X):
        series = pd.Series(np.asarray(X).ravel())

        return np.array([
            value if value in self.frequent_localities_ else "Other"
            for value in series
        ]).reshape(-1, 1)


def build_model(use_locality=True, group_locality=False):

    numeric_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler())
    ])

    transformers = [
        ("numeric", numeric_pipeline, NUMERIC_FEATURES)
    ]

    if use_locality:

        if group_locality:
            locality_pipeline = Pipeline([
                ("group", LocalityGrouper(min_count=5)),
                ("encoder", OneHotEncoder(handle_unknown="ignore"))
            ])
        else:
            locality_pipeline = Pipeline([
                ("encoder", OneHotEncoder(
                    handle_unknown="ignore",
                    min_frequency=5
                ))
            ])

        transformers.append(
            ("locality", locality_pipeline, ["Area Locality"])
        )

    categorical_pipeline = Pipeline([
        ("imputer", SimpleImputer(
            strategy="constant",
            fill_value="Unknown"
        )),
        ("encoder", OneHotEncoder(handle_unknown="ignore"))
    ])

    transformers.append(
        ("categorical", categorical_pipeline, CATEGORICAL_FEATURES)
    )

    preprocessor = ColumnTransformer(transformers)

    return Pipeline([
        ("preprocessor", preprocessor),
        ("model", RandomForestRegressor(
            n_estimators=300,
            max_depth=10,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1
        ))
    ])


experiments = {
    "Current Locality": {
        "use_locality": True,
        "group_locality": False
    },
    "Without Locality": {
        "use_locality": False,
        "group_locality": False
    },
    "Grouped Locality": {
        "use_locality": True,
        "group_locality": True
    }
}


numeric_features = NUMERIC_FEATURES
categorical_features = ["Furnishing Status", "Area Locality"]

X = df[
    numeric_features + categorical_features
].copy()

y = df["Rent"].astype(float)

for col in numeric_features:
    X[col] = pd.to_numeric(X[col], errors="coerce")

for col in categorical_features:
    X[col] = (
        X[col]
        .fillna("Unknown")
        .astype(str)
        .str.strip()
        .replace("", "Unknown")
    )


X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42
)


all_results = []
prediction_results = []

print("\n========== BHK-WISE MODEL COMPARISON ==========")

for name, settings in experiments.items():

    model = build_model(**settings)

    model.fit(X_train, y_train)

    predictions = model.predict(X_test)

    prediction_df = X_test.copy()

    prediction_df["Actual_Rent"] = y_test.values
    prediction_df["Predicted_Rent"] = predictions
    prediction_df["Absolute_Error"] = np.abs(
        prediction_df["Actual_Rent"] -
        prediction_df["Predicted_Rent"]
    )
    prediction_df["Model"] = name

    prediction_results.append(prediction_df)

    print(f"\n========== {name} ==========")

    for bhk in [1, 2, 3]:

        mask = X_test["BHK"].values == bhk

        actual = y_test.values[mask]
        predicted = predictions[mask]

        if len(actual) == 0:
            continue

        mae = mean_absolute_error(actual, predicted)
        rmse = np.sqrt(mean_squared_error(actual, predicted))

        all_results.append({
            "Model": name,
            "BHK": bhk,
            "Records": len(actual),
            "MAE": mae,
            "RMSE": rmse
        })

        print(f"\n{bhk} BHK")
        print("Records:", len(actual))
        print("MAE: ₹", round(mae, 2))
        print("RMSE: ₹", round(rmse, 2))


summary = pd.DataFrame(all_results)

predictions_df = pd.concat(
    prediction_results,
    ignore_index=True
)

SUMMARY_FILE = ROOT / "ml-service/data/processed/bhk_model_comparison.csv"

PREDICTIONS_FILE = ROOT / "ml-service/data/processed/bhk_model_predictions.csv"

summary.to_csv(SUMMARY_FILE, index=False)
predictions_df.to_csv(PREDICTIONS_FILE, index=False)

print("\n========== FINAL SUMMARY ==========")
print(summary.round(2).to_string(index=False))

print("\nSaved summary:", SUMMARY_FILE)
print("Saved predictions:", PREDICTIONS_FILE)

print("\nBHK comparison completed.")
