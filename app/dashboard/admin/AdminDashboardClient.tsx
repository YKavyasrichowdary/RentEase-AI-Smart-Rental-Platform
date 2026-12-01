
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Panel,
  StatCard,
} from "@/components/rentease/DashboardShell";
import {
  RiskChip,
  TrustScoreRing,
} from "@/components/rentease/TrustScore";
import { Disclaimer } from "@/components/rentease/Section";
import { formatINR, riskBand } from "@/lib/rentease-data";

type Assessment = {
  trustScore: number;
  signals: unknown;
  estimatedRentLow: string | number;
  estimatedRentMid: string | number;
  estimatedRentHigh: string | number;
  listedRentOutsideRange: boolean;
  propertyUpdatedAt: string;
};

type PropertyImage = {
  id: string;
  url: string;
  sortOrder: number;
};

type AdminProperty = {
  id: string;
  title: string;
  description: string;
  type: string;
  city: string;
  locality: string;
  rent: string | number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  amenities: string[];
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  images: PropertyImage[];
  assessments: Assessment[];
};

type Decision = "APPROVE" | "REJECT";

function getScore(property: AdminProperty) {
  return property.assessments[0]?.trustScore ?? 0;
}

export default function AdminDashboardClient() {
  const [properties, setProperties] = useState<AdminProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<AdminProperty | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchProperties = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch("/api/admin/properties", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load submitted properties.");
      }

      setProperties(Array.isArray(data.properties) ? data.properties : []);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to load admin review queue.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchProperties();
  }, [fetchProperties]);

  const elevatedCount = properties.filter(
    (property) => riskBand(getScore(property)) === "elevated",
  ).length;

  const reviewCount = properties.filter(
    (property) => riskBand(getScore(property)) !== "low",
  ).length;

  const closeDialog = () => {
    if (saving) return;
    setSelected(null);
    setDecision(null);
    setReason("");
  };

  const handleDecision = async () => {
    if (!selected || !decision || saving) return;

    if (decision === "REJECT" && reason.trim().length < 10) {
      toast.error("Enter a rejection reason of at least 10 characters.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/properties/${selected.id}/decision`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: decision,
            ...(decision === "REJECT"
              ? { reason: reason.trim() }
              : {}),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to process property decision.");
      }

      toast.success(
        decision === "APPROVE"
          ? "Property approved and published."
          : "Property rejected successfully.",
      );

      setSelected(null);
      setDecision(null);
      setReason("");

      await fetchProperties(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to process property decision.",
      );
    } finally {
      setSaving(false);
    }
  };

 return (
  <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Admin Review Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Review submitted rental listings before publication.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => void fetchProperties(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
  <StatCard
    label="Pending Listings"
    value={loading ? "..." : properties.length}
    hint="Awaiting admin decision"
    tone="primary"
  />

  <StatCard
    label="Elevated Risk"
    value={loading ? "..." : elevatedCount}
    hint="Listings with elevated risk scores"
    tone="destructive"
  />

  <StatCard
    label="Needs Attention"
    value={loading ? "..." : reviewCount}
    hint="Listings requiring closer review"
    tone="warm"
  />
</div>

      <Panel
        title="Submitted Properties"
        description="Only properties awaiting an admin decision appear here."
      >
        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading submitted properties...
          </div>
        ) : properties.length === 0 ? (
          <div className="py-12 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
            <p className="font-medium">No pending properties</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Newly submitted listings will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Property</TableHead>
                  <TableHead>Landlord</TableHead>
                  <TableHead>Monthly Rent</TableHead>
                  <TableHead>Trust Score</TableHead>
                  <TableHead>Risk</TableHead>
                  <TableHead className="text-right">Review</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {properties.map((property) => {
                  const score = getScore(property);

                  return (
                    <TableRow key={property.id}>
                      <TableCell>
                        <div className="min-w-[180px]">
                          <p className="font-medium">{property.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {property.locality}, {property.city}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div>
                          <p>{property.owner.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {property.owner.email}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell>
                        {formatINR(Number(property.rent))}
                      </TableCell>

                      <TableCell>
                        <span className="font-semibold tabular-nums">
                          {score}/100
                        </span>
                      </TableCell>

                      <TableCell>
                        <RiskChip score={score} />
                      </TableCell>

                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelected(property)}
                        >
                          <Eye className="mr-2 h-4 w-4" />
                          Inspect
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      <Disclaimer>
        Trust Scores are heuristic screening indicators, not proof of property
        authenticity. Admins should independently review listing details and
        supporting evidence before approval.
      </Disclaimer>

      <Dialog
        open={!!selected}
        onOpenChange={(isOpen) => {
          if (!isOpen) closeDialog();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.title}</DialogTitle>
                <DialogDescription>
                  {selected.locality}, {selected.city} · Submitted for review
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border p-4">
                    <p className="mb-2 text-sm text-muted-foreground">
                      Trust Score
                    </p>
                    <TrustScoreRing score={getScore(selected)} />
                    <div className="mt-2">
                      <RiskChip score={getScore(selected)} />
                    </div>
                  </div>

                  <div className="rounded-lg border p-4 space-y-2">
                    <p className="text-sm text-muted-foreground">
                      Property details
                    </p>
                    <p>
                      <strong>Rent:</strong>{" "}
                      {formatINR(Number(selected.rent))}/month
                    </p>
                    <p>
                      <strong>Area:</strong> {selected.area} sq ft
                    </p>
                    <p>
                      <strong>Bedrooms:</strong> {selected.bedrooms}
                    </p>
                    <p>
                      <strong>Bathrooms:</strong> {selected.bathrooms}
                    </p>
                    <p>
                      <strong>Type:</strong> {selected.type}
                    </p>
                    <p>
                      <strong>Furnishing:</strong> {selected.furnishing}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 font-medium">Landlord information</h3>
                  <p className="text-sm">{selected.owner.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {selected.owner.email}
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 font-medium">Description</h3>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {selected.description}
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 font-medium">Property images</h3>
                  {selected.images.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No images uploaded.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {selected.images.map((image) => (
                        <a
                          key={image.id}
                          href={image.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <img
                            src={image.url}
                            alt="Property"
                            className="h-32 w-full rounded-md border object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 font-medium">Amenities</h3>
                  <p className="text-sm text-muted-foreground">
                    {selected.amenities.length
                      ? selected.amenities.join(", ")
                      : "No amenities listed."}
                  </p>
                </div>

                {selected.assessments[0] && (
                  <div className="rounded-lg border p-4 space-y-2">
                    <h3 className="font-medium">Rent assessment</h3>
                    <p className="text-sm">
                      Estimated range:{" "}
                      {formatINR(
                        Number(selected.assessments[0].estimatedRentLow),
                      )}
                      {" – "}
                      {formatINR(
                        Number(selected.assessments[0].estimatedRentHigh),
                      )}
                    </p>
                    <p className="text-sm">
                      Midpoint:{" "}
                      {formatINR(
                        Number(selected.assessments[0].estimatedRentMid),
                      )}
                    </p>
                    {selected.assessments[0].listedRentOutsideRange && (
                      <p className="text-sm font-medium text-amber-600">
                        Listed rent is outside the estimated range. Admin price
                        review is required.
                      </p>
                    )}
                  </div>
                )}

                {decision === "REJECT" && (
                  <div className="space-y-2">
                    <label
                      htmlFor="rejection-reason"
                      className="text-sm font-medium"
                    >
                      Rejection reason
                    </label>
                    <textarea
                      id="rejection-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={1000}
                      rows={4}
                      placeholder="Explain what the landlord needs to correct (at least 10 characters)."
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      {reason.trim().length}/1000 characters
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row">
                {decision ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDecision(null);
                        setReason("");
                      }}
                      disabled={saving}
                    >
                      Back
                    </Button>
                    <Button
                      variant={decision === "REJECT" ? "destructive" : "default"}
                      onClick={() => void handleDecision()}
                      disabled={
                        saving ||
                        (decision === "REJECT" &&
                          (reason.trim().length < 10 || reason.length > 1000))
                      }
                    >
                      {saving
                        ? "Processing..."
                        : decision === "APPROVE"
                          ? "Confirm approval"
                          : "Confirm rejection"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => setDecision("REJECT")}
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      Reject
                    </Button>
                    <Button
                      onClick={() => setDecision("APPROVE")}
                      disabled={
                        !selected.assessments[0] ||
                        selected.assessments[0].trustScore < 75 ||
                        new Date(selected.assessments[0].propertyUpdatedAt).getTime() !==
                          new Date(selected.updatedAt).getTime()
                      }
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Approve and publish
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
