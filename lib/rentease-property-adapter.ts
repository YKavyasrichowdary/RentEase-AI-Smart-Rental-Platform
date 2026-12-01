
import type { Property } from "@/lib/rentease-data";

type ApiProperty = {
  id: string;
  title: string;
  description: string;
  type: string;
  city: string;
  locality: string;
  latitude: number | null;
  longitude: number | null;
  rent: number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  status: string;
  amenities?: string[];

    rentalUnits?: {
    id: string;
    name: string;
    description: string | null;
    rent: number;
    area: number | null;
    maxOccupants: number | null;
    status: string;
  }[];

  latestAssessment?: {
  trustScore: number;
  signals: unknown;
  estimatedRentLow: number;
  estimatedRentMid: number;
  estimatedRentHigh: number;
} | null;

  images: {
    id: string;
    url: string;
    storageKey: string | null;
    sortOrder: number;
  }[];

  owner: {
    id: string;
    name: string;
    createdAt: string | Date;
  };

  createdAt: string | Date;
  updatedAt: string | Date;
};

export function adaptApiProperty(
  property: ApiProperty,
): Property {
  const availableUnits = (property.rentalUnits ?? []).filter(
    (unit) => unit.status === "AVAILABLE",
  );

  const rents = availableUnits.map((unit) =>
    Number(unit.rent),
  );

  const listedRent =
    rents.length > 0
      ? Math.min(...rents)
      : Number(property.rent);

  const assessment = property.latestAssessment;

  return {
    id: property.id,
    name: property.title,
    type: property.type as Property["type"],
    city: property.city,
    locality: property.locality,
    rent: listedRent,
      rentalUnits: availableUnits.map((unit) => ({
      id: unit.id,
      name: unit.name,
      description: unit.description,
      rent: Number(unit.rent),
      area: unit.area,
      maxOccupants: unit.maxOccupants,
      status: unit.status,
    })),
    beds: property.bedrooms,
    baths: property.bathrooms,
    area: property.area,

    furnishing:
      property.furnishing as Property["furnishing"],

    trustScore: assessment?.trustScore ?? 0,

    images:
      property.images.length > 0
        ? [...property.images]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((image) => image.url)
        : [],

    amenities: property.amenities ?? [],

    description: property.description,

    landlord: {
      name: property.owner.name,
      since: new Date(property.owner.createdAt)
        .getFullYear()
        .toString(),
      verifiedContact: false,
      responseTime: "—",
    },

    estimate: {
      low: assessment?.estimatedRentLow ?? listedRent,
      high: assessment?.estimatedRentHigh ?? listedRent,
    },

    signals: Array.isArray(assessment?.signals)
  ? assessment.signals
      .filter(
        (signal): signal is {
          label: string;
          score: number;
        } =>
          typeof signal === "object" &&
          signal !== null &&
          "label" in signal &&
          "score" in signal &&
          typeof signal.label === "string" &&
          typeof signal.score === "number",
      )
      .map((signal) => ({
        label: signal.label,
        score: signal.score,
        note: signal.label,
      }))
  : [],

    status:
      property.status?.toLowerCase() === "pending_review" ||
      property.status?.toLowerCase() === "submitted"
        ? "Pending review"
        : property.status?.toLowerCase() === "needs_verification"
          ? "Needs verification"
          : "Active",
  };
}
