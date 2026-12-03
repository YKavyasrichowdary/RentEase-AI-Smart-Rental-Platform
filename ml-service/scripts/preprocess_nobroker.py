
from pathlib import Path
from datetime import datetime
from collections import Counter

import pandas as pd

# ============================================================
# PATHS AND CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent

RAW_FILE = BASE_DIR / "data" / "raw" / "hyd_v2_historical.csv"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

APARTMENT_TYPES = {
    "BHK1",
    "BHK2",
    "BHK3",
    "BHK4",
    "BHK4PLUS",
}

# Approximate Hyderabad bounding box.
# This is a review rule, NOT proof that a property is outside Hyderabad.
LAT_MIN, LAT_MAX = 16.9, 17.8
LON_MIN, LON_MAX = 78.0, 78.9

# Previously identified records requiring manual verification.
KNOWN_LOCATION_CONFLICT_IDS = {
    "8a9fb482767effcf01767f70d0d62bee"
}

KNOWN_ADDRESS_RENT_ANOMALY_IDS = {
    "8a9f9a8277724d79017772e80f2c4ca9"
}

# ============================================================
# VALIDATE INPUT
# ============================================================

if not RAW_FILE.exists():
    raise FileNotFoundError(
        f"Raw dataset not found: {RAW_FILE}"
    )

PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

df_raw = pd.read_csv(
    RAW_FILE,
    dtype={"id": "string"}
)

required_columns = {
    "id",
    "type_bhk",
    "rent_amount",
    "property_size",
}

missing_columns = required_columns - set(df_raw.columns)

if missing_columns:
    raise ValueError(
        f"Required columns missing from dataset: "
        f"{sorted(missing_columns)}"
    )

if df_raw["id"].isna().any():
    raise ValueError(
        "Dataset contains missing listing IDs. "
        "Resolve these before deduplication."
    )

print("=" * 65)
print("NOBROKER HYDERABAD DATA PREPROCESSING + QUALITY AUDIT")
print("=" * 65)

raw_count = len(df_raw)

# ============================================================
# STEP 1: DEDUPLICATION
# ============================================================

df = df_raw.drop_duplicates(
    subset="id",
    keep="first"
).copy()

duplicates_removed = raw_count - len(df)

print(f"Raw records:             {raw_count:,}")
print(f"After deduplication:     {len(df):,}")
print(f"Duplicate rows removed:  {duplicates_removed:,}")

# ============================================================
# STEP 2: NORMALIZE AND VALIDATE CORE FIELDS
# ============================================================

df["_type_bhk_norm"] = (
    df["type_bhk"]
    .fillna("")
    .astype(str)
    .str.strip()
    .str.upper()
)

df["_rent_numeric"] = pd.to_numeric(
    df["rent_amount"],
    errors="coerce"
)

df["_area_numeric"] = pd.to_numeric(
    df["property_size"],
    errors="coerce"
)

apartment_mask = df["_type_bhk_norm"].isin(
    APARTMENT_TYPES
)

valid_rent_mask = (
    df["_rent_numeric"].notna()
    & (df["_rent_numeric"] > 0)
)

valid_area_mask = (
    df["_area_numeric"].notna()
    & (df["_area_numeric"] > 0)
)

eligible_mask = (
    apartment_mask
    & valid_rent_mask
    & valid_area_mask
)

# ============================================================
# STEP 3: SEPARATE HARD EXCLUSIONS
# ============================================================

df["_hard_exclusion_reasons"] = ""

def add_hard_reason(mask, reason):
    current = df.loc[
        mask,
        "_hard_exclusion_reasons"
    ]

    df.loc[
        mask,
        "_hard_exclusion_reasons"
    ] = current.apply(
        lambda value: (
            f"{value}; {reason}" if value else reason
        )
    )

add_hard_reason(
    ~apartment_mask,
    "not_supported_apartment_bhk_category"
)

add_hard_reason(
    ~valid_rent_mask,
    "missing_or_nonpositive_rent"
)

add_hard_reason(
    ~valid_area_mask,
    "missing_or_nonpositive_property_area"
)

hard_excluded = df.loc[
    ~eligible_mask
].copy()

hard_excluded = hard_excluded.rename(
    columns={
        "_hard_exclusion_reasons": "hard_exclusion_reasons"
    }
)

