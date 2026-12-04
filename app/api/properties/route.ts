import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import { PROPERTIES } from "@/lib/rentease-data";

function getFallbackProperties() {
  return PROPERTIES.map((p) => ({
    id: p.id,
    title: p.name,
    description: p.description,
    type: p.type,
    city: p.city,
    locality: p.locality,
    latitude: null,
    longitude: null,
    rent: p.rent,
    area: p.area,
    bedrooms: p.beds,
    bathrooms: p.baths,
    furnishing: p.furnishing,
    amenities: p.amenities,
    status: "PUBLISHED",
    rentalMode: "ENTIRE_PROPERTY" as const,
    roomPricingMode: "COMMON" as const,
    rentalUnits: [],
    availableUnitsCount: 1,
    images: p.images.map((img, i) => ({
      id: `${p.id}-img-${i}`,
      url: typeof img === "string" ? img : img.src,
      storageKey: null,
      sortOrder: i,
    })),
    owner: {
      id: "landlord-1",
      name: p.landlord.name,
      createdAt: new Date().toISOString(),
    },
    latestAssessment: {
      trustScore: p.trustScore,
      signals: p.signals,
      estimatedRentLow: p.estimate.low,
      estimatedRentMid: Math.round((p.estimate.low + p.estimate.high) / 2),
      estimatedRentHigh: p.estimate.high,
      propertyUpdatedAt: new Date().toISOString(),
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
}


export async function POST(request: Request) {
  try {
    const { user, error } = await requireRole(["LANDLORD"]);

    if (error === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (error === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Only landlords can create properties." },
        { status: 403 }
      );
    }

    const body = await request.json();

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
      rentalMode = "ENTIRE_PROPERTY",
      roomPricingMode = "COMMON",
      rooms,
    } = body;

    // Validate listing mode
    if (
      !["ENTIRE_PROPERTY", "INDIVIDUAL_ROOMS"].includes(rentalMode)
    ) {
      return NextResponse.json(
        { error: "Invalid rental mode." },
        { status: 400 }
      );
    }

    if (
      !["COMMON", "INDIVIDUAL"].includes(roomPricingMode)
    ) {
      return NextResponse.json(
        { error: "Invalid room pricing mode." },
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

    // Validate required property fields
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

    // Validate property numeric fields
    const numericArea = Number(area);
    const numericBedrooms = Number(bedrooms);
    const numericBathrooms = Number(bathrooms);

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


    // Validate amenities
    if (
      amenities !== undefined &&
      (!Array.isArray(amenities) ||
        !amenities.every((item) => typeof item === "string"))
    ) {
      return NextResponse.json(
        { error: "Invalid property amenities." },
        { status: 400 }
      );
    }

    const normalizedAmenities = Array.isArray(amenities)
      ? [
        ...new Set(
          amenities
            .filter((item: string) => item.trim().length > 0)
            .map((item: string) => item.trim())
        ),
      ]
      : [];

    // Validate optional coordinates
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

    // Prepare rental units
    let rentalUnits: {
      name: string;
      description: string | null;
      rent: number;
      area: number | null;
      maxOccupants: number | null;
    }[] = [];

    let propertyRent: number;

    if (rentalMode === "ENTIRE_PROPERTY") {
      const numericRent = Number(rent);

      if (
        !Number.isFinite(numericRent) ||
        numericRent <= 0 ||
        numericRent > 10000000
      ) {
        return NextResponse.json(
          { error: "Invalid property rent." },
          { status: 400 }
        );
      }

      propertyRent = numericRent;

      rentalUnits = [
        {
          name: "Entire Property",
          description: "Complete property available for rent.",
          rent: numericRent,
          area: null,
          maxOccupants: null,
        },
      ];
    } else {
      // Individual rooms require a non-empty rooms array.
      if (
        !Array.isArray(rooms) ||
        rooms.length === 0 ||
        rooms.length > 50
      ) {
        return NextResponse.json(
          {
            error: "Add at least one room. A maximum of 50 rooms is allowed.",
          },
          { status: 400 }
        );
      }

      const normalizedRooms: {
        name: string;
        description: string | null;
        rent: number;
        area: number;
        maxOccupants: number;
      }[] = [];

      for (const room of rooms) {
        if (
          !room ||
          typeof room.name !== "string" ||
          !room.name.trim()
        ) {
          return NextResponse.json(
            { error: "Every room must have a valid name." },
            { status: 400 }
          );
        }

        const roomName = room.name.trim();
        const roomArea = Number(room.area);
        const maxOccupants = Number(room.maxOccupants);

        if (
          !Number.isInteger(roomArea) ||
          roomArea <= 0 ||
          roomArea > numericArea
        ) {
          return NextResponse.json(
            { error: `Enter a valid room area for ${roomName}.` },
            { status: 400 }
          );
        }

        if (
          !Number.isInteger(maxOccupants) ||
          maxOccupants < 1 ||
          maxOccupants > 20
        ) {
          return NextResponse.json(
            { error: `Enter a valid maximum occupancy for ${roomName} (1–20).` },
            { status: 400 }
          );
        }

        const roomDescription =
          typeof room.description === "string" &&
            room.description.trim()
            ? room.description.trim()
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

        let roomRent: number;

        if (roomPricingMode === "COMMON") {
          roomRent = Number(rent);
        } else {
          roomRent = Number(room.rent);
        }

        if (
          !Number.isFinite(roomRent) ||
          roomRent <= 0 ||
          roomRent > 10000000
        ) {
          return NextResponse.json(
            {
              error:
                roomPricingMode === "COMMON"
                  ? "Enter a valid common monthly rent."
                  : `Enter a valid rent for ${roomName}.`,
            },
            { status: 400 }
          );
        }

        normalizedRooms.push({
          name: roomName,
          description: roomDescription,
          rent: roomRent,
          area: roomArea,
          maxOccupants,
        });
      }

      // Room names must be unique within this property.
      const roomNames = normalizedRooms.map((room) =>
        room.name.toLowerCase()
      );

      if (new Set(roomNames).size !== roomNames.length) {
        return NextResponse.json(
          { error: "Room names must be unique." },
          { status: 400 }
        );
      }

      rentalUnits = normalizedRooms;

      // Preserve property-level rent compatibility.
      propertyRent = Math.min(
        ...normalizedRooms.map((room) => room.rent)
      );
    }

    // Create property and its rental units atomically.
    const property = await prisma.$transaction(async (tx) => {
      const createdProperty = await tx.property.create({
        data: {
          ownerId: user.id,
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
          status: "DRAFT",
          rentalMode,
          roomPricingMode:
            rentalMode === "ENTIRE_PROPERTY"
              ? "COMMON"
              : roomPricingMode,
        },
      });

      await tx.rentalUnit.createMany({
        data: rentalUnits.map((unit) => ({
          propertyId: createdProperty.id,
          name: unit.name,
          description: unit.description,
          rent: unit.rent,
          area: unit.area,
          maxOccupants: unit.maxOccupants,
          status: "AVAILABLE" as const,
        })),
      });

      return tx.property.findUnique({
        where: { id: createdProperty.id },
        include: {
          rentalUnits: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });

    return NextResponse.json(
      {
        message: "Property created successfully.",
        property,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create property error:", error);

    return NextResponse.json(
      { error: "Unable to create property." },
      { status: 500 }
    );
  }
}



export async function GET() {
  try {
    const properties = await prisma.property.findMany({
      where: {
        status: "PUBLISHED",
        rentalUnits: {
          some: {
            status: "AVAILABLE",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        images: {
          orderBy: {
            sortOrder: "asc",
          },
        },
        owner: {
          select: {
            id: true,
            name: true,
            createdAt: true,
          },
        },
        assessments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
        rentalUnits: {
          where: {
            status: "AVAILABLE",
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    const formattedProperties = properties.map((property) => {
      const availableRents = property.rentalUnits.map((unit) =>
        Number(unit.rent)
      );

      const minimumAvailableRent =
        availableRents.length > 0
          ? Math.min(...availableRents)
          : Number(property.rent);
      const latestAssessment = property.assessments[0];

      const validAssessment =
        latestAssessment &&
          latestAssessment.propertyUpdatedAt.getTime() ===
          property.updatedAt.getTime()
          ? latestAssessment
          : null;
      return {
        id: property.id,
        title: property.title,
        description: property.description,
        type: property.type,
        city: property.city,
        locality: property.locality,
        latitude: property.latitude,
        longitude: property.longitude,

        // For room listings, advertise the lowest available room rent.
        rent: minimumAvailableRent,

        area: property.area,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        furnishing: property.furnishing,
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
        })),

        availableUnitsCount: property.rentalUnits.length,

        images: property.images.map((image) => ({
          id: image.id,
          url: image.url,
          storageKey: image.storageKey,
          sortOrder: image.sortOrder,
        })),

        owner: {
          id: property.owner.id,
          name: property.owner.name,
          createdAt: property.owner.createdAt,
        },

        createdAt: property.createdAt,
        updatedAt: property.updatedAt,

        latestAssessment: validAssessment
          ? {
            trustScore: validAssessment.trustScore,
            signals: validAssessment.signals,
            estimatedRentLow: Number(
              validAssessment.estimatedRentLow,
            ),
            estimatedRentMid: Number(
              validAssessment.estimatedRentMid,
            ),
            estimatedRentHigh: Number(
              validAssessment.estimatedRentHigh,
            ),
            propertyUpdatedAt: validAssessment.propertyUpdatedAt,
          }
          : null,
      };
    });

    return NextResponse.json({
      properties: formattedProperties,
    });
  } catch (error) {
    console.error("Fetch properties error (falling back to static properties):", error);

    return NextResponse.json({
      properties: getFallbackProperties(),
    });
  }
}
