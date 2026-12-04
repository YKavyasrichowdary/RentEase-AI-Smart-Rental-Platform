
type RentEstimate = {
  low: number;
  mid: number;
  high: number;
  typicalAbsoluteError?: number;
};

type AssessmentInput = {
  title: string;
  description: string;
  city: string;
  type: string;
  locality: string;
  rent: number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  amenities: string[];
  imageCount: number;
  floor: number | null;
  propertyAge: number | null;
  parking: string;
localityRecognition: "RECOGNIZED" | "UNRECOGNIZED" | "UNAVAILABLE";
};

type AssessmentSignal = {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  status: "AVAILABLE" | "UNAVAILABLE";
  explanation: string;
  warnings: string[];
};

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function calculateCompleteness(property: AssessmentInput) {
  const checks = [
    { valid: property.title.trim().length >= 5, points: 15 },
    { valid: property.description.trim().length >= 100, points: 15 },
    { valid: property.locality.trim().length > 0, points: 15 },
    { valid: property.area >= 150, points: 15 },
    { valid: property.bedrooms >= 1, points: 10 },
    { valid: property.bathrooms >= 1, points: 10 },
    { valid: property.furnishing.trim().length > 0, points: 10 },
    { valid: property.rent > 0, points: 10 },
  ];

  return checks.reduce(
    (total, check) => total + (check.valid ? check.points : 0),
    0,
  );
}

function calculateConsistency(property: AssessmentInput) {
  const checks = [
    property.area >= 150 && property.area <= 100000,
    property.bedrooms >= 0 && property.bedrooms <= 20,
    property.bathrooms >= 1 && property.bathrooms <= 20,
    property.floor !== null &&
    property.floor >= 0 &&
    property.floor <= 200,
    property.propertyAge === null ||
    (property.propertyAge >= 0 && property.propertyAge <= 200),
    ["BOTH", "TWO_WHEELER", "FOUR_WHEELER", "NONE"].includes(
      property.parking,
    ),
    ["Unfurnished", "Semi-furnished", "Fully furnished"].includes(
      property.furnishing,
    ),
  ];

  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

function calculatePriceScore(
  listedRent: number,
  estimate: RentEstimate,
) {
  if (
    !Number.isFinite(listedRent) ||
    listedRent <= 0 ||
    !Number.isFinite(estimate.low) ||
    !Number.isFinite(estimate.high) ||
    estimate.high < estimate.low
  ) {
    return null;
  }

  if (listedRent >= estimate.low && listedRent <= estimate.high) {
    return 100;
  }

  const distance =
    listedRent < estimate.low
      ? estimate.low - listedRent
      : listedRent - estimate.high;

  const error = Math.max(
    estimate.typicalAbsoluteError ?? 2683,
    1,
  );

  return clamp(Math.round(100 - (distance / error) * 25));
}

export function calculatePropertyAssessment(
  property: AssessmentInput,
  estimate: RentEstimate | null,
) {
  const completeness = calculateCompleteness(property);
  const consistency = calculateConsistency(property);

  const photoCoverage = clamp(
    Math.round((property.imageCount / 5) * 100),
  );

const locationQuality =
  property.locality.trim().length === 0 ||
  property.localityRecognition === "UNAVAILABLE"
    ? null
    : property.localityRecognition === "RECOGNIZED"
      ? 100
      : 50;

  const priceScore = estimate
    ? calculatePriceScore(property.rent, estimate)
    : null;

  const signals: AssessmentSignal[] = [
    {
      key: "listing_completeness",
      label: "Listing completeness",
      weight: 25,
      score: completeness,
      status: "AVAILABLE",
      explanation:
        "Measures whether essential property details are provided.",
      warnings:
        property.description.trim().length < 100
          ? ["Description is shorter than 100 characters."]
          : [],
    },
    {
      key: "price_reasonableness",
      label: "Price reasonableness",
      weight: 25,
      score: priceScore,
      status: priceScore === null ? "UNAVAILABLE" : "AVAILABLE",
      explanation:
        priceScore === null
          ? "Rent comparison is unavailable because the ML estimate could not be obtained."
          : "Compares advertised rent with the Random Forest model's estimated rent range.",
      warnings:
        priceScore === null
          ? ["Manual price review is recommended."]
          : priceScore < 75
            ? ["Advertised rent is materially outside the model's estimated range."]
            : [],
    },
    {
      key: "listing_consistency",
      label: "Listing consistency",
      weight: 20,
      score: consistency,
      status: "AVAILABLE",
      explanation:
        "Checks whether the supplied property attributes fall within expected input ranges.",
      warnings: [],
    },
    {
      key: "photo_coverage",
      label: "Photo coverage",
      weight: 15,
      score: photoCoverage,
      status: "AVAILABLE",
      explanation:
        "Measures the number of uploaded property photos against the five-photo target. It does not verify photo authenticity.",
      warnings:
        property.imageCount < 5
          ? ["At least five photos are required for submission."]
          : [],
    },
    {
  key: "location_data_quality",
  label: "Location data quality",
  weight: 15,
  score: locationQuality,
  status: locationQuality === null ? "UNAVAILABLE" : "AVAILABLE",
  explanation:
    locationQuality === null
      ? "Locality recognition could not be checked because the locality service was unavailable."
      : property.localityRecognition === "RECOGNIZED"
        ? "The locality matches a locality recognized by the rental prediction model. This does not verify the physical address."
        : "The locality is not included in the rental prediction model's supported locality list.",
  warnings:
    locationQuality === null
      ? ["Verify the locality manually."]
      : property.localityRecognition === "UNRECOGNIZED"
        ? ["Locality recognition is limited; verify the address manually."]
        : [],
},
  ];

  const availableSignals = signals.filter(
    (signal) => signal.score !== null,
  );

  const availableWeight = availableSignals.reduce(
    (total, signal) => total + signal.weight,
    0,
  );

  const weightedScore = availableWeight > 0
    ? Math.round(
      availableSignals.reduce(
        (total, signal) =>
          total + (signal.score! * signal.weight) / availableWeight,
        0,
      ),
    )
    : 0;

  const listedRentOutsideRange = estimate
    ? property.rent < estimate.low || property.rent > estimate.high
    : null;

  return {
    trustScore: weightedScore,
    scoreStatus: priceScore === null ? "PROVISIONAL" : "COMPLETE",
    availableWeight,
    signals,
    estimate,
    listedRentOutsideRange,
    rentVerdict:
      priceScore === null
        ? "Price assessment unavailable"
        : listedRentOutsideRange
          ? "Outside estimated range"
          : "Within estimated range",
  };
}
