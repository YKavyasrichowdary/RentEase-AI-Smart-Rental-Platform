import { MapPin } from "lucide-react";

import {
  formatINR,
  type Property,
} from "@/lib/rentease-data";

interface PropertyOverviewProps {
  property: Property;
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
}

export function PropertyOverview({
  property,
  selectedUnitId,
  onSelectUnit,
}: PropertyOverviewProps) {
    const selectedUnit = property.rentalUnits?.find(
    (unit) => unit.id === selectedUnitId
  );
  return (
    <div className="mt-8">
      <span className="text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground">
        {property.type} · {property.status}
      </span>

      <h1 className="mt-2 font-display text-2xl font-semibold sm:text-[1.75rem]">
        {property.name}
      </h1>

      <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
        <MapPin className="size-4" />
        {property.locality}, {property.city}
      </p>

      <p className="mt-4 font-display text-2xl font-semibold">
        {formatINR(selectedUnit?.rent ?? property.rent)}

        <span className="ml-1.5 text-sm font-normal text-muted-foreground">
  {selectedUnit ? "/ month" : " / month (Starting at)"}
</span>
      </p>
      {property.rentalUnits && property.rentalUnits.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold">
            Available Rooms
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Select a room to view its monthly rent and request it.
          </p>

          <div className="mt-4 grid gap-3">
            {property.rentalUnits.map((unit) => (
              <button
                key={unit.id}
                type="button"
                onClick={() => onSelectUnit(unit.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${selectedUnitId === unit.id
                    ? "border-primary bg-primary/5"
                    : "border-border bg-card hover:border-primary/50"
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      {unit.name}
                    </h3>

                    {unit.description && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {unit.description}
                      </p>
                    )}
                  </div>

                  <span className="shrink-0 font-semibold">
                    {formatINR(unit.rent)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}/ month
                    </span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                  {unit.area !== null && (
                    <span>{unit.area} sq ft</span>
                  )}

                  {unit.maxOccupants !== null && (
                    <span>
                      Maximum occupancy: {unit.maxOccupants}
                    </span>
                  )}
                </div>

                <p className="mt-3 text-xs font-medium text-primary">
                  {selectedUnitId === unit.id
                    ? "Selected"
                    : "Select this room"}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}