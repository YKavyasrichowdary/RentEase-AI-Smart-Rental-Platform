
import { NextRequest, NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import {
  NotificationType,
  PropertyStatus,
  RentalRequestStatus,
  RentalUnitStatus,
  Role,
} from "@/lib/generated/prisma/client";

interface RouteContext {
  params: Promise<{ requestId: string }>;
}

class DecisionConflictError extends Error {}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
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
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const { requestId } = await params;

    if (!requestId?.trim()) {
      return NextResponse.json(
        { error: "A valid request ID is required." },
        { status: 400 },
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
      action?: unknown;
      response?: unknown;
    };

    if (
      requestBody.action !== "ACCEPT" &&
      requestBody.action !== "REJECT"
    ) {
      return NextResponse.json(
        { error: "Action must be ACCEPT or REJECT." },
        { status: 400 },
      );
    }

    if (
      requestBody.response !== undefined &&
      requestBody.response !== null &&
      typeof requestBody.response !== "string"
    ) {
      return NextResponse.json(
        { error: "Response must be a string." },
        { status: 400 },
      );
    }

    const action = requestBody.action;

    const responseMessage =
      typeof requestBody.response === "string"
        ? requestBody.response.trim()
        : null;

    if (action === "REJECT" && !responseMessage) {
      return NextResponse.json(
        { error: "A rejection reason is required." },
        { status: 400 },
      );
    }

    if (responseMessage && responseMessage.length > 1000) {
      return NextResponse.json(
        { error: "Response cannot exceed 1000 characters." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const rentalRequest = await tx.rentalRequest.findFirst({
          where: {
            id: requestId,
            property: {
              ownerId: user.id,
            },
          },
          select: {
            id: true,
            tenantId: true,
            propertyId: true,
            rentalUnitId: true,
            status: true,
            property: {
              select: {
                status: true,
                title: true,
              },
            },
            rentalUnit: {
              select: {
                id: true,
                name: true,
                rent: true,
                status: true,
              },
            },
          },
        });

        if (!rentalRequest) {
          return {
            error: "Rental request not found.",
            httpStatus: 404,
          };
        }

        if (rentalRequest.status !== RentalRequestStatus.PENDING) {
          return {
            error: "This request has already been processed.",
            httpStatus: 409,
          };
        }

        if (action === "ACCEPT") {
          if (
            rentalRequest.property.status !== PropertyStatus.PUBLISHED
          ) {
            return {
              error: "This property is no longer accepting rental requests.",
              httpStatus: 409,
            };
          }

          // Only the selected rental unit is marked as rented.
          const unitUpdate = await tx.rentalUnit.updateMany({
            where: {
              id: rentalRequest.rentalUnitId,
              propertyId: rentalRequest.propertyId,
              status: RentalUnitStatus.AVAILABLE,
            },
            data: {
              status: RentalUnitStatus.RENTED,
            },
          });

          if (unitUpdate.count !== 1) {
            throw new DecisionConflictError(
              "This room is no longer available. Refresh and try again.",
            );
          }
        }

        const newStatus =
          action === "ACCEPT"
            ? RentalRequestStatus.ACCEPTED
            : RentalRequestStatus.REJECTED;

        const requestUpdate = await tx.rentalRequest.updateMany({
          where: {
            id: requestId,
            property: {
              ownerId: user.id,
            },
            status: RentalRequestStatus.PENDING,
          },
          data: {
            status: newStatus,
            response: responseMessage,
          },
        });

        if (requestUpdate.count !== 1) {
          throw new DecisionConflictError(
            "The request changed during processing. Refresh and try again.",
          );
        }

        const propertyTitle = rentalRequest.property.title;
        const unitName = rentalRequest.rentalUnit.name;

        // Notify the tenant whose request was processed.
        await tx.notification.create({
          data: {
            userId: rentalRequest.tenantId,
            type:
              action === "ACCEPT"
                ? NotificationType.RENTAL_REQUEST_ACCEPTED
                : NotificationType.RENTAL_REQUEST_REJECTED,
            title:
              action === "ACCEPT"
                ? "Rental request accepted"
                : "Rental request rejected",
            message:
              action === "ACCEPT"
                ? `Your request for ${unitName} at ${propertyTitle} has been accepted.`
                : `Your request for ${unitName} at ${propertyTitle} was rejected. Reason: ${responseMessage}`,
            rentalRequestId: rentalRequest.id,
            propertyId: rentalRequest.propertyId,
          },
        });

        let cancelledCount = 0;

        if (action === "ACCEPT") {
          // Cancel competing requests for THIS UNIT only.
          const otherPendingRequests =
            await tx.rentalRequest.findMany({
              where: {
                rentalUnitId: rentalRequest.rentalUnitId,
                id: {
                  not: requestId,
                },
                status: RentalRequestStatus.PENDING,
              },
              select: {
                id: true,
                tenantId: true,
              },
            });

          if (otherPendingRequests.length > 0) {
            const cancelled = await tx.rentalRequest.updateMany({
              where: {
                rentalUnitId: rentalRequest.rentalUnitId,
                id: {
                  in: otherPendingRequests.map((item) => item.id),
                },
                status: RentalRequestStatus.PENDING,
              },
              data: {
                status: RentalRequestStatus.CANCELLED,
                response:
                  "This room is no longer available because another tenant's request was accepted.",
              },
            });

            cancelledCount = cancelled.count;

            if (cancelledCount > 0) {
              await tx.notification.createMany({
                data: otherPendingRequests.map((item) => ({
                  userId: item.tenantId,
                  type: NotificationType.RENTAL_REQUEST_CANCELLED,
                  title: "Rental request cancelled",
                  message: `Your request for ${unitName} at ${propertyTitle} was cancelled because another tenant's request was accepted.`,
                  rentalRequestId: item.id,
                  propertyId: rentalRequest.propertyId,
                })),
              });
            }
          }

          // Recalculate availability of the parent property.
          const [totalUnits, availableUnits, rentedUnits] =
            await Promise.all([
              tx.rentalUnit.count({
                where: {
                  propertyId: rentalRequest.propertyId,
                },
              }),
              tx.rentalUnit.count({
                where: {
                  propertyId: rentalRequest.propertyId,
                  status: RentalUnitStatus.AVAILABLE,
                },
              }),
              tx.rentalUnit.count({
                where: {
                  propertyId: rentalRequest.propertyId,
                  status: RentalUnitStatus.RENTED,
                },
              }),
            ]);

          if (totalUnits === 0) {
            throw new DecisionConflictError(
              "The property has no rental units.",
            );
          }

          let newPropertyStatus: PropertyStatus;

          if (availableUnits > 0) {
            newPropertyStatus = PropertyStatus.PUBLISHED;
          } else if (rentedUnits === totalUnits) {
            newPropertyStatus = PropertyStatus.RENTED;
          } else {
            newPropertyStatus = PropertyStatus.UNAVAILABLE;
          }

          await tx.property.updateMany({
            where: {
              id: rentalRequest.propertyId,
              ownerId: user.id,
            },
            data: {
              status: newPropertyStatus,
            },
          });
        }

        const finalUnit = await tx.rentalUnit.findUnique({
          where: {
            id: rentalRequest.rentalUnitId,
          },
          select: {
            status: true,
          },
        });

        const finalProperty = await tx.property.findUnique({
          where: {
            id: rentalRequest.propertyId,
          },
          select: {
            status: true,
          },
        });

        return {
          requestId,
          propertyId: rentalRequest.propertyId,
          rentalUnitId: rentalRequest.rentalUnitId,
          rentalUnitName: unitName,
          status: newStatus,
          unitStatus: finalUnit?.status,
          propertyStatus: finalProperty?.status,
          cancelledCount,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    );

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.httpStatus },
      );
    }

    return NextResponse.json({
      message:
        action === "ACCEPT"
          ? "Rental unit request accepted. Competing requests for this room have been processed."
          : "Rental request rejected. Tenant has been notified.",
      rentalRequest: result,
    });
  } catch (error) {
    if (error instanceof DecisionConflictError) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 },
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
            "A concurrent update occurred. Refresh the requests and try again.",
        },
        { status: 409 },
      );
    }

    console.error("Landlord rental request decision error:", error);

    return NextResponse.json(
      { error: "Unable to process rental request." },
      { status: 500 },
    );
  }
}
