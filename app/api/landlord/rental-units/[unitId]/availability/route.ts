
import { NextRequest, NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";

import {
  NotificationType,
  RentalRequestStatus,
  RentalUnitStatus,
  Role,
} from "@/lib/generated/prisma/client";

interface RouteContext {
  params: Promise<{ unitId: string }>;
}

class AvailabilityConflictError extends Error {}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { user, error } = await requireRole([Role.LANDLORD]);

    if (error || !user) {
      return NextResponse.json(
        {
          error:
            error === "UNAUTHORIZED"
              ? "Authentication required."
              : "Landlord access required.",
        },
        { status: error === "UNAUTHORIZED" ? 401 : 403 }
      );
    }

    const { unitId } = await params;

    if (!unitId?.trim()) {
      return NextResponse.json(
        { error: "A valid rental unit ID is required." },
        { status: 400 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const requestedStatus = (body as { status?: unknown }).status;

    if (
      requestedStatus !== RentalUnitStatus.AVAILABLE &&
      requestedStatus !== RentalUnitStatus.UNAVAILABLE
    ) {
      return NextResponse.json(
        {
          error: "Status must be AVAILABLE or UNAVAILABLE.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const unit = await tx.rentalUnit.findFirst({
          where: {
            id: unitId,
            property: {
              ownerId: user.id,
            },
          },
          select: {
            id: true,
            name: true,
            status: true,
            propertyId: true,
            property: {
              select: {
                title: true,
                status: true,
              },
            },
          },
        });

        if (!unit) {
          return {
            error: "Rental unit not found.",
            httpStatus: 404,
          };
        }

        if (unit.status === RentalUnitStatus.RENTED) {
          return {
            error:
              "A rented unit cannot be manually marked available or unavailable. End the rental first.",
            httpStatus: 409,
          };
        }

        if (unit.status === requestedStatus) {
          return {
            error: `This unit is already ${requestedStatus.toLowerCase()}.`,
            httpStatus: 409,
          };
        }

        

        // Update only the selected unit.
        const unitUpdate = await tx.rentalUnit.updateMany({
          where: {
            id: unit.id,
            propertyId: unit.propertyId,
            status: unit.status,
          },
          data: {
            status: requestedStatus,
          },
        });

        if (unitUpdate.count !== 1) {
          throw new AvailabilityConflictError(
            "The unit availability changed during processing. Refresh and try again."
          );
        }

        let cancelledCount = 0;

        if (requestedStatus === RentalUnitStatus.UNAVAILABLE) {
          // Find pending requests for this unit only.
          const pendingRequests = await tx.rentalRequest.findMany({
            where: {
              rentalUnitId: unit.id,
              status: RentalRequestStatus.PENDING,
            },
            select: {
              id: true,
              tenantId: true,
            },
          });

          if (pendingRequests.length > 0) {
            const cancelled = await tx.rentalRequest.updateMany({
              where: {
                rentalUnitId: unit.id,
                id: {
                  in: pendingRequests.map((item) => item.id),
                },
                status: RentalRequestStatus.PENDING,
              },
              data: {
                status: RentalRequestStatus.CANCELLED,
                response:
                  "This rental unit was marked unavailable by the landlord.",
              },
            });

            cancelledCount = cancelled.count;

            if (cancelledCount > 0) {
              await tx.notification.createMany({
                data: pendingRequests.map((item) => ({
                  userId: item.tenantId,
                  type: NotificationType.RENTAL_REQUEST_CANCELLED,
                  title: "Rental request cancelled",
                  message: `Your request for ${unit.name} at ${unit.property.title} was cancelled because the landlord marked this unit unavailable.`,
                  rentalRequestId: item.id,
                  propertyId: unit.propertyId,
                })),
              });
            }
          }
        }

        return {
          unitId: unit.id,
          unitName: unit.name,
          propertyId: unit.propertyId,
          propertyTitle: unit.property.title,
          status: requestedStatus,
          cancelledCount,
        };
      },
      {
        isolationLevel: "Serializable",
      }
    );

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.httpStatus }
      );
    }

    return NextResponse.json({
      message:
        requestedStatus === RentalUnitStatus.UNAVAILABLE
          ? "Rental unit marked unavailable. Pending requests have been cancelled and tenants notified."
          : "Rental unit marked available.",
      rentalUnit: result,
    });
  } catch (error) {
    if (error instanceof AvailabilityConflictError) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          error:
            "A concurrent update occurred. Refresh and try again.",
        },
        { status: 409 }
      );
    }

    console.error("Rental unit availability error:", error);

    return NextResponse.json(
      { error: "Unable to update rental unit availability." },
      { status: 500 }
    );
  }
}
