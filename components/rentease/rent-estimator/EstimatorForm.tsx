
"use client";

import {
  Loader2,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { cn } from "@/lib/utils";

import {
  AMENITIES,
  CITIES,
  FURNISHING,
  PROPERTY_TYPES,
} from "@/lib/rentease-data";

import type {
  RentEstimatorValues,
} from "../RentEstimator";

interface EstimatorFormProps {
  values: RentEstimatorValues;
  loading: boolean;
  error: string | null;
  localities: string[];
  localityLoading: boolean;
  localityError: string | null;
  onChange: <
    K extends keyof RentEstimatorValues,
  >(
    key: K,
    value: RentEstimatorValues[K],
  ) => void;
  onToggleAmenity: (amenity: string) => void;
  onSubmit: (
    event: React.FormEvent<HTMLFormElement>,
  ) => void;
}

export function EstimatorForm({
  values,
  loading,
  error,
  localities,
  localityLoading,
  localityError,
  onChange,
  onToggleAmenity,
  onSubmit,
}: EstimatorFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="surface-panel p-6 sm:p-7"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="City">
          <Select
            value={values.city}
            onValueChange={(value) => {
              if (value !== null) onChange("city", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {CITIES.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Hyderabad Locality">
          <Select
            value={values.locality}
            onValueChange={(value) => {
              if (value !== null) onChange("locality", value);
            }}
            disabled={
              localityLoading ||
              localities.length === 0
            }
          >
            <SelectTrigger>
              <SelectValue
                placeholder={
                  localityLoading
                    ? "Loading localities..."
                    : "Select locality"
                }
              />
            </SelectTrigger>

            <SelectContent>
              {localities.map((locality) => (
                <SelectItem
                  key={locality}
                  value={locality}
                >
                  {locality}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {localityError && (
            <p className="text-xs text-destructive">
              {localityError}
            </p>
          )}
        </Field>

        <Field label="Property Type">
          <Select
            value={values.type}
            onValueChange={(value) => {
              if (value !== null) onChange("type", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {PROPERTY_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Bedrooms">
          <Select
            value={values.beds}
            onValueChange={(value) => {
              if (value !== null) onChange("beds", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {["1", "2", "3", "4", "5"].map(
                (number) => (
                  <SelectItem
                    key={number}
                    value={number}
                  >
                    {number} BHK
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Bathrooms">
          <Select
            value={values.baths}
            onValueChange={(value) => {
              if (value !== null) onChange("baths", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {["1", "2", "3", "4"].map(
                (number) => (
                  <SelectItem
                    key={number}
                    value={number}
                  >
                    {number}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Area (sq ft)">
          <Input
            inputMode="numeric"
            value={values.area}
            onChange={(event) =>
              onChange(
                "area",
                event.target.value.replace(
                  /[^0-9]/g,
                  "",
                ),
              )
            }
            placeholder="1250"
          />
        </Field>

        <Field label="Floor number">
          <Input
            type="number"
            min="0"
            step="1"
            value={values.floor}
            onChange={(event) =>
              onChange("floor", event.target.value)
            }
            placeholder="2"
          />
        </Field>

        <Field label="Property age (years)">
          <Input
            type="number"
            min="0"
            step="1"
            value={values.propertyAge}
            onChange={(event) =>
              onChange(
                "propertyAge",
                event.target.value,
              )
            }
            placeholder="5"
          />
        </Field>

        <Field label="Furnishing">
          <Select
            value={values.furnishing}
            onValueChange={(value) => {
              if (value !== null) onChange("furnishing", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {FURNISHING.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Parking">
          <Select
            value={values.parking}
            onValueChange={(value) => {
              if (value !== null) onChange("parking", value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="BOTH">
                Two-wheeler and four-wheeler
              </SelectItem>
              <SelectItem value="TWO_WHEELER">
                Two-wheeler only
              </SelectItem>
              <SelectItem value="FOUR_WHEELER">
                Four-wheeler only
              </SelectItem>
              <SelectItem value="NONE">
                No parking
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="Listed rent (optional)"
          className="sm:col-span-2"
        >
          <Input
            inputMode="numeric"
            value={values.listedRent}
            onChange={(event) =>
              onChange(
                "listedRent",
                event.target.value.replace(
                  /[^0-9]/g,
                  "",
                ),
              )
            }
            placeholder="18000"
          />
        </Field>
      </div>

      <div className="mt-6">
        <Label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Amenities
        </Label>

        <div className="mt-3 flex flex-wrap gap-2">
          {AMENITIES.map((amenity) => {
            const active =
              values.amenities.includes(amenity);

            return (
              <label
                key={amenity}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary/40 bg-accent text-accent-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/30",
                )}
              >
                <Checkbox
                  checked={active}
                  onCheckedChange={() =>
                    onToggleAmenity(amenity)
                  }
                  className="size-3.5"
                />

                {amenity}
              </label>
            );
          })}

          <label
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              values.swimmingPool
                ? "border-primary/40 bg-accent text-accent-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/30",
            )}
          >
            <Checkbox
              checked={values.swimmingPool}
              onCheckedChange={(checked) =>
                onChange(
                  "swimmingPool",
                  checked === true,
                )
              }
              className="size-3.5"
            />
            Swimming Pool
          </label>
        </div>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        The current machine-learning model supports
        Hyderabad localities only. Property type is
        collected for display but is not a model input.
      </p>

      {error ? (
        <p
          role="alert"
          className="mt-5 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="mt-6 w-full"
        disabled={
          loading ||
          localityLoading ||
          localities.length === 0
        }
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Sparkles className="size-4" />
        )}

        {loading
          ? "Analysing comparable listings…"
          : "Estimate Rent"}
      </Button>
    </form>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </Label>

      {children}
    </div>
  );
}
