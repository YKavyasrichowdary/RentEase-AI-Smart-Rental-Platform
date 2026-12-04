
"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import { EstimatorForm } from "./rent-estimator/EstimatorForm";
import { EstimateResult } from "./rent-estimator/EstimateResult";

export type RentEstimateResult = {
  low: number;
  high: number;
  mid: number;
  typicalAbsoluteError: number;
};

export interface RentEstimatorValues {
  city: string;
  locality: string;
  type: string;
  beds: string;
  baths: string;
  area: string;
  floor: string;
  propertyAge: string;
  furnishing: string;
  parking: string;
  amenities: string[];
  swimmingPool: boolean;
  listedRent: string;
}

export function RentEstimator({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [values, setValues] =
    useState<RentEstimatorValues>({
      city: "Hyderabad",
      locality: "Kukatpally",
      type: "Apartment",
      beds: "2",
      baths: "2",
      area: "1250",
      floor: "2",
      propertyAge: "5",
      furnishing: "Semi-furnished",
      parking: "BOTH",
      amenities: ["Lift", "Security"],
      swimmingPool: false,
      listedRent: "18000",
    });

  const [localities, setLocalities] =
    useState<string[]>([]);
  const [localityLoading, setLocalityLoading] =
    useState(true);
  const [localityError, setLocalityError] =
    useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] =
    useState<string | null>(null);
  const [result, setResult] =
    useState<RentEstimateResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadLocalities() {
      try {
        setLocalityLoading(true);
        setLocalityError(null);

        const response = await fetch(
          "/api/ml/localities",
          { cache: "no-store" },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ?? "Unable to load localities.",
          );
        }

        if (!Array.isArray(data.localities)) {
          throw new Error(
            "The locality service returned invalid data.",
          );
        }

        if (!cancelled) {
          setLocalities(data.localities);

          if (
            !data.localities.includes(
              values.locality,
            ) &&
            data.localities.length > 0
          ) {
            setValues((current) => ({
              ...current,
              locality: data.localities[0],
            }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLocalityError(
            err instanceof Error
              ? err.message
              : "Unable to load supported localities.",
          );
        }
      } finally {
        if (!cancelled) {
          setLocalityLoading(false);
        }
      }
    }

    loadLocalities();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateValue = <
    K extends keyof RentEstimatorValues,
  >(
    key: K,
    value: RentEstimatorValues[K],
  ) => {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const toggleAmenity = (amenity: string) => {
    setValues((current) => ({
      ...current,
      amenities: current.amenities.includes(amenity)
        ? current.amenities.filter(
            (item) => item !== amenity,
          )
        : [...current.amenities, amenity],
    }));
  };

  const submit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (values.city !== "Hyderabad") {
      setError(
        "The current rent prediction model supports Hyderabad only.",
      );
      setResult(null);
      return;
    }

    const areaNum = Number(values.area);
    const bathroomNum = Number(values.baths);
    const floorNum = Number(values.floor);
    const ageNum = Number(values.propertyAge);

    if (!areaNum || areaNum < 150) {
      setError(
        "Enter a property area of at least 150 sq ft.",
      );
      return;
    }

    if (
      !values.locality ||
      !localities.includes(values.locality)
    ) {
      setError(
        "Select a supported Hyderabad locality.",
      );
      return;
    }

    if (
      !Number.isInteger(floorNum) ||
      floorNum < 0
    ) {
      setError("Enter a valid floor number.");
      return;
    }

    if (
      !Number.isInteger(ageNum) ||
      ageNum < 0
    ) {
      setError("Enter a valid property age.");
      return;
    }

    setError(null);
    setLoading(true);
    setResult(null);

    const bhkMap: Record<string, string> = {
      "1": "BHK1",
      "2": "BHK2",
      "3": "BHK3",
      "4": "BHK4",
      "5": "BHK4PLUS",
    };

    const furnishingMap: Record<string, string> = {
      "Unfurnished": "Unfurnished",
      "Semi-furnished": "Semi",
      "Fully furnished": "Full",
    };

    try {
      const response = await fetch(
        "/api/ml/rent-predict",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            locality: values.locality,
            property_size: areaNum,
            bathroom: bathroomNum,
            floor: floorNum,
            property_age: ageNum,
            bhk: bhkMap[values.beds],
            furnishing:
              furnishingMap[values.furnishing],
            parking: values.parking,
            gym: values.amenities.includes("Gym"),
            lift: values.amenities.includes("Lift"),
            swimmingPool: values.swimmingPool,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ??
            "Unable to calculate the rent estimate.",
        );
      }

      setResult({
        low: data.low,
        high: data.high,
        mid: data.predicted_rent,
        typicalAbsoluteError: data.typical_absolute_error,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while estimating rent.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        "grid gap-6",
        !compact &&
          "lg:grid-cols-[1.15fr_1fr] lg:gap-8",
      )}
    >
      <EstimatorForm
        values={values}
        loading={loading}
        error={error}
        localities={localities}
        localityLoading={localityLoading}
        localityError={localityError}
        onChange={updateValue}
        onToggleAmenity={toggleAmenity}
        onSubmit={submit}
      />

      <EstimateResult
        result={result}
        loading={loading}
        listedRent={
          Number(values.listedRent) || 0
        }
      />
    </div>
  );
}
