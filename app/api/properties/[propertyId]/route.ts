
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";

type RouteContext = {
  params: Promise<{
    propertyId: string;
  }>;
};


export async function PUT(
  request: Request,
  context: RouteContext
) {
  try {
    const { user, error } = await requireRole(["LANDLORD"]);

    if (error === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (error === "FORBIDDEN" || !user) {
      return NextResponse.json(
        { error: "Only landlords can update properties." },
        { status: 403 }
      );
    }

    const { propertyId } = await context.params;

    const existingProperty = await prisma.property.findFirst({
      where: {
        id: propertyId,
        ownerId: user.id,
      },
    });

    if (!existingProperty) {
      return NextResponse.json(
        { error: "Property not found." },
        { status: 404 }
      );
    }

    if (
      existingProperty.status !== "DRAFT" &&
      existingProperty.status !== "REJECTED"
    ) {
      return NextResponse.json(
        { error: "Only draft or rejected properties can be edited." },
        { status: 409 }
      );
    }

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const data = body as Record<string, unknown>;

    const {
      title,
      description,
      type,
      city,
      locality,
      latitude,
      longitude,
      rent,
      area,
      bedrooms,
      bathrooms,
      furnishing,
      amenities,
      floor,
      propertyAge,
      parking,
    } = data;

    const rentalMode =
      data.rentalMode ?? existingProperty.rentalMode;

    const roomPricingMode =
      data.roomPricingMode ?? existingProperty.roomPricingMode;

    if (
      typeof title !== "string" ||
      typeof description !== "string" ||
      typeof type !== "string" ||
      typeof city !== "string" ||
      typeof locality !== "string" ||
      typeof furnishing !== "string" ||
      area === undefined ||
      bedrooms === undefined ||
      bathrooms === undefined
    ) {
      return NextResponse.json(
        { error: "All required property fields must be provided." },
        { status: 400 }
      );
    }

    if (
      !["ENTIRE_PROPERTY", "INDIVIDUAL_ROOMS"].includes(
        rentalMode as string
      ) ||
      !["COMMON", "INDIVIDUAL"].includes(
        roomPricingMode as string
      )
    ) {
      return NextResponse.json(
        { error: "Invalid rental or room pricing mode." },
        { status: 400 }
      );
    }

    if (
      rentalMode === "ENTIRE_PROPERTY" &&
      roomPricingMode !== "COMMON"
    ) {
      return NextResponse.json(
        {
          error: "Entire property listings must use common pricing.",
        },
        { status: 400 }
      );
    }

    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const normalizedType = type.trim();
    const normalizedCity = city.trim();
    const normalizedLocality = locality.trim();
    const normalizedFurnishing = furnishing.trim();

    if (
      !normalizedTitle ||
      !normalizedDescription ||
      !normalizedType ||
      !normalizedCity ||
      !normalizedLocality ||
      !normalizedFurnishing
    ) {
      return NextResponse.json(
        { error: "Property text fields cannot be empty." },
        { status: 400 }
      );
    }

    if (
      normalizedTitle.length > 120 ||
      normalizedDescription.length > 3000 ||
      normalizedType.length > 50 ||
      normalizedCity.length > 100 ||
      normalizedLocality.length > 150 ||
      normalizedFurnishing.length > 50
    ) {
      return NextResponse.json(
        { error: "One or more property fields exceed the allowed length." },
        { status: 400 }
      );
    }

    const numericArea = Number(area);
    const numericBedrooms = Number(bedrooms);
    const numericBathrooms = Number(bathrooms);

    // Validate ML assessment property fields
    const numericFloor = Number(floor);

    if (
      floor === undefined ||
      floor === null ||
      !Number.isInteger(numericFloor) ||
      numericFloor < 0 ||
      numericFloor > 200
    ) {
      return NextResponse.json(
        { error: "Enter a valid floor number (0–200)." },
        { status: 400 }
      );
    }

    const numericPropertyAge =
      propertyAge === undefined || propertyAge === null
        ? null
        : Number(propertyAge);

    if (
      numericPropertyAge !== null &&
      (!Number.isInteger(numericPropertyAge) ||
        numericPropertyAge < 0 ||
        numericPropertyAge > 200)
    ) {
      return NextResponse.json(
        { error: "Property age must be between 0 and 200 years." },
        { status: 400 }
      );
    }

    const validParkingOptions = [
      "BOTH",
      "TWO_WHEELER",
      "FOUR_WHEELER",
      "NONE",
    ];

    if (
      typeof parking !== "string" ||
      !validParkingOptions.includes(parking)
    ) {
      return NextResponse.json(
        { error: "Select a valid parking option." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(numericArea) ||
      numericArea <= 0 ||
      numericArea > 1000000 ||
      !Number.isInteger(numericBedrooms) ||
      numericBedrooms < 0 ||
      numericBedrooms > 20 ||
      !Number.isInteger(numericBathrooms) ||
      numericBathrooms < 0 ||
      numericBathrooms > 20
    ) {
      return NextResponse.json(
        { error: "Invalid property numeric values." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(amenities) ||
      amenities.length > 30 ||
      !amenities.every(
        (item) =>
          typeof item === "string" &&
          item.trim().length <= 50
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid property amenities. Maximum 30 amenities, 50 characters each.",
        },
        { status: 400 }
      );
    }

    const normalizedAmenities = [
      ...new Set(
        amenities
          .map((item: string) => item.trim())
          .filter((item: string) => item.length > 0)
      ),
    ];

    const numericLatitude =
      latitude !== undefined && latitude !== null
        ? Number(latitude)
        : null;

    const numericLongitude =
      longitude !== undefined && longitude !== null
        ? Number(longitude)
        : null;

    if (
      (numericLatitude !== null &&
        (!Number.isFinite(numericLatitude) ||
          numericLatitude < -90 ||
          numericLatitude > 90)) ||
      (numericLongitude !== null &&
        (!Number.isFinite(numericLongitude) ||
          numericLongitude < -180 ||
          numericLongitude > 180))
    ) {
      return NextResponse.json(
        { error: "Invalid location coordinates." },
        { status: 400 }
      );
    }

    const validRent = (value: unknown) => {
      const amount = Number(value);

      return (
        Number.isFinite(amount) &&
        amount > 0 &&
        amount <= 10000000
      );
    };

    type DesiredUnit = {
      id?: string;
      name: string;
      description: string | null;
      rent: number;
      area: number | null;
      maxOccupants: number | null;
    };

    let desiredUnits: DesiredUnit[] = [];
    let propertyRent: number;

    if (rentalMode === "ENTIRE_PROPERTY") {
      if (!validRent(rent)) {
        return NextResponse.json(
          { error: "Enter a valid monthly property rent." },
          { status: 400 }
        );
      }

      propertyRent = Number(rent);

      desiredUnits = [
        {
          name: "Entire Property",
          description: "Complete property available for rent.",
          rent: propertyRent,
          area: null,
          maxOccupants: null,
        },
      ];
    } else {
      if (
        !Array.isArray(data.rooms) ||
        data.rooms.length === 0 ||
        data.rooms.length > 50
      ) {
        return NextResponse.json(
          {
            error: "Add at least one room. A maximum of 50 rooms is allowed.",
          },
          { status: 400 }
        );
      }

      for (const room of data.rooms) {
        if (
          !room ||
          typeof room !== "object" ||
          Array.isArray(room)
        ) {
          return NextResponse.json(
            { error: "Invalid room details." },
            { status: 400 }
          );
        }

        const item = room as Record<string, unknown>;
        const roomArea = Number(item.area);
        const maxOccupants = Number(item.maxOccupants);

        if (
          !Number.isInteger(roomArea) ||
          roomArea <= 0 ||
          roomArea > numericArea
        ) {
          return NextResponse.json(
            { error: `Enter a valid room area for ${String(item.name).trim()}.` },
            { status: 400 }
          );
        }

        if (
          !Number.isInteger(maxOccupants) ||
          maxOccupants < 1 ||
          maxOccupants > 20
        ) {
          return NextResponse.json(
            { error: `Enter a valid maximum occupancy for ${String(item.name).trim()} (1–20).` },
            { status: 400 }
          );
        }

        if (
          typeof item.name !== "string" ||
          !item.name.trim() ||
          item.name.trim().length > 100
        ) {
          return NextResponse.json(
            { error: "Every room must have a valid name (maximum 100 characters)." },
            { status: 400 }
          );
        }

        if (
          item.id !== undefined &&
          (typeof item.id !== "string" || !item.id.trim())
        ) {
          return NextResponse.json(
            { error: "Invalid rental unit ID." },
            { status: 400 }
          );
        }

        const roomDescription =
          typeof item.description === "string" &&
            item.description.trim()
            ? item.description.trim()
            : null;

        if (
          roomDescription &&
          roomDescription.length > 500
        ) {
          return NextResponse.json(
            { error: "Room descriptions cannot exceed 500 characters." },
            { status: 400 }
          );
        }

        const roomRent =
          roomPricingMode === "COMMON"
            ? Number(rent)
            : Number(item.rent);

        if (!validRent(roomRent)) {
          return NextResponse.json(
            {
              error:
                roomPricingMode === "COMMON"
                  ? "Enter a valid common monthly rent."
                  : `Enter a valid rent for ${item.name.trim()}.`,
            },
            { status: 400 }
          );
        }

        desiredUnits.push({
          id: item.id as string | undefined,
          name: item.name.trim(),
          description: roomDescription,
          rent: roomRent,
          area: roomArea,
          maxOccupants,
        });
      }

      const roomNames = desiredUnits.map((unit) =>
        unit.name.toLowerCase()
      );

      if (new Set(roomNames).size !== roomNames.length) {
        return NextResponse.json(
          { error: "Room names must be unique." },
          { status: 400 }
        );
      }

      const unitIds = desiredUnits
        .map((unit) => unit.id)
        .filter((id): id is string => Boolean(id));

      if (new Set(unitIds).size !== unitIds.length) {
        return NextResponse.json(
          { error: "Duplicate rental unit IDs are not allowed." },
          { status: 400 }
        );
      }

      propertyRent = Math.min(
        ...desiredUnits.map((unit) => unit.rent)
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const currentUnits = await tx.rentalUnit.findMany({
        where: { propertyId },
        include: {
          _count: {
            select: { rentalRequests: true },
          },
        },
      });

      const currentUnitIds = new Set(
        currentUnits.map((unit) => unit.id)
      );

      // Every supplied unit ID must belong to this property.
      for (const unit of desiredUnits) {
        if (unit.id && !currentUnitIds.has(unit.id)) {
          throw new Error("INVALID_RENTAL_UNIT_ID");
        }
      }

      // Match existing units by ID. For legacy clients that don't
      // send IDs, preserve the first existing unit when possible.
      if (rentalMode === "ENTIRE_PROPERTY" && currentUnits.length > 0) {
        desiredUnits[0].id = currentUnits[0].id;
      }

      // Check removed units before changing anything.
      const retainedIds = new Set(
        desiredUnits
          .map((unit) => unit.id)
          .filter((id): id is string => Boolean(id))
      );

      const removedUnits = currentUnits.filter(
        (unit) => !retainedIds.has(unit.id)
      );

      for (const unit of removedUnits) {
        if (unit._count.rentalRequests > 0) {
          throw new Error("UNIT_HAS_REQUEST_HISTORY");
        }

        if (unit.status === "RENTED") {
          throw new Error("UNIT_IS_RENTED");
        }
      }

      // Existing units with rental history must not have their
      // identifying details or rent silently changed.
      for (const desired of desiredUnits) {
        if (!desired.id) continue;

        const current = currentUnits.find(
          (unit) => unit.id === desired.id
        );

        if (!current) continue;

        const detailsChanged =
          current.name !== desired.name ||
          (current.description ?? null) !== desired.description ||
          Number(current.rent) !== desired.rent ||
          current.area !== desired.area ||
          current.maxOccupants !== desired.maxOccupants;

        if (
          detailsChanged &&
          current._count.rentalRequests > 0
        ) {
          throw new Error("UNIT_HAS_REQUEST_HISTORY");
        }

        if (
          detailsChanged &&
          current.status === "RENTED"
        ) {
          throw new Error("UNIT_IS_RENTED");
        }
      }

      // Optimistic concurrency protection.
      const updated = await tx.property.updateMany({
        where: {
          id: propertyId,
          ownerId: user.id,
          status: existingProperty.status,
          updatedAt: existingProperty.updatedAt,
        },
        data: {
          title: normalizedTitle,
          description: normalizedDescription,
          type: normalizedType,
          city: normalizedCity,
          locality: normalizedLocality,
          latitude: numericLatitude,
          longitude: numericLongitude,
          rent: propertyRent,
          area: numericArea,
          bedrooms: numericBedrooms,
          bathrooms: numericBathrooms,
          furnishing: normalizedFurnishing,
          floor: numericFloor,
          propertyAge: numericPropertyAge,
          parking,
          amenities: normalizedAmenities,
          rentalMode,
          roomPricingMode,
          status: "DRAFT",
          rejectionReason: null,
        },
      });

      if (updated.count !== 1) {
        throw new Error("PROPERTY_CHANGED");
      }

      // Update existing units and create new ones.
      for (const desired of desiredUnits) {
        if (desired.id) {
          const current = currentUnits.find(
            (unit) => unit.id === desired.id
          );

          await tx.rentalUnit.update({
            where: { id: desired.id },
            data: {
              name: desired.name,
              description: desired.description,
              rent: desired.rent,
              area: desired.area,
              maxOccupants: desired.maxOccupants,
              // Preserve existing AVAILABLE / UNAVAILABLE status.
              // RENTED units can only remain unchanged.
              status: current?.status,
            },
          });
        } else {
          await tx.rentalUnit.create({
            data: {
              propertyId,
              name: desired.name,
              description: desired.description,
              rent: desired.rent,
              area: desired.area,
              maxOccupants: desired.maxOccupants,
              status: "AVAILABLE",
            },
          });
        }
      }

      // Delete only units that have no request history.
      if (removedUnits.length > 0) {
        await tx.rentalUnit.deleteMany({
          where: {
            id: { in: removedUnits.map((unit) => unit.id) },
            propertyId,
          },
        });
      }

      return tx.property.findUnique({
        where: { id: propertyId },
        include: {
          rentalUnits: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });

    return NextResponse.json({
      message:
        "Property and rental units updated successfully. Please reassess before submitting for review.",
      property: result,
    });
  } catch (error) {
    console.error("Update property error:", error);

    if (error instanceof Error) {
      const messages: Record<string, string> = {
        INVALID_RENTAL_UNIT_ID:
          "A rental unit does not belong to this property.",
        UNIT_HAS_REQUEST_HISTORY:
          "A room with rental-request history cannot be changed or removed. Preserve that room or contact support.",
        UNIT_IS_RENTED:
          "A rented room cannot be changed or removed.",
        PROPERTY_CHANGED:
          "Property changed during editing. Please refresh and try again.",
      };

      if (messages[error.message]) {
        return NextResponse.json(
          { error: messages[error.message] },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      { error: "Unable to update property." },
      { status: 500 }
    );
  }
}


export async function GET(
  request: Request,
  context: RouteContext,
) {
  try {
    const { user, error } = await requireRole(["LANDLORD"]);

    if (error === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Authentication Required" },
        { status: 401 },
      )
    }

    if (error === "FORBIDDEN" || !user) {
      return NextResponse.json(
        { error: "Only landlords can access this property" },
        { status: 403 }
      )
    }

    const { propertyId } = await context.params;

    const property = await prisma.property.findFirst({
      where: {
        id: propertyId,
        ownerId: user.id,
      },
      include: {
        images: {
          orderBy: {
            sortOrder: "asc",
          },
        },
        assessments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
        rentalUnits: {
          orderBy: {
            createdAt: "asc",
          },
          select: {
            id: true,
            name: true,
            description: true,
            rent: true,
            area: true,
            maxOccupants: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 }
      );
    }
    const assessment = property.assessments[0] ?? null;

    return NextResponse.json({
      property: {
        id: property.id,
        title: property.title,
        description: property.description,
        type: property.type,
        city: property.city,
        locality: property.locality,
        latitude: property.latitude,
        longitude: property.longitude,
        rent: Number(property.rent),
        area: property.area,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        furnishing: property.furnishing,
        floor: property.floor,
        propertyAge: property.propertyAge,
        parking: property.parking,
        amenities: property.amenities,
        status: property.status,
        rentalMode: property.rentalMode,
        roomPricingMode: property.roomPricingMode,

        rentalUnits: property.rentalUnits.map((unit) => ({
          id: unit.id,
          name: unit.name,
          description: unit.description,
          rent: Number(unit.rent),
          area: unit.area,
          maxOccupants: unit.maxOccupants,
          status: unit.status,
          createdAt: unit.createdAt,
          updatedAt: unit.updatedAt,
        })),
        rejectionReason: property.rejectionReason,
        createdAt: property.createdAt,
        updatedAt: property.updatedAt,

        images: property.images.map((image) => ({
          id: image.id,
          url: image.url,
          sortOrder: image.sortOrder,
        })),

        latestAssessment: assessment
          ? {
            trustScore: assessment.trustScore,
            signals: assessment.signals,
            estimatedRentLow:
              assessment.estimatedRentLow === null
                ? null
                : Number(assessment.estimatedRentLow),
            estimatedRentMid:
              assessment.estimatedRentMid === null
                ? null
                : Number(assessment.estimatedRentMid),
            estimatedRentHigh:
              assessment.estimatedRentHigh === null
                ? null
                : Number(assessment.estimatedRentHigh),
            listedRentOutsideRange:
              assessment.listedRentOutsideRange,
            propertyUpdatedAt: assessment.propertyUpdatedAt,
            createdAt: assessment.createdAt,
          }
          : null,
      },
    });
  } catch (error) {
    console.error("Fetch landlord property error:", error);

    return NextResponse.json(
      { error: "Unable to fetch property details." },
      { status: 500 }
    )

  }
}