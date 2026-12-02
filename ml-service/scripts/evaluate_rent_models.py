
import pandas as pd
import numpy as np

from pathlib import Path

from sklearn.model_selection import train_test_split, KFold, cross_validate
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.dummy import DummyRegressor
from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score
)

ROOT = Path(__file__).resolve().parents[2]
DATA_FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(DATA_FILE)

numeric_features = ["BHK", "Size", "Bathroom"]
categorical_features = ["Furnishing Status", "Area Locality"]

X = df[numeric_features + categorical_features].copy()
y = df["Rent"].astype(float).copy()

# Normalize input values
for col in numeric_features:
    X[col] = pd.to_numeric(X[col], errors="coerce").astype(float)

for col in categorical_features:
    X[col] = (
        X[col]
        .fillna("Unknown")
        .astype(str)
        .str.strip()
        .replace("", "Unknown")
    )

# Hold out the test set
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42
)

def build_preprocessor():
    numeric_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler())
    ])

    categorical_pipeline = Pipeline([
        ("imputer", SimpleImputer(
            strategy="constant",
            fill_value="Unknown"
        )),
        ("encoder", OneHotEncoder(
            handle_unknown="ignore",
            min_frequency=5
        ))
    ])

    return ColumnTransformer([
        ("numeric", numeric_pipeline, numeric_features),
        ("categorical", categorical_pipeline, categorical_features)
    ])

models = {
    "Median Baseline": Pipeline([
        ("model", DummyRegressor(strategy="median"))
    ]),

    "Linear Regression": Pipeline([
        ("preprocessor", build_preprocessor()),
        ("model", LinearRegression())
    ]),

    "Random Forest": Pipeline([
        ("preprocessor", build_preprocessor()),
        ("model", RandomForestRegressor(
            n_estimators=300,
            max_depth=10,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1
        ))
    ])
}

print("\n========== DATASET ==========")
print("Total records:", len(df))
print("Training records:", len(X_train))
print("Test records:", len(X_test))
print("Training target median:", round(y_train.median(), 2))

# Evaluate the untouched test set
print("\n========== HOLDOUT TEST RESULTS ==========")

for name, pipeline in models.items():
    pipeline.fit(X_train, y_train)
    predictions = pipeline.predict(X_test)

    mae = mean_absolute_error(y_test, predictions)
    rmse = np.sqrt(mean_squared_error(y_test, predictions))
    r2 = r2_score(y_test, predictions)

    print(f"\n{name}")
    print("MAE: ₹", round(mae, 2))
    print("RMSE: ₹", round(rmse, 2))
    print("R2:", round(r2, 4))

# Cross-validation only on training data
print("\n========== 5-FOLD CROSS-VALIDATION ==========")

cv = KFold(n_splits=5, shuffle=True, random_state=42)

for name, pipeline in models.items():
    scores = cross_validate(
        pipeline,
        X_train,
        y_train,
        cv=cv,
        scoring={
            "mae": "neg_mean_absolute_error",
            "rmse": "neg_root_mean_squared_error",
            "r2": "r2"
        },
        n_jobs=1
    )

    mae_scores = -scores["test_mae"]
    rmse_scores = -scores["test_rmse"]
    r2_scores = scores["test_r2"]

    print(f"\n{name}")
    print(
        "CV MAE: ₹",
        round(mae_scores.mean(), 2),
        "+/-",
        round(mae_scores.std(), 2)
    )
    print(
        "CV RMSE: ₹",
        round(rmse_scores.mean(), 2),
        "+/-",
        round(rmse_scores.std(), 2)
    )
    print(
        "CV R2:",
        round(r2_scores.mean(), 4),
        "+/-",
        round(r2_scores.std(), 4)
    )

print("\nEvaluation completed.")
