
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";

export const runtime = "nodejs";

type AssessmentSignal = {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  status: "AVAILABLE" | "UNAVAILABLE";
  explanation: string;
  warnings: string[];
};

const EXPECTED_SIGNAL_KEYS = [
  "listing_completeness",
  "price_reasonableness",
  "listing_consistency",
  "photo_coverage",
  "location_data_quality",
];

function parseSignals(value: unknown): AssessmentSignal[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((signal): signal is AssessmentSignal => {
    if (!signal || typeof signal !== "object") {
      return false;
    }

    const item = signal as Record<string, unknown>;

    return (
      typeof item.key === "string" &&
      typeof item.label === "string" &&
      typeof item.weight === "number" &&
      (typeof item.score === "number" || item.score === null) &&
      (item.status === "AVAILABLE" ||
        item.status === "UNAVAILABLE") &&
      typeof item.explanation === "string" &&
      Array.isArray(item.warnings) &&
      item.warnings.every(
        (warning: unknown) => typeof warning === "string",
      )
    );
  });
}

function hasExpectedSignals(signals: AssessmentSignal[]) {
  const keys = new Set(signals.map((signal) => signal.key));

  return (
    signals.length === EXPECTED_SIGNAL_KEYS.length &&
    EXPECTED_SIGNAL_KEYS.every((key) => keys.has(key))
  );
}

export async function GET() {
  try {
    const { user, error } = await requireRole(["ADMIN"]);

if (error === "UNAUTHORIZED") {
  return NextResponse.json(
    { error: "Authentication required." },
    { status: 401 },
  );
}

if (error === "FORBIDDEN" || !user) {
  return NextResponse.json(
    { error: "Admin access required." },
    { status: 403 },
  );
}

    const properties = await prisma.property.findMany({
      where: {
        assessments: {
          some: {},
        },
      },
      select: {
        id: true,
        title: true,
        city: true,
        locality: true,
        rent: true,
        status: true,
        updatedAt: true,

        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        assessments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
          select: {
            id: true,
            trustScore: true,
            signals: true,
            estimatedRentLow: true,
            estimatedRentMid: true,
            estimatedRentHigh: true,
            listedRentOutsideRange: true,
            propertyUpdatedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    const records = properties.flatMap((property) => {
      const assessment = property.assessments[0];

      if (!assessment) {
        return [];
      }

      const signals = parseSignals(assessment.signals);

      const availableWeight = signals.reduce(
        (total, signal) =>
          signal.score !== null &&
          signal.status === "AVAILABLE"
            ? total + signal.weight
            : total,
        0,
      );

      const isCurrent =
        assessment.propertyUpdatedAt.getTime() ===
        property.updatedAt.getTime();

      const hasValidSignalStructure =
        hasExpectedSignals(signals);

const priceSignal = signals.find(
  (signal) => signal.key === "price_reasonableness",
);

      const isProvisional =
        !priceSignal ||
        priceSignal.score === null ||
        priceSignal.status === "UNAVAILABLE";

      const requiresManualReview =
        !isCurrent ||
        !hasValidSignalStructure ||
        isProvisional ||
        assessment.listedRentOutsideRange;

      return [
        {
          property: {
            id: property.id,
            title: property.title,
            city: property.city,
            locality: property.locality,
            rent: Number(property.rent),
            status: property.status,
            updatedAt: property.updatedAt,
          },

          owner: property.owner,

          assessment: {
            id: assessment.id,
            reliabilityScore: assessment.trustScore,
            scoreStatus: isProvisional
              ? "PROVISIONAL"
              : "COMPLETE",
            availableWeight,
            signals,
            estimatedRent: {
              low:
                assessment.estimatedRentLow === null
                  ? null
                  : Number(assessment.estimatedRentLow),
              mid:
                assessment.estimatedRentMid === null
                  ? null
                  : Number(assessment.estimatedRentMid),
              high:
                assessment.estimatedRentHigh === null
                  ? null
                  : Number(assessment.estimatedRentHigh),
            },
            listedRentOutsideRange:
              assessment.listedRentOutsideRange,
            createdAt: assessment.createdAt,
            propertyUpdatedAt: assessment.propertyUpdatedAt,
            isCurrent,
            hasValidSignalStructure,
            requiresManualReview,
          },
        },
      ];
    });

    // Only current assessments with all five expected signals
    // and at least one available signal weight contribute to the average.
    const validCurrentRecords = records.filter(
      (record) =>
        record.assessment.isCurrent &&
        record.assessment.hasValidSignalStructure &&
        record.assessment.availableWeight > 0,
    );

    const averageScore =
      validCurrentRecords.length > 0
        ? Math.round(
            validCurrentRecords.reduce(
              (sum, record) =>
                sum + record.assessment.reliabilityScore,
              0,
            ) / validCurrentRecords.length,
          )
        : 0;

    const provisionalCount = records.filter(
      (record) =>
        record.assessment.isCurrent &&
        record.assessment.scoreStatus === "PROVISIONAL",
    ).length;

    const manualReviewCount = records.filter(
      (record) =>
        record.assessment.requiresManualReview,
    ).length;

    const staleCount = records.filter(
      (record) => !record.assessment.isCurrent,
    ).length;

    const legacyCount = records.filter(
      (record) =>
        !record.assessment.hasValidSignalStructure,
    ).length;

    return NextResponse.json({
      success: true,

      summary: {
        total: records.length,
        averageScore,
        provisionalCount,
        manualReviewCount,
        staleCount,
        legacyCount,
        validCurrentCount: validCurrentRecords.length,
      },

      records,
    });
  } catch (error) {
    console.error(
      "Admin trust assessment API error:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch listing reliability assessments.",
      },
      { status: 500 },
    );
  }
}
