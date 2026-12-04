
import json
import math
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field


ML_ROOT = Path(__file__).resolve().parents[1]

MODEL_PATH = (
    ML_ROOT
    / "models"
    / "nobroker_rent_model_20261203_130047"
    / "rent_model.joblib"
)

LOCALITY_PATH = (
    ML_ROOT
    / "app"
    / "data"
    / "locality_coordinates.json"
)

GROUPED_MAE = 2682.9844891438393

FEATURES = [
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
    "type_bhk",
    "locality",
    "furnishingDesc",
    "parking",
]

model = None
localities = {}


class PredictionRequest(BaseModel):
    locality: str = Field(min_length=1, max_length=150)

    property_size: float = Field(gt=0, le=100000)
    bathroom: int = Field(ge=1, le=20)
    floor: float = Field(ge=0, le=200)

    property_age: int | None = Field(default=None, ge=0, le=200)

    bhk: Literal[
        "BHK1",
        "BHK2",
        "BHK3",
        "BHK4",
        "BHK4PLUS",
    ]

    furnishing: Literal[
        "Semi",
        "Unfurnished",
        "Full",
    ]

    parking: Literal[
        "BOTH",
        "TWO_WHEELER",
        "FOUR_WHEELER",
        "NONE",
    ]

    gym: bool = False
    lift: bool = False
    swimmingPool: bool = False


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model, localities

    if not MODEL_PATH.exists():
        raise RuntimeError(
            f"Trained model not found: {MODEL_PATH}"
        )

    if not LOCALITY_PATH.exists():
        raise RuntimeError(
            f"Locality file not found: {LOCALITY_PATH}"
        )

    model = joblib.load(MODEL_PATH)

    with LOCALITY_PATH.open("r", encoding="utf-8") as file:
        localities = json.load(file)

    print(f"Model loaded: {MODEL_PATH.name}")
    print(f"Supported localities: {len(localities)}")

    yield

    model = None


app = FastAPI(
    title="RentEase ML Rent Prediction API",
    description="Hyderabad rental price estimation using a trained Random Forest model.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    return {
        "status": "healthy" if model is not None else "not_ready",
        "model": "Random Forest",
        "supported_localities": len(localities),
    }


@app.get("/localities")
def get_localities():
    return {
        "count": len(localities),
        "localities": sorted(localities.keys()),
    }


@app.post("/predict")
def predict_rent(payload: PredictionRequest):
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Prediction model is not loaded.",
        )

    locality = payload.locality.strip()

    if locality not in localities:
        raise HTTPException(
            status_code=400,
            detail="Unsupported locality. Select a locality from the supported list.",
        )

    coordinates = localities[locality]

    age_unknown = payload.property_age is None
    property_age = (
        float("nan")
        if age_unknown
        else float(payload.property_age)
    )

    features = {
        "property_size": payload.property_size,
        "bathroom": payload.bathroom,
        "latitude": coordinates["latitude"],
        "longitude": coordinates["longitude"],
        "floor": payload.floor,
        "property_age": property_age,
        "property_age_unknown": int(age_unknown),
        "gym": int(payload.gym),
        "lift": int(payload.lift),
        "swimmingPool": int(payload.swimmingPool),
        "type_bhk": payload.bhk,
        "locality": locality,
        "furnishingDesc": payload.furnishing,
        "parking": payload.parking,
    }

    input_df = pd.DataFrame(
        [[features[column] for column in FEATURES]],
        columns=FEATURES,
    )

    try:
        prediction = float(model.predict(input_df)[0])
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {str(exc)}",
        )

    if not math.isfinite(prediction) or prediction <= 0:
        raise HTTPException(
            status_code=500,
            detail="Model returned an invalid rent estimate.",
        )

    prediction = round(prediction)

    return {
        "predicted_rent": prediction,
        "low": max(0, round(prediction - GROUPED_MAE)),
        "high": round(prediction + GROUPED_MAE),
        "currency": "INR",
        "period": "monthly",
        "model": "Random Forest",
        "typical_absolute_error": round(GROUPED_MAE),
        "range_note": (
            "Indicative range based on held-out locality-grouped MAE; "
            "not a confidence interval or guaranteed market range."
        ),
        "locality": locality,
        "coordinate_method": "Training-data locality median",
    }
