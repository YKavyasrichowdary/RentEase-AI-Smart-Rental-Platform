
import pandas as pd
import numpy as np

from pathlib import Path

from sklearn.model_selection import train_test_split, KFold, cross_validate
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
CATEGORICAL_FEATURES = ["Furnishing Status", "Area Locality"]

X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES].copy()
y = df["Rent"].astype(float).copy()

for col in NUMERIC_FEATURES:
    X[col] = pd.to_numeric(X[col], errors="coerce")

for col in CATEGORICAL_FEATURES:
    X[col] = (
        X[col]
        .fillna("Unknown")
        .astype(str)
        .str.strip()
        .replace("", "Unknown")
    )


# Learns frequent localities from training data only.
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


def build_preprocessor(use_locality=True, group_locality=False):

    numeric_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler())
    ])

    categorical_features = ["Furnishing Status"]

    transformers = [
        ("numeric", numeric_pipeline, NUMERIC_FEATURES),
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
        ("categorical", categorical_pipeline, categorical_features)
    )

    return ColumnTransformer(transformers)


def build_model(use_locality=True, group_locality=False):

    return Pipeline([
        ("preprocessor", build_preprocessor(
            use_locality=use_locality,
            group_locality=group_locality
        )),
        ("model", RandomForestRegressor(
            n_estimators=300,
            max_depth=10,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1
        ))
    ])


experiments = {
    "Current Locality Model": {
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


X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42
)

cv = KFold(n_splits=5, shuffle=True, random_state=42)

scoring = {
    "mae": "neg_mean_absolute_error",
    "rmse": "neg_root_mean_squared_error",
    "r2": "r2"
}

results = []

print("\n========== LOCALITY MODEL COMPARISON ==========")
print("Training records:", len(X_train))
print("Test records:", len(X_test))

for name, settings in experiments.items():

    model = build_model(**settings)

    model.fit(X_train, y_train)

    predictions = model.predict(X_test)

    holdout_mae = mean_absolute_error(y_test, predictions)
    holdout_rmse = np.sqrt(mean_squared_error(y_test, predictions))
    holdout_r2 = r2_score(y_test, predictions)

    cv_scores = cross_validate(
        build_model(**settings),
        X_train,
        y_train,
        cv=cv,
        scoring=scoring,
        n_jobs=1
    )

    cv_mae = -cv_scores["test_mae"]
    cv_rmse = -cv_scores["test_rmse"]
    cv_r2 = cv_scores["test_r2"]

    results.append({
        "Model": name,
        "Holdout_MAE": holdout_mae,
        "Holdout_RMSE": holdout_rmse,
        "Holdout_R2": holdout_r2,
        "CV_MAE": cv_mae.mean(),
        "CV_MAE_STD": cv_mae.std(),
        "CV_RMSE": cv_rmse.mean(),
        "CV_R2": cv_r2.mean()
    })

    print(f"\n{name}")
    print("Holdout MAE: ₹", round(holdout_mae, 2))
    print("Holdout RMSE: ₹", round(holdout_rmse, 2))
    print("Holdout R2:", round(holdout_r2, 4))
    print("CV MAE: ₹", round(cv_mae.mean(), 2))
    print("CV MAE STD: ₹", round(cv_mae.std(), 2))
    print("CV RMSE: ₹", round(cv_rmse.mean(), 2))
    print("CV R2:", round(cv_r2.mean(), 4))


results_df = pd.DataFrame(results)

OUTPUT_FILE = ROOT / "ml-service/data/processed/locality_model_comparison.csv"

results_df.to_csv(OUTPUT_FILE, index=False)

print("\n========== FINAL COMPARISON ==========")
print(
    results_df[
        ["Model", "Holdout_MAE", "CV_MAE", "CV_RMSE", "CV_R2"]
    ].round(4).to_string(index=False)
)

print("\nResults saved to:", OUTPUT_FILE)
print("\nComparison completed.")
