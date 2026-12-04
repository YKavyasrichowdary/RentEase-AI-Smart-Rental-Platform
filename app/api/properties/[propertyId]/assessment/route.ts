
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/authorization";
import prisma from "@/lib/prisma";
import { calculatePropertyAssessment } from "@/lib/properties/assessment";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    propertyId: string;
  }>;
};

type LocalityResponse = {
  localities?: string[];
};

type RentPredictionResponse = {
  predicted_rent: number;
  low: number;
  high: number;
  typical_absolute_error?: number;
  model?: string;
};

type LocalityRecognition =
  | "RECOGNIZED"
  | "UNRECOGNIZED"
  | "UNAVAILABLE";

type MlAssessmentResult = {
  localityRecognition: LocalityRecognition;
  estimate: {
    low: number;
    mid: number;
    high: number;
    typicalAbsoluteError?: number;
  } | null;
};

function mapBhk(bedrooms: number): string | null {
  if (bedrooms === 1) return "BHK1";
  if (bedrooms === 2) return "BHK2";
  if (bedrooms === 3) return "BHK3";
  if (bedrooms === 4) return "BHK4";
  if (bedrooms >= 5) return "BHK4PLUS";
  return null;
}

function mapFurnishing(value: string): string | null {
  const mapping: Record<string, string> = {
    "Unfurnished": "Unfurnished",
    "Semi-furnished": "Semi",
    "Fully furnished": "Full",
  };

  return mapping[value] ?? null;
}

