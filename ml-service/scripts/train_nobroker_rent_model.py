
import json
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn

from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import TransformedTargetRegressor


# ============================================================
# 1. PATHS AND CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_FILE = (
    ROOT
    / "ml-service"
    / "data"
    / "processed"
    / "nobroker_model_ready_20261203_125609"
    / "hyd_v2_model_ready.csv"
)

MODEL_ROOT = ROOT / "ml-service" / "models"

TARGET = "rent_amount"
GROUP_COLUMN = "locality"

RANDOM_STATE = 42
TEST_SIZE = 0.20


# ============================================================
# 2. FEATURES
# ============================================================

NUMERIC_FEATURES = [
    "property_size",
    "bathroom",
    "latitude",
    "longitude",
    "floor",
    "property_age",
    "property_age_unknown",
    "gym",
    "lift",
    "swimmingPool",
]

CATEGORICAL_FEATURES = [
    "type_bhk",
    "locality",
    "furnishingDesc",
    "parking",
]

FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES


# ============================================================
# 3. PREPROCESSING
# ============================================================

def build_preprocessor():

    numeric_pipeline = Pipeline([
        (
            "imputer",
            SimpleImputer(strategy="median"),
        ),
    ])

    categorical_pipeline = Pipeline([
        (
            "imputer",
            SimpleImputer(strategy="most_frequent"),
        ),
        (
            "encoder",
            OneHotEncoder(
                handle_unknown="ignore",
                min_frequency=5,
            ),
        ),
    ])

    return ColumnTransformer([
        (
            "numeric",
            numeric_pipeline,
            NUMERIC_FEATURES,
        ),
        (
            "categorical",
            categorical_pipeline,
            CATEGORICAL_FEATURES,
        ),
    ])


# ============================================================
# 4. MODELS
# ============================================================

