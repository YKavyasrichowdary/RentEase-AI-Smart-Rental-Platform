
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import prisma from "@/lib/prisma";
import { formatINR } from "@/lib/rentease-data";
import { adaptApiProperty } from "@/lib/rentease-property-adapter";

import PropertyDetailClient from "@/app/properties/[propertyId]/PropertyDetailClient";

interface PropertyPageProps {
  params: Promise<{
    propertyId: string;
  }>;
}

async function getProperty(propertyId: string) {
  try {
    const property = await prisma.property.findFirst({
      where: {
        id: propertyId,
        status: "PUBLISHED",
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

        rentalUnits: {
          orderBy: {
            createdAt: "asc",
          },
        },

        assessments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
    });

    if (!property) {
      return null;
    }

    const latestAssessment = property.assessments[0] ?? null;

    // Do not display an assessment generated for an older
    // version of the property.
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

      rent: Number(property.rent),

      area: property.area,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      furnishing: property.furnishing,
      status: property.status,

      amenities: property.amenities,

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

      latestAssessment: validAssessment
        ? {
            trustScore: validAssessment.trustScore,
            signals: Array.isArray(validAssessment.signals)
              ? validAssessment.signals
              : [],
            estimatedRentLow: Number(
              validAssessment.estimatedRentLow,
            ),
            estimatedRentMid: Number(
              validAssessment.estimatedRentMid,
            ),
            estimatedRentHigh: Number(
              validAssessment.estimatedRentHigh,
            ),
          }
        : null,

      images: property.images.map((image) => ({
        id: image.id,
        url: image.url,
        storageKey: image.storageKey,
        sortOrder: image.sortOrder,
      })),

      owner: {
        id: property.owner?.id ?? "unknown",
        name: property.owner?.name ?? "Landlord",
        createdAt:
          property.owner?.createdAt ?? new Date(),
      },

      createdAt: property.createdAt,
      updatedAt: property.updatedAt,
    };
  } catch (error) {
    console.error("Error fetching property:", error);
    throw error;
  }
}

export async function generateMetadata({
  params,
}: PropertyPageProps): Promise<Metadata> {
  const { propertyId } = await params;

  const apiProperty = await getProperty(propertyId);

  if (!apiProperty) {
    return {
      title: "Listing unavailable — RentEase",
      robots: {
        index: false,
      },
    };
  }

  const property = adaptApiProperty(apiProperty);

  const title = `${property.name}, ${property.locality} — ${formatINR(
    property.rent,
  )}/month | RentEase`;

  const description = `${property.beds} BHK ${property.type.toLowerCase()} in ${property.locality}, ${property.city}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
    },
  };
}

export default async function PropertyPage({
  params,
}: PropertyPageProps) {
  const { propertyId } = await params;

  const apiProperty = await getProperty(propertyId);

  if (!apiProperty) {
    notFound();
  }

  const property = adaptApiProperty(apiProperty);

  return <PropertyDetailClient property={property} />;
}