async function getMlPrediction(property: {
  locality: string;
  area: number;
  bathrooms: number;
  floor: number | null;
  propertyAge: number | null;
  bedrooms: number;
  furnishing: string;
  parking: string | null;
  amenities: string[];
}): Promise<MlAssessmentResult> {
 const mlApiUrl = (
  process.env.ML_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const headers = {
  "Content-Type": "application/json",
};

  let supportedLocalities: string[];

  // First, independently check whether the locality is recognized.
  try {
    const localityResponse = await fetch(
      `${mlApiUrl}/localities`,
      {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!localityResponse.ok) {
      return {
        localityRecognition: "UNAVAILABLE",
        estimate: null,
      };
    }

    const localityData =
      (await localityResponse.json()) as LocalityResponse;

    supportedLocalities = localityData.localities ?? [];
  } catch (error) {
    console.error("Locality recognition unavailable:", error);

    return {
      localityRecognition: "UNAVAILABLE",
      estimate: null,
    };
  }

  const isRecognized = supportedLocalities.includes(
    property.locality.trim(),
  );

  if (!isRecognized) {
    return {
      localityRecognition: "UNRECOGNIZED",
      estimate: null,
    };
  }

  // The locality is recognized, even if prediction cannot proceed.
  const recognizedResult: MlAssessmentResult = {
    localityRecognition: "RECOGNIZED",
    estimate: null,
  };

  const bhk = mapBhk(property.bedrooms);
  const furnishing = mapFurnishing(property.furnishing);

  if (
    !bhk ||
    !furnishing ||
    !property.parking ||
    property.floor === null ||
    property.area < 150 ||
    property.bathrooms < 1
  ) {
    return recognizedResult;
  }

  // Then independently attempt the rent prediction.
  try {
    const predictionResponse = await fetch(
      `${mlApiUrl}/predict`,
      {
        method: "POST",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(35000),
        body: JSON.stringify({
          locality: property.locality.trim(),
          property_size: property.area,
          bathroom: property.bathrooms,
          floor: property.floor,
          property_age: property.propertyAge,
          bhk,
          furnishing,
          parking: property.parking,
          gym: property.amenities.includes("Gym"),
          lift: property.amenities.includes("Lift"),
          swimmingPool: false,
        }),
      },
    );

    if (!predictionResponse.ok) {
      return recognizedResult;
    }

    const data =
      (await predictionResponse.json()) as RentPredictionResponse;

    if (
      !Number.isFinite(data.low) ||
      !Number.isFinite(data.predicted_rent) ||
      !Number.isFinite(data.high) ||
      data.high < data.low
    ) {
      return recognizedResult;
    }

    return {
      localityRecognition: "RECOGNIZED",
      estimate: {
        low: data.low,
        mid: data.predicted_rent,
        high: data.high,
        typicalAbsoluteError: data.typical_absolute_error,
      },
    };
  } catch (error) {
    console.error("ML assessment prediction unavailable:", error);
    return recognizedResult;
  }
}

export async function POST(
  _request: Request,
  context: RouteContext,
) {
  try {
    const { user, error } = await requireRole(["LANDLORD"]);

    if (error === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (error === "FORBIDDEN" || !user) {
      return NextResponse.json(
        { error: "Only landlords can assess properties." },
        { status: 403 },
      );
    }

    const { propertyId } = await context.params;

    const property = await prisma.property.findFirst({
      where: {
        id: propertyId,
        ownerId: user.id,
      },
      include: {
        images: true,
      },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found." },
        { status: 404 },
      );
    }

    if (property.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only draft properties can be assessed." },
        { status: 409 },
      );
    }

   const mlResult = await getMlPrediction({
      locality: property.locality,
      area: property.area,
      bathrooms: property.bathrooms,
      floor: property.floor,
      propertyAge: property.propertyAge,
      bedrooms: property.bedrooms,
      furnishing: property.furnishing,
      parking: property.parking,
      amenities: property.amenities,
    });

    const assessment = calculatePropertyAssessment(
      {
        title: property.title,
        description: property.description,
        city: property.city,
        type: property.type,
        locality: property.locality,
        rent: Number(property.rent),
        area: property.area,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        furnishing: property.furnishing,
        amenities: property.amenities,
        imageCount: property.images.length,
        floor: property.floor,
        propertyAge: property.propertyAge,
        parking: property.parking ?? "NONE",
        localityRecognition: mlResult.localityRecognition,
      },
      mlResult.estimate,
    );


const savedAssessment = await prisma.$transaction(async (tx) => {
  // Lock the property row while checking freshness and saving.
  await tx.$queryRaw`
    SELECT "id"
    FROM "Property"
    WHERE "id" = ${property.id}
      AND "ownerId" = ${user.id}
    FOR UPDATE
  `;

  // Read the latest property version after acquiring the lock.
  const currentProperty = await tx.property.findFirst({
    where: {
      id: property.id,
      ownerId: user.id,
    },
    select: {
      updatedAt: true,
      status: true,
    },
  });

  // Reject if the property changed while ML was processing.
  if (
    !currentProperty ||
    currentProperty.status !== "DRAFT" ||
    currentProperty.updatedAt.getTime() !==
      property.updatedAt.getTime()
  ) {
    return null;
  }

  // Save only against the verified property version.
  return tx.propertyAssessment.create({
    data: {
      propertyId: property.id,
      propertyUpdatedAt: currentProperty.updatedAt,
      trustScore: assessment.trustScore,
      signals: assessment.signals,
      estimatedRentLow: assessment.estimate?.low ?? null,
      estimatedRentMid: assessment.estimate?.mid ?? null,
      estimatedRentHigh: assessment.estimate?.high ?? null,
      listedRentOutsideRange:
        assessment.listedRentOutsideRange ?? false,
    },
  });
});

if (!savedAssessment) {
  return NextResponse.json(
    {
      error:
        "Property details changed while assessment was running. Please assess the property again.",
    },
    { status: 409 },
  );
}


    return NextResponse.json({
      message: "Property assessment completed.",
      assessment: {
        id: savedAssessment.id,
        trustScore: assessment.trustScore,
        scoreStatus: assessment.scoreStatus,
        availableWeight: assessment.availableWeight,
        signals: assessment.signals,
        estimate: assessment.estimate,
        listedRentOutsideRange:
          assessment.listedRentOutsideRange,
        rentVerdict: assessment.rentVerdict,
        requiresManualReview:
          assessment.scoreStatus === "PROVISIONAL" ||
          assessment.listedRentOutsideRange === true,
      },
    });
  } catch (error) {
    console.error("Property assessment error:", error);

    return NextResponse.json(
      { error: "Unable to assess property." },
      { status: 500 },
    );
  }
}
