
import json
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd


# ============================================================
# 1. PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

INPUT = (
    ROOT
    / "ml-service"
    / "data"
    / "processed"
    / "nobroker_preprocessing_20261203_120518"
    / "hyd_v2_training_eligible_pending_validation.csv"
)

OUTPUT_ROOT = ROOT / "ml-service" / "data" / "processed"


# ============================================================
# 2. FEATURE DEFINITIONS
# ============================================================

NUMERIC_FEATURES = [
    "property_size",
    "bathroom",
    "latitude",
    "longitude",
    "floor",
    "property_age",
]

CATEGORICAL_FEATURES = [
    "type_bhk",
    "locality",
    "furnishingDesc",
    "parking",
]

BOOLEAN_FEATURES = [
    "gym",
    "lift",
    "swimmingPool",
]

ENGINEERED_FEATURES = [
    "property_age_unknown",
]

FEATURES = (
    NUMERIC_FEATURES
    + CATEGORICAL_FEATURES
    + ENGINEERED_FEATURES
    + BOOLEAN_FEATURES
)

TARGET = "rent_amount"

# Source columns do not include engineered features.
SOURCE_FEATURES = [
    col for col in FEATURES
    if col not in ENGINEERED_FEATURES
]


# ============================================================
# 3. MAIN
# ============================================================