candidates = df.loc[
    eligible_mask
].copy()

# ============================================================
# STEP 4: DERIVED DIAGNOSTIC FIELDS
# ============================================================

# Diagnostic only.
# NEVER use rent_per_sqft as a model predictor because
# it is calculated using the target variable (rent).

candidates["rent_per_sqft"] = (
    candidates["_rent_numeric"]
    / candidates["_area_numeric"]
)

# Parse the existing "latitude,longitude" field.

if "location" in candidates.columns:

    coordinates = (
        candidates["location"]
        .fillna("")
        .astype(str)
        .str.split(",", n=1, expand=True)
    )

    candidates["latitude"] = pd.to_numeric(
        coordinates[0],
        errors="coerce"
    )

    if coordinates.shape[1] > 1:
        candidates["longitude"] = pd.to_numeric(
            coordinates[1],
            errors="coerce"
        )
    else:
        candidates["longitude"] = float("nan")

else:
    candidates["latitude"] = float("nan")
    candidates["longitude"] = float("nan")

# ============================================================
# STEP 5: REVIEW FLAGS
# ============================================================

# Review flags identify records that deserve investigation.
# They do NOT automatically exclude records from training.

candidates["review_reasons"] = ""

review_flags = {}

def add_review_flag(name, mask):

    mask = mask.fillna(False).astype(bool)

    review_flags[name] = mask

    candidates.loc[
        mask,
        "review_reasons"
    ] = (
        candidates.loc[
            mask,
            "review_reasons"
        ].apply(
            lambda value: (
                f"{value}; {name}" if value else name
            )
        )
    )

# Small property area: distinguish very small records from compact units.
# These are screening flags, not proof that a listing is false.

add_review_flag(
    "property_area_below_200_sqft",
    candidates["_area_numeric"] < 200
)

add_review_flag(
    "property_area_200_to_299_sqft",
    (candidates["_area_numeric"] >= 200)
    & (candidates["_area_numeric"] < 300)
)

# Unusually low rent per square foot

add_review_flag(
    "rent_per_sqft_below_3",
    candidates["rent_per_sqft"] < 3
)

# Unusually high rent per square foot

add_review_flag(
    "rent_per_sqft_above_100",
    candidates["rent_per_sqft"] > 100
)

# Exceptionally low rent values identified during dataset inspection.
# Hold for verification; do not assume they are genuine market rents.
add_review_flag(
    "rent_at_or_below_2000",
    candidates["_rent_numeric"] <= 2000
)

# Very large property area

add_review_flag(
    "property_area_above_4000_sqft",
    candidates["_area_numeric"] > 4000
)

add_review_flag(
    "property_area_above_4000_and_rent_below_20000",
    (candidates["_area_numeric"] > 4000)
    & (candidates["_rent_numeric"] < 20000)
)

# Missing locality

if "locality" in candidates.columns:

    missing_locality = (
        candidates["locality"].isna()
        | candidates["locality"]
        .astype(str)
        .str.strip()
        .eq("")
    )

else:

    missing_locality = pd.Series(
        True,
        index=candidates.index
    )

add_review_flag(
    "missing_locality",
    missing_locality
)

# Unusually high bathroom count

if "bathroom" in candidates.columns:

    bathroom_numeric = pd.to_numeric(
        candidates["bathroom"],
        errors="coerce"
    )

    add_review_flag(
        "bathroom_count_above_8",
        bathroom_numeric > 8
    )

# Missing or invalid coordinates

coordinate_missing = (
    candidates["latitude"].isna()
    | candidates["longitude"].isna()
)

add_review_flag(
    "missing_or_invalid_coordinates",
    coordinate_missing
)

# Coordinates outside approximate Hyderabad bounding box

coordinates_outside_bbox = (
    candidates["latitude"].notna()
    & candidates["longitude"].notna()
    & (
        (candidates["latitude"] < LAT_MIN)
        | (candidates["latitude"] > LAT_MAX)
        | (candidates["longitude"] < LON_MIN)
        | (candidates["longitude"] > LON_MAX)
    )
)

add_review_flag(
    "coordinates_outside_approx_hyderabad_bbox",
    coordinates_outside_bbox
)

# Previously identified locality/address/coordinate conflict

