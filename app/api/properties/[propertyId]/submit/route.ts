import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/authorization";
import prisma from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    propertyId: string;
  }>;
};

const TRUST_SCORE_THRESHOLD = 75;
const MIN_IMAGES_REQUIRED = 5;

export async function POST(
  _request: Request,
  context: RouteContext,
) {
  try {
    // 1. Authenticate landlord
    const { user, error } = await requireRole(["LANDLORD"]);

    if (error === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (error === "FORBIDDEN" || !user) {
      return NextResponse.json(
        { error: "Only landlords can submit properties." },
        { status: 403 },
      );
    }

    // 2. Get property ID
    const { propertyId } = await context.params;

    // 3. Verify property ownership and retrieve latest assessment
    const property = await prisma.property.findFirst({
      where: {
        id: propertyId,
        ownerId: user.id,
      },
      include: {
        assessments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found." },
        { status: 404 },
      );
    }

    // 4. Only DRAFT properties can be submitted
    if (property.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only draft properties can be submitted." },
        { status: 409 },
      );
    }

    // 5. Check whether an assessment exists
    const latestAssessment = property.assessments[0];

    if (!latestAssessment) {
      return NextResponse.json(
        {
          error: "Complete the Trust Score assessment before submitting.",
        },
        { status: 400 },
      );
    }

    // 6. Reject outdated assessments
    if (
      latestAssessment.propertyUpdatedAt.getTime() !==
      property.updatedAt.getTime()
    ) {
      return NextResponse.json(
        {
          error:
            "Your property has changed since its last assessment. Reassess it before submitting.",
        },
        { status: 409 },
      );
    }

    // 7. Enforce minimum Trust Score
    if (latestAssessment.trustScore < TRUST_SCORE_THRESHOLD) {
      return NextResponse.json(
        {
          error: `Your Trust Score must be at least ${TRUST_SCORE_THRESHOLD}/100 to submit.`,
          trustScore: latestAssessment.trustScore,
          threshold: TRUST_SCORE_THRESHOLD,
        },
        { status: 403 },
      );
    }

    // 8. Verify image count and submit atomically
    const result = await prisma.$transaction(async (tx) => {
      // Lock the property row to prevent concurrent image changes
      // or property status changes during submission.
      const lockedProperties = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "Property"
        WHERE "id" = ${property.id}
          AND "ownerId" = ${user.id}
          AND "status" = 'DRAFT'
          AND "updatedAt" = ${property.updatedAt}
        FOR UPDATE
      `;

      if (lockedProperties.length !== 1) {
        return {
          success: false as const,
          reason: "PROPERTY_CHANGED",
        };
      }

      // Enforce minimum 5 property images
      const currentImageCount = await tx.propertyImage.count({
        where: {
          propertyId: property.id,
        },
      });

      if (currentImageCount < MIN_IMAGES_REQUIRED) {
        return {
          success: false as const,
          reason: "INSUFFICIENT_IMAGES",
        };
      }

      // Submit property for Admin review, without publishing it
      await tx.property.update({
        where: {
          id: property.id,
        },
        data: {
          status: "SUBMITTED",

          // Preserve assessment freshness during the status transition.
          updatedAt: property.updatedAt,
        },
      });

      return {
        success: true as const,
      };
    });

    if (!result.success) {
      if (result.reason === "INSUFFICIENT_IMAGES") {
        return NextResponse.json(
          {
            error: `Please upload at least ${MIN_IMAGES_REQUIRED} property images before submitting.`,
          },
          { status: 400 },
        );
      }

      return NextResponse.json(
        {
          error:
            "The property changed during submission. Please reassess and try again.",
        },
        { status: 409 },
      );
    }

    // 9. Return successful submission result
    return NextResponse.json({
      message: "Property submitted successfully for Admin review.",
      property: {
        id: property.id,
        status: "SUBMITTED",
      },
      assessment: {
        trustScore: latestAssessment.trustScore,
        threshold: TRUST_SCORE_THRESHOLD,
        listedRentOutsideRange:
          latestAssessment.listedRentOutsideRange,
        requiresAdminPriceReview:
          latestAssessment.listedRentOutsideRange,
      },
    });
  } catch (error) {
    console.error("Property submission error:", error);

    return NextResponse.json(
      { error: "Unable to submit property." },
      { status: 500 },
    );
  }
}