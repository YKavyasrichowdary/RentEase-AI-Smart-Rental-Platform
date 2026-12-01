
import { NextRequest, NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import {
  PropertyStatus,
  RentalRequestStatus,
  RentalUnitStatus,
  Role,
} from "@/lib/generated/prisma/client";

const MAX_RENTAL_REQUEST_ATTEMPTS = 5;

export async function POST(request: NextRequest) {
  try {
    const { user, error } = await requireRole([Role.TENANT]);

    if (error || !user) {
      return NextResponse.json(
        {
          error:
            error === "UNAUTHORIZED"
              ? "Authentication required."
              : "Only tenants can submit rental requests.",
        },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const requestBody = body as {
      propertyId?: unknown;
      rentalUnitId?: unknown;
      message?: unknown;
    };

    if (
      typeof requestBody.propertyId !== "string" ||
      !requestBody.propertyId.trim()
    ) {
      return NextResponse.json(
        { error: "A valid property ID is required." },
        { status: 400 },
      );
    }

    if (
      typeof requestBody.rentalUnitId !== "string" ||
      !requestBody.rentalUnitId.trim()
    ) {
      return NextResponse.json(
        { error: "A valid rental unit ID is required." },
        { status: 400 },
      );
    }

    if (
      requestBody.message !== undefined &&
      requestBody.message !== null &&
      typeof requestBody.message !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid request message." },
        { status: 400 },
      );
    }

    const propertyId = requestBody.propertyId.trim();
    const rentalUnitId = requestBody.rentalUnitId.trim();

    const message =
      typeof requestBody.message === "string"
        ? requestBody.message.trim()
        : null;

    if (message && message.length > 1000) {
      return NextResponse.json(
        { error: "Message cannot exceed 1000 characters." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const property = await tx.property.findUnique({
          where: { id: propertyId },
          select: {
            id: true,
            ownerId: true,
            status: true,
          },
        });

        if (!property) {
          return {
            error: "Property not found.",
            httpStatus: 404,
          };
        }

        if (property.ownerId === user.id) {
          return {
            error: "You cannot request your own property.",
            httpStatus: 403,
          };
        }

        if (property.status !== PropertyStatus.PUBLISHED) {
          return {
            error: "This property is not currently available for rental requests.",
            httpStatus: 409,
          };
        }

        // Verify that the selected unit belongs to this property.
        const rentalUnit = await tx.rentalUnit.findFirst({
          where: {
            id: rentalUnitId,
            propertyId,
          },
          select: {
            id: true,
            name: true,
            rent: true,
            status: true,
          },
        });

        if (!rentalUnit) {
          return {
            error: "The selected rental unit does not belong to this property.",
            httpStatus: 404,
          };
        }

        if (rentalUnit.status !== RentalUnitStatus.AVAILABLE) {
          return {
            error: "This room or rental unit is no longer available.",
            httpStatus: 409,
          };
        }

        // Prevent duplicate active requests for the same unit.
        const existingRequest = await tx.rentalRequest.findFirst({
          where: {
            tenantId: user.id,
            rentalUnitId,
            status: {
              in: [
                RentalRequestStatus.PENDING,
                RentalRequestStatus.ACCEPTED,
              ],
            },
          },
          select: {
            id: true,
          },
        });

        if (existingRequest) {
          return {
            error: "You already have an active request for this rental unit.",
            httpStatus: 409,
          };
        }

        // Count all attempts for this tenant and rental unit.
        // Rejected and cancelled requests also count.
        const attemptsUsed = await tx.rentalRequest.count({
          where: {
            tenantId: user.id,
            rentalUnitId,
          },
        });

        if (attemptsUsed >= MAX_RENTAL_REQUEST_ATTEMPTS) {
          return {
            error:
              "You have reached the maximum of 5 rental request attempts for this room.",
            httpStatus: 429,
            attemptsUsed,
            attemptsRemaining: 0,
          };
        }

        const rentalRequest = await tx.rentalRequest.create({
          data: {
            tenantId: user.id,
            propertyId,
            rentalUnitId,
            message,
            status: RentalRequestStatus.PENDING,
          },
          select: {
            id: true,
            propertyId: true,
            rentalUnitId: true,
            message: true,
            status: true,
            createdAt: true,
          },
        });

        const newAttemptsUsed = attemptsUsed + 1;

        return {
          rentalRequest,
          rentalUnit,
          attemptsUsed: newAttemptsUsed,
          attemptsRemaining:
            MAX_RENTAL_REQUEST_ATTEMPTS - newAttemptsUsed,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    );

    if ("error" in result) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.attemptsUsed !== undefined
            ? {
                attemptsUsed: result.attemptsUsed,
                attemptsRemaining: result.attemptsRemaining,
                maxAttempts: MAX_RENTAL_REQUEST_ATTEMPTS,
              }
            : {}),
        },
        { status: result.httpStatus },
      );
    }

    return NextResponse.json(
      {
        message: "Rental request submitted successfully.",
        rentalRequest: result.rentalRequest,
        rentalUnit: result.rentalUnit,
        attemptsUsed: result.attemptsUsed,
        attemptsRemaining: result.attemptsRemaining,
        maxAttempts: MAX_RENTAL_REQUEST_ATTEMPTS,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          error:
            "A concurrent request submission occurred. Please refresh and try again.",
        },
        { status: 409 },
      );
    }

    console.error("Create rental request error:", error);

    return NextResponse.json(
      { error: "Unable to submit rental request." },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    const { user, error } = await requireRole([Role.TENANT]);

    if (error || !user) {
      return NextResponse.json(
        {
          error:
            error === "UNAUTHORIZED"
              ? "Authentication required."
              : "Only tenants can view rental requests.",
        },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const rentalRequests = await prisma.rentalRequest.findMany({
      where: {
        tenantId: user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        rentalUnit: {
          select: {
            id: true,
            name: true,
            description: true,
            rent: true,
            status: true,
          },
        },
        property: {
          select: {
            id: true,
            title: true,
            city: true,
            locality: true,
            rent: true,
            status: true,
            images: {
              orderBy: {
                sortOrder: "asc",
              },
              take: 1,
            },
            owner: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    // Calculate attempts separately for each rental unit.
    const attemptsByUnit = new Map<string, number>();

    for (const rentalRequest of rentalRequests) {
      const unitId = rentalRequest.rentalUnitId;

      attemptsByUnit.set(
        unitId,
        (attemptsByUnit.get(unitId) ?? 0) + 1,
      );
    }

    const requestsWithAttempts = rentalRequests.map((rentalRequest) => {
      const attemptsUsed =
        attemptsByUnit.get(rentalRequest.rentalUnitId) ?? 0;

      return {
        ...rentalRequest,
        attemptsUsed,
        attemptsRemaining: Math.max(
          0,
          MAX_RENTAL_REQUEST_ATTEMPTS - attemptsUsed,
        ),
        maxAttempts: MAX_RENTAL_REQUEST_ATTEMPTS,
      };
    });

    return NextResponse.json({
      rentalRequests: requestsWithAttempts,
      count: rentalRequests.length,
    });
  } catch (error) {
    console.error("Fetch rental requests error:", error);

    return NextResponse.json(
      { error: "Unable to fetch rental requests." },
      { status: 500 },
    );
  }
}
