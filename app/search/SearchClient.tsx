
"use client";

import { useEffect, useMemo, useState } from "react";

import {
  Section,
  SectionHeading,
} from "@/components/rentease/Section";

import { SearchFilters } from "@/components/rentease/search/SearchFilters";
import { SearchResults } from "@/components/rentease/search/SearchResults";

import type { Property } from "@/lib/rentease-data";

type ApiProperty = {
  id: string;
  title: string;
  description: string;
  type: string;
  city: string;
  locality: string;
  rent: number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  amenities: string[];
  status: string;

  rentalUnits: {
    id: string;
    name: string;
    description: string | null;
    rent: number;
    status: string;
  }[];

  images: {
    id: string;
    url: string;
    storageKey?: string;
    sortOrder?: number;
  }[];

  owner: {
    id: string;
    name: string;
    createdAt: string;
  };

  latestAssessment: {
    trustScore: number;
    signals: {
      label: string;
      score: number;
    }[];
    estimatedRentLow: number;
    estimatedRentMid: number;
    estimatedRentHigh: number;
    propertyUpdatedAt?: string;
  } | null;
};

type SearchResultProperty = Property & {
  rentRange: {
    min: number;
    max: number;
  };
};

export interface SearchClientProps {
  initialCity?: string;
}

export interface SearchFiltersState {
  city: string;
  minRent: string;
  maxRent: string;
  type: string;
  beds: string;
  furnishing: string;
  minTrust: number;
  minArea: number;
  amenities: string[];
  lowerRisk: boolean;
}

function adaptApiProperty(
  property: ApiProperty,
): SearchResultProperty {
  const availableUnits = (property.rentalUnits ?? []).filter(
    (unit) => unit.status === "AVAILABLE",
  );

  const unitRents = availableUnits.map((unit) =>
    Number(unit.rent),
  );

  const minRent =
    unitRents.length > 0
      ? Math.min(...unitRents)
      : Number(property.rent);

  const maxRent =
    unitRents.length > 0
      ? Math.max(...unitRents)
      : Number(property.rent);

  const assessment = property.latestAssessment;

  const imageUrls =
    [...(property.images ?? [])]
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
      )
      .map((image) => image.url)
      .filter(Boolean);

  const mappedProperty: SearchResultProperty = {
    id: property.id,
    name: property.title,
    type: property.type,
    city: property.city,
    locality: property.locality,
    rent: minRent,
    beds: Number(property.bedrooms),
    baths: Number(property.bathrooms),
    area: Number(property.area),
    furnishing: property.furnishing as Property["furnishing"],
    trustScore: assessment?.trustScore ?? null,
    images: imageUrls.length
      ? imageUrls
      : [
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c",
      ],
    amenities: property.amenities ?? [],
    description: property.description ?? "",
    landlord: {
      name: property.owner?.name ?? "Property Owner",
      since: property.owner?.createdAt
        ? new Date(property.owner.createdAt)
          .getFullYear()
          .toString()
        : "Unknown",
      verifiedContact: false,
      responseTime: "Not available",
    },
    estimate: {
      low: assessment?.estimatedRentLow ?? minRent,
      high: assessment?.estimatedRentHigh ?? maxRent,
    },
    signals:
      assessment?.signals?.map((signal) => ({
        label: signal.label,
        score: signal.score,
        note: signal.label,
      })) ?? [],
    status: "Active",
    rentRange: {
      min: minRent,
      max: maxRent,
    },
  };

  return mappedProperty;
}

export default function SearchClient({
  initialCity,
}: SearchClientProps) {
  const [filters, setFilters] =
    useState<SearchFiltersState>({
      city: initialCity ?? "Any",
      minRent: "",
      maxRent: "",
      type: "Any",
      beds: "Any",
      furnishing: "Any",
      minTrust: 0,
      minArea: 500,
      amenities: [],
      lowerRisk: false,
    });

  const [properties, setProperties] =
    useState<SearchResultProperty[]>([]);

  const [showAdvanced, setShowAdvanced] =
    useState(false);

  const [searching, setSearching] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchProperties() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch("/api/properties", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            `Failed to fetch properties (${response.status}).`,
          );
        }

        const data: ApiProperty[] = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected properties API response.");
        }

        const adaptedProperties = data.map(adaptApiProperty);

        if (!cancelled) {
          setProperties(adaptedProperties);
        }
      } catch (err) {
        console.error("Search properties error:", err);

        if (!cancelled) {
          setError(
            "Unable to load properties. Please refresh and try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchProperties();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateFilter = <
    K extends keyof SearchFiltersState,
  >(
    key: K,
    value: SearchFiltersState[K],
  ) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const toggleAmenity = (amenity: string) => {
    setFilters((current) => ({
      ...current,
      amenities: current.amenities.includes(amenity)
        ? current.amenities.filter(
          (item) => item !== amenity,
        )
        : [...current.amenities, amenity],
    }));
  };

  const reset = () => {
    setFilters({
      city: "Any",
      minRent: "",
      maxRent: "",
      type: "Any",
      beds: "Any",
      furnishing: "Any",
      minTrust: 0,
      minArea: 500,
      amenities: [],
      lowerRisk: false,
    });

    setShowAdvanced(false);
  };

  const results = useMemo(() => {
    return properties.filter((property) => {
      if (
        filters.city !== "Any" &&
        property.city !== filters.city
      ) {
        return false;
      }

      if (
        filters.minRent &&
        property.rentRange.max < Number(filters.minRent)
      ) {
        return false;
      }

      if (
        filters.maxRent &&
        property.rentRange.min > Number(filters.maxRent)
      ) {
        return false;
      }

      if (
        filters.type !== "Any" &&
        property.type !== filters.type
      ) {
        return false;
      }

      if (
        filters.beds !== "Any" &&
        property.beds !== Number(filters.beds)
      ) {
        return false;
      }

      if (
        filters.furnishing !== "Any" &&
        property.furnishing !== filters.furnishing
      ) {
        return false;
      }
      if (filters.minTrust > 0) {
        if (
          property.trustScore === null ||
          property.trustScore < filters.minTrust
        ) {
          return false;
        }
      }

      if (filters.lowerRisk) {
        if (
          property.trustScore === null ||
          property.trustScore < 85
        ) {
          return false;
        }
      }

      if (property.area < filters.minArea) {
        return false;
      }


      if (
        filters.amenities.length > 0 &&
        !filters.amenities.every((amenity) =>
          property.amenities.includes(amenity),
        )
      ) {
        return false;
      }

      return true;
    });
  }, [properties, filters]);

  const runSearch = (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setSearching(true);

    setTimeout(() => {
      setSearching(false);
    }, 300);
  };

  return (
    <Section>
      <SectionHeading
        eyebrow="Search experience"
        title="Search rentals the way you actually decide."
        description="Combine the usual filters with listing-risk filters, so quality and price are weighed together."
      />

      {error && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[320px_1fr]">
        <SearchFilters
          filters={filters}
          showAdvanced={showAdvanced}
          onToggleAdvanced={() =>
            setShowAdvanced((current) => !current)
          }
          onUpdateFilter={updateFilter}
          onToggleAmenity={toggleAmenity}
          onReset={reset}
          onSubmit={runSearch}
        />

        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <p className="text-sm text-gray-500">
              Loading properties...
            </p>
          </div>
        ) : (
          <SearchResults
            results={results}
            searching={searching}
            onReset={reset}
          />
        )}
      </div>
    </Section>
  );
}
