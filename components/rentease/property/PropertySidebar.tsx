
"use client";

import { useEffect, useState } from "react";

import {
  Info,
  MessageSquare,
  ShieldCheck,
  Loader2,
} from "lucide-react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import {
  Disclaimer,
} from "@/components/rentease/Section";

import {
  TrustScoreRing,
} from "@/components/rentease/TrustScore";

import {
  formatINR,
  priceVerdict,
  type Property,
} from "@/lib/rentease-data";

import { cn } from "@/lib/utils";

interface PropertySidebarProps {
  property: Property;
  selectedUnitId: string | null;
}

export function PropertySidebar({
  property,
  selectedUnitId,
}: PropertySidebarProps) {
  const [requesting, setRequesting] = useState(false);
  const [attemptsUsed, setAttemptsUsed] = useState(0);
  const MAX_ATTEMPTS = 5;

  const selectedUnit = property.rentalUnits?.find(
    (unit) => unit.id === selectedUnitId
  );

  const displayedRent = selectedUnit?.rent ?? property.rent;

  const verdict = priceVerdict(
    displayedRent,
    property.estimate,
  );
  const [requestStatus, setRequestStatus] = useState<
    "PENDING" | "ACCEPTED" | "REJECTED" | null
  >(null);

  const [checkingRequest, setCheckingRequest] = useState(true);
  useEffect(() => {
    let cancelled = false;

    if (!selectedUnitId) {
      setAttemptsUsed(0);
      setRequestStatus(null);
      setCheckingRequest(false);

      return () => {
        cancelled = true;
      };
    }

    setCheckingRequest(true);

    async function checkExistingRequest() {
      try {
        const response = await fetch("/api/rental-requests", {
          cache: "no-store",
          credentials: "include",
        });

        if (!response.ok) return;

        const data = await response.json();

        const unitRequests = (data.rentalRequests ?? []).filter(
          (request: {
            propertyId?: string;
            rentalUnitId?: string;
            property?: { id: string };
            rentalUnit?: { id: string };
          }) => {
            const belongsToProperty =
              request.propertyId === property.id ||
              request.property?.id === property.id;

            const belongsToUnit =
              request.rentalUnitId === selectedUnitId ||
              request.rentalUnit?.id === selectedUnitId;

            return belongsToProperty && belongsToUnit;
          }
        );

        const latestRequest = unitRequests[0];

        const activeRequest = unitRequests.find(
          (request: { status: string }) =>
            ["PENDING", "ACCEPTED"].includes(request.status)
        );

        if (!cancelled) {
          setAttemptsUsed(latestRequest?.attemptsUsed ?? 0);
          setRequestStatus(activeRequest?.status ?? null);
        }
      } catch (error) {
        console.error("Checking rental request status failed:", error);
      } finally {
        if (!cancelled) {
          setCheckingRequest(false);
        }
      }
    }

    checkExistingRequest();

    return () => {
      cancelled = true;
    };
  }, [property.id, selectedUnitId]);

  const requestRental = async () => {
    if (!selectedUnitId) {
      return;
    }
    if (requesting) return;

    try {
      setRequesting(true);

      const response = await fetch("/api/rental-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          propertyId: property.id,
          rentalUnitId: selectedUnitId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          setAttemptsUsed(data.attemptsUsed ?? MAX_ATTEMPTS);

          toast.error(
            data.error || "You have reached the maximum request limit."
          );
          return;
        }

        if (response.status === 401) {
          toast.error("Please log in to request a rental.");
          return;
        }

        if (response.status === 403) {
          toast.error("Only tenants can request a rental.");
          return;
        }

        if (response.status === 409) {
          toast.error(
            data.error || "You already have an active request for this property.",
          );
          return;
        }

        throw new Error(
          data.error || "Unable to submit your rental request.",
        );
      }

      setRequestStatus("PENDING");

      if (typeof data.attemptsUsed === "number") {
        setAttemptsUsed(data.attemptsUsed);
      }

      toast.success("Rental request submitted!", {
        description: `${property.landlord.name} can now review your request.`,
      });
    } catch (error) {
      console.error("Rental request submission error:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setRequesting(false);
    }
  };

  const contactLandlord = () => {
    toast(
      "Contact feature is not available yet.",
      {
        description: "Direct landlord messaging has not been implemented.",
      },
    );
  };

  return (
    <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
      {/* Trust Score */}
      <div className="surface-panel p-6">
        <p className="label-eyebrow">
          Trust Score
        </p>

        <div className="mt-4 flex justify-center">
          <TrustScoreRing
            score={property.trustScore}
            size={168}
          />
        </div>

        <ul className="mt-6 space-y-2.5">
          {property.signals.map((signal) => (
            <li
              key={signal.label}
              className="flex items-start justify-between gap-3 text-xs"
            >
              <span className="font-medium">
                {signal.label}
              </span>

              <span className="tabular-nums text-muted-foreground">
                {signal.score}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-5">
          <Disclaimer>
            <span className="inline-flex items-start gap-1.5">
              <Info className="mt-0.5 size-3.5 shrink-0" />

              Trust Score is a heuristic risk indicator.
              It is not proof of ownership, legal title or
              tenancy eligibility. Listings with elevated
              risk can be flagged for further verification.
            </span>
          </Disclaimer>
        </div>
      </div>

      {/* Property Rent Benchmark */}
      <div className="surface-panel p-6">
        <p className="label-eyebrow">
          Property Rent Benchmark
        </p>

        <p className="mt-3 font-display text-2xl font-semibold">
          {property.estimate.low === property.estimate.high
            ? formatINR(property.estimate.low)
            : `${formatINR(property.estimate.low)} – ${formatINR(property.estimate.high)}`}
        </p>

        <p className="mt-1 text-xs text-muted-foreground">
          Estimated monthly rent for the entire property
        </p>

        <div className="mt-5 grid gap-2 text-sm">
          <div className="flex items-center justify-between rounded-lg bg-surface px-3 py-3">
            <span className="text-muted-foreground">
              Selected room rent
            </span>

            <span className="font-semibold">
              {formatINR(displayedRent)}
            </span>
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-3",
              verdict.tone === "low"
                ? "bg-accent text-accent-foreground"
                : verdict.tone === "moderate"
                  ? "bg-warm-soft"
                  : "bg-destructive/10 text-destructive",
            )}
          >
            <span className="font-medium">
              Price comparison
            </span>

            <span className="font-semibold">
              {verdict.label}
            </span>
          </div>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          This benchmark applies to the entire property. Individual room prices may vary depending on room type, occupancy and facilities.
        </p>
      </div>

      {/* Actions */}
      <div className="surface-panel space-y-3 p-6">
        <Button
          size="lg"
          className="w-full"
          onClick={requestRental}
          disabled={
            !selectedUnitId ||
            requesting ||
            checkingRequest ||
            requestStatus === "PENDING" ||
            requestStatus === "ACCEPTED" ||
            attemptsUsed >= MAX_ATTEMPTS
          }
        >
          {requesting || checkingRequest ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ShieldCheck className="size-4" />
          )}

          {checkingRequest
            ? "Checking Request..."
            : requesting
              ? "Submitting Request..."
              : requestStatus === "PENDING"
                ? "Request Sent"
                : requestStatus === "ACCEPTED"
                  ? "Request Accepted"
                  : attemptsUsed >= MAX_ATTEMPTS
                    ? "Request Limit Reached"
                    : !selectedUnitId
                      ? "Select a Room First"
                      : "Request Rental"}
        </Button>

        {!checkingRequest && (
          <p className="text-center text-xs text-muted-foreground">
            {!selectedUnitId
              ? "Select a room above to view your request attempts."
              : attemptsUsed >= MAX_ATTEMPTS
                ? "You have used all 5 rental request attempts for this room."
                : `${MAX_ATTEMPTS - attemptsUsed} of 5 rental request attempts remaining for this room.`}
          </p>
        )}

        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={contactLandlord}
        >
          <MessageSquare className="size-4" />
          Contact Landlord
        </Button>
      </div>
    </aside>
  );
}
