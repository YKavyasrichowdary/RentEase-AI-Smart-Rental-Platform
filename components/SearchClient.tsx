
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
    storageKey: string | null;
    sortOrder: number;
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
  apiProp: ApiProperty,
): SearchResultProperty {
  const availableUnits = apiProp.rentalUnits.filter(
    (unit) => unit.status === "AVAILABLE",
  );

  const rents = availableUnits.map((unit) =>
    Number(unit.rent),
  );

  const rentRange = {
    min: rents.length
      ? Math.min(...rents)
      : Number(apiProp.rent),
    max: rents.length
      ? Math.max(...rents)
      : Number(apiProp.rent),
  };

  const assessment = apiProp.latestAssessment;

  return {
    id: apiProp.id,
    name: apiProp.title,
    type: apiProp.type,
    city: apiProp.city,
    locality: apiProp.locality,
    rent: rentRange.min,
    beds: apiProp.bedrooms,
    baths: apiProp.bathrooms,
    area: apiProp.area,
    furnishing:
      (apiProp.furnishing as
        | "Unfurnished"
        | "Semi-furnished"
        | "Fully furnished") || "Semi-furnished",

    trustScore: assessment?.trustScore ?? null,

    images:
      apiProp.images.length > 0
        ? apiProp.images.map((image) => image.url)
        : [
            "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80",
          ],

    amenities: apiProp.amenities ?? [],
    description: apiProp.description,

    landlord: {
      name: apiProp.owner?.name || "Landlord",
      since: apiProp.owner?.createdAt
        ? new Date(apiProp.owner.createdAt)
            .getFullYear()
            .toString()
        : "2024",
      verifiedContact: true,
      responseTime: "< 1 hour",
    },

    estimate: {
      low:
        assessment?.estimatedRentLow ??
        rentRange.min,
      high:
        assessment?.estimatedRentHigh ??
        rentRange.max,
    },

    signals: (assessment?.signals ?? []).map(
      (signal) => ({
        label: signal.label,
        score: signal.score,
        note: signal.label,
      }),
    ),

    status: "Active",
    rentRange,
  };
}

export default function SearchClient({
  initialCity,
}: SearchClientProps) {
  const [properties, setProperties] = useState<
    SearchResultProperty[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchProperties() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch("/api/properties", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load properties.");
        }

        const data = await response.json();

        if (!cancelled) {
          setProperties(
            (data.properties ?? []).map(
              (property: ApiProperty) =>
                adaptApiProperty(property),
            ),
          );
        }
      } catch (err) {
        console.error("Search properties error:", err);

        if (!cancelled) {
          setError(
            "Unable to load properties. Please try again.",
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
        property.rent < Number(filters.minRent)
      ) {
        return false;
      }

      if (
        filters.maxRent &&
        property.rent > Number(filters.maxRent)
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

      if (property.area < filters.minArea) {
        return false;
      }

if (filters.lowerRisk) {
  if (
    property.trustScore === null ||
    property.trustScore < 85
  ) {
    return false;
  }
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

    // Filtering is already reactive.
    // No artificial delay is required.
    setSearching(false);
  };

  return (
    <Section>
      <SectionHeading
        eyebrow="Search experience"
        title="Search rentals the way you actually decide."
        description="Combine the usual filters with listing-risk filters, so quality and price are weighed together."
      />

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
          <p className="text-sm text-muted-foreground">
            Loading properties...
          </p>
        ) : error ? (
          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-6 text-center">
            <p className="text-sm text-destructive">
              {error}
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