def main():

    print("\n========== NOBROKER DATA PREPARATION ==========")

    # --------------------------------------------------------
    # STEP 1: Check input
    # --------------------------------------------------------

    if not INPUT.exists():
        raise FileNotFoundError(
            f"Input dataset not found:\n{INPUT}"
        )

    df = pd.read_csv(INPUT)

    original_count = len(df)

    print("Input file:", INPUT)
    print("Original records:", original_count)

    # --------------------------------------------------------
    # STEP 2: Validate source columns
    # --------------------------------------------------------

    required_columns = set(SOURCE_FEATURES + [TARGET])

    missing_columns = required_columns - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {sorted(missing_columns)}"
        )

    # --------------------------------------------------------
    # STEP 3: Select original source columns
    # --------------------------------------------------------

    data = df[SOURCE_FEATURES + [TARGET]].copy()

    # --------------------------------------------------------
    # STEP 4: Convert numeric columns
    # --------------------------------------------------------

    for col in NUMERIC_FEATURES + [TARGET]:

        data[col] = pd.to_numeric(
            data[col],
            errors="coerce"
        )

    # --------------------------------------------------------
    # STEP 5: Create property age indicator
    # --------------------------------------------------------

    data["property_age_unknown"] = (
        data["property_age"]
        .eq(-1)
        .astype("int8")
    )

    # Treat -1 as unknown, not as a real age.
    data.loc[
        data["property_age"].eq(-1),
        "property_age"
    ] = np.nan

    # --------------------------------------------------------
    # STEP 6: Normalize categorical columns
    # --------------------------------------------------------

    for col in CATEGORICAL_FEATURES:

        data[col] = (
            data[col]
            .astype("string")
            .str.strip()
            .replace("", pd.NA)
            .fillna("Unknown")
        )

    # --------------------------------------------------------
    # STEP 7: Convert boolean columns
    # --------------------------------------------------------

    boolean_mapping = {
        True: 1,
        False: 0,
        "True": 1,
        "False": 0,
        "true": 1,
        "false": 0,
        1: 1,
        0: 0,
    }

    for col in BOOLEAN_FEATURES:

        data[col] = data[col].map(boolean_mapping)

        if data[col].isna().any():
            raise ValueError(
                f"Unexpected or missing values in boolean column: {col}"
            )

        data[col] = data[col].astype("int8")

    # --------------------------------------------------------
    # STEP 8: Validate target
    # --------------------------------------------------------

    invalid_target = (
        data[TARGET].isna()
        | (data[TARGET] <= 0)
    )

    if invalid_target.any():
        raise ValueError(
            f"Found {invalid_target.sum()} invalid target records."
        )

    # --------------------------------------------------------
    # STEP 9: Validate property size
    # --------------------------------------------------------

    invalid_size = (
        data["property_size"].isna()
        | (data["property_size"] <= 0)
    )

    if invalid_size.any():
        raise ValueError(
            f"Found {invalid_size.sum()} invalid property sizes."
        )

    # --------------------------------------------------------
    # STEP 10: Validate coordinates
    # --------------------------------------------------------

    invalid_coordinates = (
        data["latitude"].isna()
        | data["longitude"].isna()
    )

    if invalid_coordinates.any():
        raise ValueError(
            f"Found {invalid_coordinates.sum()} records "
            "with missing coordinates."
        )

    # --------------------------------------------------------
    # STEP 11: Arrange final columns
    # --------------------------------------------------------

    expected_columns = FEATURES + [TARGET]

    data = data[expected_columns].copy()

    if list(data.columns) != expected_columns:
        raise ValueError(
            "Final column structure does not match expected features."
        )

    # --------------------------------------------------------
    # STEP 12: Verify record count
    # --------------------------------------------------------

    if len(data) != original_count:
        raise ValueError(
            "Unexpected row count change during preparation."
        )

    # --------------------------------------------------------
    # STEP 13: Create unique output directory
    # --------------------------------------------------------

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    output_dir = (
        OUTPUT_ROOT
        / f"nobroker_model_ready_{timestamp}"
    )

    output_dir.mkdir(
        parents=True,
        exist_ok=False
    )

    output_file = (
        output_dir / "hyd_v2_model_ready.csv"
    )

    report_file = (
        output_dir / "preparation_report.json"
    )

    # --------------------------------------------------------
    # STEP 14: Save prepared CSV
    # --------------------------------------------------------

    data.to_csv(
        output_file,
        index=False
    )

    # --------------------------------------------------------
    # STEP 15: Generate report
    # --------------------------------------------------------

    report = {
        "source_file": str(INPUT),
        "output_file": str(output_file),

        "original_rows": original_count,
        "prepared_rows": len(data),

        "feature_count": len(FEATURES),
        "features": FEATURES,
        "target": TARGET,

        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "boolean_features": BOOLEAN_FEATURES,
        "engineered_features": ENGINEERED_FEATURES,

        "missing_values": (
            data.isna()
            .sum()
            .to_dict()
        ),

        "property_age_unknown_count": int(
            data["property_age_unknown"].sum()
        ),

        "bhk_distribution": (
            data["type_bhk"]
            .value_counts()
            .to_dict()
        ),

        "furnishing_distribution": (
            data["furnishingDesc"]
            .value_counts()
            .to_dict()
        ),

        "target_statistics": (
            data[TARGET]
            .describe()
            .to_dict()
        ),

        "preprocessing_notes": [
            "Property age -1 converted to missing.",
            "Property age unknown indicator created.",
            "Missing categorical values represented as Unknown.",
            "Boolean features converted to 0 and 1.",
            "No rows removed.",
            "No imputation performed.",
            "No scaling performed.",
            "No categorical encoding performed.",
            "No train-test split performed."
        ],

        "validation_status": (
            "Prepared dataset; independent validation "
            "and model-readiness checks still required."
        )
    }

    with open(
        report_file,
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(
            report,
            file,
            indent=4,
            default=str
        )

    # --------------------------------------------------------
    # STEP 16: Display summary
    # --------------------------------------------------------

    print("\n========== PREPARATION SUMMARY ==========")

    print("Original records:", original_count)
    print("Prepared records:", len(data))
    print("Feature count:", len(FEATURES))
    print("Target:", TARGET)

    print("\nMissing values:")
    print(data.isna().sum().to_string())

    print("\nBHK distribution:")
    print(data["type_bhk"].value_counts().to_string())

    print("\nFurnishing distribution:")
    print(
        data["furnishingDesc"]
        .value_counts()
        .to_string()
    )

    print(
        "\nProperty age marked unknown:",
        report["property_age_unknown_count"]
    )

    print("\nTarget statistics:")
    print(data[TARGET].describe().to_string())

    print("\nSaved dataset:")
    print(output_file)

    print("\nSaved report:")
    print(report_file)

    print("\nPreparation completed successfully.")


# ============================================================
# 4. ENTRY POINT
# ============================================================

if __name__ == "__main__":
    main()