add_review_flag(
    "known_locality_address_coordinate_conflict",
    candidates["id"].isin(
        KNOWN_LOCATION_CONFLICT_IDS
    )
)

# Previously identified suspicious address and rent

add_review_flag(
    "known_suspicious_address_and_rent",
    candidates["id"].isin(
        KNOWN_ADDRESS_RENT_ANOMALY_IDS
    )
)

# ============================================================
# STEP 5B: CRITICAL TRAINING BLOCKS
# ============================================================

# Review warnings and training blocks are different.
#
# A review warning means investigate the record.
# A training block means do not use the record until verified.

candidates["training_block_reasons"] = ""

def add_training_block(name, mask):

    mask = mask.fillna(False).astype(bool)

    candidates.loc[
        mask,
        "training_block_reasons"
    ] = (
        candidates.loc[
            mask,
            "training_block_reasons"
        ].apply(
            lambda value: (
                f"{value}; {name}" if value else name
            )
        )
    )

# Dataset-specific screening thresholds based on manual anomaly review.
# These blocks are temporary: records remain in audit outputs and can be
# restored after source-level verification. They are not deleted.

add_training_block(
    "rent_at_or_below_2000_pending_verification",
    candidates["_rent_numeric"] <= 2000
)

add_training_block(
    "property_area_below_200_sqft_pending_verification",
    candidates["_area_numeric"] < 200
)

# Known locality/address/coordinate conflict

add_training_block(
    "known_locality_address_coordinate_conflict",
    candidates["id"].isin(
        KNOWN_LOCATION_CONFLICT_IDS
    )
)

# Known suspicious address and rent combination

add_training_block(
    "known_suspicious_address_and_rent",
    candidates["id"].isin(
        KNOWN_ADDRESS_RENT_ANOMALY_IDS
    )
)

# Final training-block status

candidates["training_blocked"] = (
    candidates["training_block_reasons"].ne("")
)

# ============================================================
# STEP 6: BUILD OUTPUT GROUPS
# ============================================================

candidates["review_required"] = (
    candidates["review_reasons"].ne("")
)

# All records with at least one review warning

review_required = candidates[
    candidates["review_required"]
].copy()

# Records excluded from training pending verification

training_blocked = candidates[
    candidates["training_blocked"]
].copy()

# Records without critical training blocks.
# These are NOT yet approved for actual model training.

training_eligible = candidates[
    ~candidates["training_blocked"]
].copy()

# ============================================================
# STEP 7: REMOVE INTERNAL HELPER COLUMNS
# ============================================================

internal_columns = [
    "_type_bhk_norm",
    "_rent_numeric",
    "_area_numeric",
]

for output_df in [
    candidates,
    review_required,
    training_blocked,
    training_eligible,
    hard_excluded,
]:

    output_df.drop(
        columns=internal_columns,
        errors="ignore",
        inplace=True
    )

# ============================================================
# STEP 8: CREATE A NEW OUTPUT DIRECTORY
# ============================================================

timestamp = datetime.now().strftime(
    "%Y%m%d_%H%M%S"
)

OUTPUT_DIR = (
    PROCESSED_DIR
    / f"nobroker_preprocessing_{timestamp}"
)

OUTPUT_DIR.mkdir(
    parents=True,
    exist_ok=False
)

# ============================================================
# STEP 9: SAVE OUTPUT FILES
# ============================================================

outputs = {

    # Full candidate-level quality audit, including review and block reasons.
    "hyd_v2_quality_audit.csv": candidates,

    "hyd_v2_deduplicated_audited.csv": df.drop(
        columns=[
            "_type_bhk_norm",
            "_rent_numeric",
            "_area_numeric",
            "_hard_exclusion_reasons",
        ],
        errors="ignore"
    ),

    "hyd_v2_model_candidates.csv": candidates,

    "hyd_v2_review_required.csv": review_required,

    "hyd_v2_training_blocked.csv": training_blocked,

    "hyd_v2_training_eligible_pending_validation.csv": (
        training_eligible
    ),

    "hyd_v2_hard_excluded.csv": hard_excluded,
}

for filename, output_df in outputs.items():

    output_df.to_csv(
        OUTPUT_DIR / filename,
        index=False
    )

# ============================================================
# STEP 10: GENERATE PREPROCESSING REPORT
# ============================================================