def build_models():

    return {
        "Median Baseline": DummyRegressor(
            strategy="median"
        ),

        "Random Forest": RandomForestRegressor(
            n_estimators=400,
            min_samples_leaf=2,
            max_features=0.8,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),

        "Extra Trees": ExtraTreesRegressor(
            n_estimators=400,
            min_samples_leaf=2,
            max_features=0.8,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
    }


def build_pipeline(model):

    preprocessing_pipeline = Pipeline([
        (
            "preprocessor",
            build_preprocessor(),
        ),
        (
            "model",
            model,
        ),
    ])

    # Fit the model on log-transformed rent.
    # Predictions are automatically converted back to INR.
    return TransformedTargetRegressor(
        regressor=preprocessing_pipeline,
        func=np.log1p,
        inverse_func=np.expm1,
    )


# ============================================================
# 5. METRICS
# ============================================================

def calculate_metrics(y_true, predictions):

    predictions = np.maximum(predictions, 0)

    return {
        "mae": float(
            mean_absolute_error(
                y_true,
                predictions,
            )
        ),
        "rmse": float(
            np.sqrt(
                mean_squared_error(
                    y_true,
                    predictions,
                )
            )
        ),
        "r2": float(
            r2_score(
                y_true,
                predictions,
            )
        ),
    }


# ============================================================
# 6. MAIN TRAINING
# ============================================================

def main():

    print("\n========== NOBROKER RENT MODEL TRAINING ==========")

    if not DATA_FILE.exists():
        raise FileNotFoundError(
            f"Dataset not found:\n{DATA_FILE}"
        )

    df = pd.read_csv(DATA_FILE)

    required_columns = FEATURES + [TARGET]

    missing_columns = [
        column
        for column in required_columns
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing columns: {missing_columns}"
        )

    if df.empty:
        raise ValueError("Dataset is empty.")

    # --------------------------------------------------------
    # VALIDATION
    # --------------------------------------------------------

    # Missing property_age is intentional.
    # SimpleImputer handles it inside the fitted pipeline.
    allowed_missing = {"property_age"}

    for column in required_columns:
        if column in allowed_missing:
            continue

        if df[column].isna().any():
            raise ValueError(
                f"Unexpected missing values in {column}"
            )

    if (df[TARGET] <= 0).any():
        raise ValueError(
            "Rent target contains non-positive values."
        )

    if (df["property_size"] <= 0).any():
        raise ValueError(
            "Property size contains non-positive values."
        )

    if df[GROUP_COLUMN].astype(str).str.strip().eq("").any():
        raise ValueError(
            "Locality contains empty values."
        )

    # --------------------------------------------------------
    # FEATURES AND TARGET
    # --------------------------------------------------------

    X = df[FEATURES].copy()

    y = df[TARGET].astype(float).copy()

    groups = df[GROUP_COLUMN].astype(str)

    print("Dataset:", DATA_FILE)
    print("Records:", len(df))
    print("Features:", len(FEATURES))
    print("Unique localities:", groups.nunique())
    print("Missing property age:", int(X["property_age"].isna().sum()))
    print("Median monthly rent:", round(float(y.median()), 2))

    # --------------------------------------------------------
    # RANDOM SPLIT
    # --------------------------------------------------------

    (
        X_train_random,
        X_test_random,
        y_train_random,
        y_test_random,
    ) = train_test_split(
        X,
        y,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
    )

    # --------------------------------------------------------
    # LOCALITY-GROUPED SPLIT
    # --------------------------------------------------------

    splitter = GroupShuffleSplit(
        n_splits=1,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
    )

    train_indices, test_indices = next(
        splitter.split(
            X,
            y,
            groups=groups,
        )
    )

    X_train_group = X.iloc[train_indices]
    X_test_group = X.iloc[test_indices]

    y_train_group = y.iloc[train_indices]
    y_test_group = y.iloc[test_indices]

    train_localities = set(
        groups.iloc[train_indices]
    )

    test_localities = set(
        groups.iloc[test_indices]
    )

    if train_localities.intersection(test_localities):
        raise RuntimeError(
            "Locality leakage detected."
        )

    print("\nRANDOM SPLIT")
    print("Training records:", len(X_train_random))
    print("Testing records:", len(X_test_random))

    print("\nLOCALITY-GROUPED SPLIT")
    print("Training records:", len(X_train_group))
    print("Testing records:", len(X_test_group))
    print("Training localities:", len(train_localities))
    print("Unseen test localities:", len(test_localities))

    # --------------------------------------------------------
    # TRAIN AND EVALUATE
    # --------------------------------------------------------

    results = []

    for model_name, model in build_models().items():

        print("\n----------------------------------------")
        print("Training:", model_name)

        # Random evaluation
        random_pipeline = build_pipeline(model)

        random_pipeline.fit(
            X_train_random,
            y_train_random,
        )

        random_predictions = random_pipeline.predict(
            X_test_random
        )

        random_metrics = calculate_metrics(
            y_test_random,
            random_predictions,
        )

        # Locality-grouped evaluation
        group_pipeline = build_pipeline(model)

        group_pipeline.fit(
            X_train_group,
            y_train_group,
        )

        group_predictions = group_pipeline.predict(
            X_test_group
        )

        group_metrics = calculate_metrics(
            y_test_group,
            group_predictions,
        )

        results.append({
            "model": model_name,
            "random_split": random_metrics,
            "locality_grouped_split": group_metrics,
        })

        print("Random split metrics:")
        print(
            json.dumps(
                random_metrics,
                indent=4,
            )
        )

        print("Locality-grouped metrics:")
        print(
            json.dumps(
                group_metrics,
                indent=4,
            )
        )

    # --------------------------------------------------------
    # MODEL SELECTION
    # --------------------------------------------------------

    candidates = [
        result
        for result in results
        if result["model"] != "Median Baseline"
    ]

    best_result = min(
        candidates,
        key=lambda item: item["locality_grouped_split"]["mae"],
    )

    best_model_name = best_result["model"]

    print("\n========== MODEL SELECTION ==========")
    print("Selected model:", best_model_name)
    print(
        "Grouped MAE:",
        round(
            best_result["locality_grouped_split"]["mae"],
            2,
        ),
    )

    # --------------------------------------------------------
    # REFIT ON COMPLETE DATASET
    # --------------------------------------------------------

    print("\nRefitting selected model on all records...")

    final_model = build_pipeline(
        build_models()[best_model_name]
    )

    final_model.fit(X, y)

    # --------------------------------------------------------
    # SAVE MODEL
    # --------------------------------------------------------

    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S"
    )

    output_dir = (
        MODEL_ROOT
        / f"nobroker_rent_model_{timestamp}"
    )

    output_dir.mkdir(
        parents=True,
        exist_ok=False,
    )

    model_file = output_dir / "rent_model.joblib"
    metrics_file = output_dir / "metrics.json"
    metadata_file = output_dir / "metadata.json"

    joblib.dump(
        final_model,
        model_file,
    )

    # --------------------------------------------------------
    # METRICS REPORT
    # --------------------------------------------------------

    metrics_report = {
        "dataset": str(DATA_FILE.relative_to(ROOT)),
        "records": int(len(df)),
        "features": FEATURES,
        "target": TARGET,
        "random_split": {
            "training_records": int(len(X_train_random)),
            "testing_records": int(len(X_test_random)),
        },
        "locality_grouped_split": {
            "training_records": int(len(X_train_group)),
            "testing_records": int(len(X_test_group)),
            "training_localities": len(train_localities),
            "testing_localities": len(test_localities),
            "locality_overlap": 0,
        },
        "model_results": results,
        "selected_model": best_model_name,
        "selection_criterion": "Lowest locality-grouped MAE",
        "limitations": [
            "Source dataset is historical and undated.",
            "Locality-grouped evaluation tests unseen localities.",
            "BHK4 and BHK4PLUS have relatively few records.",
            "Metrics represent one held-out split.",
            "Model predictions are estimates, not guaranteed market values.",
        ],
    }

    with open(
        metrics_file,
        "w",
        encoding="utf-8",
    ) as file:

        json.dump(
            metrics_report,
            file,
            indent=4,
        )

    # --------------------------------------------------------
    # MODEL METADATA
    # --------------------------------------------------------

    metadata = {
        "model_name": best_model_name,
        "model_file": model_file.name,
        "target": TARGET,
        "currency": "INR",
        "rent_period": "monthly",
        "features": FEATURES,
        "training_records": int(len(df)),
        "unique_localities": int(groups.nunique()),
        "training_timestamp": timestamp,
        "dataset_file": str(DATA_FILE.relative_to(ROOT)),
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "pandas_version": pd.__version__,
        "training_scope": "Hyderabad and surrounding rental region",
        "data_caveat": (
            "Historical, undated rental listings; "
            "not real-time market data."
        ),
    }

    with open(
        metadata_file,
        "w",
        encoding="utf-8",
    ) as file:

        json.dump(
            metadata,
            file,
            indent=4,
        )

    # --------------------------------------------------------
    # SUMMARY
    # --------------------------------------------------------

    print("\n========== TRAINING COMPLETED ==========")
    print("Selected model:", best_model_name)
    print("Model:", model_file)
    print("Metrics:", metrics_file)
    print("Metadata:", metadata_file)


if __name__ == "__main__":
    main()