report_lines = [

    "NOBROKER HYDERABAD PREPROCESSING REPORT",
    "=" * 60,

    f"Input file: {RAW_FILE}",
    f"Output directory: {OUTPUT_DIR}",

    "",

    f"Raw records: {raw_count:,}",
    f"Deduplicated records: {len(df):,}",
    f"Duplicate rows removed: {duplicates_removed:,}",

    f"Apartment-category records: {int(apartment_mask.sum()):,}",

    f"Hard-excluded records: {len(hard_excluded):,}",

    f"Model candidates: {len(candidates):,}",

    f"Records requiring review: {len(review_required):,}",

    f"Records blocked from training: {len(training_blocked):,}",

    (
        "Training-eligible pending validation: "
        f"{len(training_eligible):,}"
    ),

    "",

    "REVIEW FLAG COUNTS",
    "-" * 60,
]

# Review flag counts

for flag_name, mask in review_flags.items():

    report_lines.append(
        f"{flag_name}: {int(mask.sum()):,}"
    )

# Training-block reason counts

block_counts = Counter(

    reason

    for reasons in candidates[
        "training_block_reasons"
    ].fillna("")

    for reason in reasons.split("; ")

    if reason
)

report_lines.extend([

    "",

    "TRAINING BLOCK REASON COUNTS",

    "-" * 60,

])

for reason, count in block_counts.items():

    report_lines.append(
        f"{reason}: {count:,}"
    )

# Important notes

report_lines.extend([

    "",

    "IMPORTANT NOTES",

    "-" * 60,

    "Model candidates include records that require review.",

    (
        "Review-required records are not automatically "
        "excluded from training."
    ),

    (
        "Training-blocked records are excluded "
        "pending verification."
    ),

    (
        "Training-eligible records still require "
        "feature and leakage validation."
    ),

    (
        "Rent at or below 2,000 and area below 200 sqft are "
        "temporary training blocks pending source verification."
    ),
    (
        "Area 200-299 sqft, area above 4,000 sqft, and "
        "large-area/low-rent combinations are review warnings."
    ),

    (
        "Review flags are screening rules, "
        "not proof of incorrect data."
    ),

    "The geographic bounding box is approximate.",

    (
        "rent_per_sqft is diagnostic and must not "
        "be a predictor feature."
    ),

    (
        "Original raw and existing processed files "
        "were not overwritten."
    ),

])

report_path = (
    OUTPUT_DIR
    / "hyd_v2_preprocessing_report.txt"
)

report_path.write_text(
    "\n".join(report_lines),
    encoding="utf-8"
)

# ============================================================
# STEP 11: PRINT SUMMARY
# ============================================================

print("\n" + "=" * 65)
print("PREPROCESSING COMPLETED")
print("=" * 65)

print(
    f"Hard-excluded records:       {len(hard_excluded):,}"
)

print(
    f"Model candidates:            {len(candidates):,}"
)

print(
    f"Records requiring review:    {len(review_required):,}"
)

print(
    f"Training-blocked:             {len(training_blocked):,}"
)

print(
    "Training-eligible pending validation: "
    f"{len(training_eligible):,}"
)

print("\nOUTPUT DIRECTORY:")
print(OUTPUT_DIR)

print("\nREVIEW FLAG COUNTS:")

for flag_name, mask in review_flags.items():

    print(
        f"{flag_name:<55} {int(mask.sum()):>6,}"
    )

print("\nTRAINING BLOCK REASON COUNTS:")

for reason, count in block_counts.items():

    print(
        f"{reason:<55} {count:>6,}"
    )

# ============================================================
# STEP 12: FINAL CONSISTENCY CHECKS
# ============================================================

assert len(candidates) == (
    len(training_blocked) + len(training_eligible)
), "Training group counts do not reconcile."

assert len(outputs["hyd_v2_quality_audit.csv"]) == len(candidates), (
    "Quality audit does not contain every model candidate."
)

assert len(candidates) == (
    len(df) - len(hard_excluded)
), "Candidate and hard-exclusion counts do not reconcile."

assert not training_eligible["training_blocked"].any(), (
    "Training-eligible file contains blocked records."
)

assert training_blocked["training_blocked"].all(), (
    "Training-blocked file contains unblocked records."
)

print("\nCONSISTENCY CHECKS: PASSED")

print("\nNo existing dataset files were overwritten.")