"use client";

import Link from "next/link";

import {
  Bell,
  Plus,
  User,
  Check,
  X,
  Mail,
  Phone,
  Clock,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { useEffect, useState } from "react";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import {
  DashboardShell,
  Panel,
  StatCard,
} from "@/components/rentease/DashboardShell";

import {
  RiskChip,
} from "@/components/rentease/TrustScore";

import {
  PROPERTIES,
  formatINR,
  priceVerdict,
} from "@/lib/rentease-data";

const MINE = [
  PROPERTIES[0]!,
  PROPERTIES[1]!,
  PROPERTIES[4]!,
];



const NOTIFICATIONS = [
  {
    title: "Trust assessment updated",
    body: "Greenfield Court dropped to 68 — price consistency fell.",
  },
  {
    title: "New rental request",
    body: "Aarav Sharma requested Skyline Residency.",
  },
  {
    title: "Rent estimate refreshed",
    body: "Urban Nest range moved to ₹29,000–₹33,500.",
  },
];

type LandlordProperty = {
  id: string;
  title: string;
  description: string;
  type: string;
  city: string;
  locality: string;
  rent: number;
  rentalMode: string;
  roomPricingMode: string;
  rentalUnits: {
    id: string;
    name: string;
    description: string | null;
    rent: number | string;
    status: string;
  }[];
  area: number;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  amenities: string[];
  status: string;
  createdAt: string;
  updatedAt: string;
  images: {
    id: string;
    url: string;
    sortOrder: number;
  }[];
  latestAssessment: {
    trustScore: number;
    signals: unknown;
    estimatedRentLow: number;
    estimatedRentMid: number;
    estimatedRentHigh: number;
    listedRentOutsideRange: boolean;
    propertyUpdatedAt: string;
    createdAt: string;
  } | null;
};

type RentalRequest = {
  id: string;
  tenantId: string;
  propertyId: string;
  message: string | null;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  response: string | null;
  createdAt: string;
  updatedAt: string;
  tenant: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  property: {
    id: string;
    title: string;
    city: string;
    locality: string;
    rent: number | string;
    status: string;
    images: {
      id: string;
      url: string;
      sortOrder: number;
    }[];
  };
};
const validTabs = [
  "properties",
  "requests",
  "trust",
  "estimates",
  "notifications",
  "profile",
] as const;

type DashboardTab = (typeof validTabs)[number];

export default function LandlordDashboardClient() {
  const [properties, setProperties] = useState<LandlordProperty[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(true);
  const [propertiesError, setPropertiesError] = useState("");
  const [rentalRequests, setRentalRequests] = useState<RentalRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [requestsError, setRequestsError] = useState("");
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [requestActionError, setRequestActionError] = useState("");
  const [activeTab, setActiveTab] = useState<DashboardTab>("properties");
  useEffect(() => {
    let active = true;

    async function fetchProperties() {
      try {
        setLoadingProperties(true);
        setPropertiesError("");

        const response = await fetch("/api/landlord/properties", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load your properties.");
        }

        if (active) {
          setProperties(data.properties ?? []);
        }
      } catch (error) {
        if (active) {
          setPropertiesError(
            error instanceof Error
              ? error.message
              : "Something went wrong while loading properties."
          );
        }
      } finally {
        if (active) {
          setLoadingProperties(false);
        }
      }
    }

    fetchProperties();

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;

    async function fetchRentalRequests() {
      try {
        setLoadingRequests(true);
        setRequestsError("");

        const response = await fetch("/api/landlord/rental-requests", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load rental requests.");
        }

        if (active) {
          setRentalRequests(data.rentalRequests ?? []);
        }
      } catch (error) {
        if (active) {
          setRequestsError(
            error instanceof Error
              ? error.message
              : "Something went wrong while loading rental requests.",
          );
        }
      } finally {
        if (active) {
          setLoadingRequests(false);
        }
      }
    }

    fetchRentalRequests();

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    function syncTabFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");

      if (validTabs.includes(tab as DashboardTab)) {
        setActiveTab(tab as DashboardTab);
      } else {
        setActiveTab("properties");
      }
    }

    syncTabFromUrl();

    window.addEventListener("popstate", syncTabFromUrl);

    return () => {
      window.removeEventListener("popstate", syncTabFromUrl);
    };
  }, []);

  function handleTabChange(value: string) {
    if (!validTabs.includes(value as DashboardTab)) return;

    const tab = value as DashboardTab;
    setActiveTab(tab);

    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);

    window.history.pushState({}, "", url);
  }

  async function handleRentalRequest(requestId: string, action: "ACCEPT" | "REJECT") {
    try {
      setProcessingRequestId(requestId);
      setRequestActionError("");

      const response = await fetch(
        `/api/landlord/rental-requests/${requestId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Unable to ${action.toLowerCase()} request.`);
      }

      // Refresh rental requests so cancelled competing requests
      // and the final request status are reflected correctly.
      const requestsResponse = await fetch("/api/landlord/rental-requests", {
        cache: "no-store",
      });

      const requestsData = await requestsResponse.json();

      if (!requestsResponse.ok) {
        throw new Error(
          requestsData.error || "Request was updated, but the list could not refresh.",
        );
      }

      setRentalRequests(requestsData.rentalRequests ?? []);

      // Accepting a request changes the property status to RENTED.
      // Refresh the landlord's property list too.
      if (action === "ACCEPT") {
        const propertiesResponse = await fetch("/api/landlord/properties", {
          cache: "no-store",
        });

        const propertiesData = await propertiesResponse.json();

        if (propertiesResponse.ok) {
          setProperties(propertiesData.properties ?? []);
        }
      }
    } catch (error) {
      setRequestActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong while updating the request.",
      );
    } finally {
      setProcessingRequestId(null);
    }
  }

  const monthly = properties.reduce(
    (sum, property) => sum + property.rent,
    0
  );

  const currentAssessments = properties.filter(
    (property) =>
      property.latestAssessment &&
      new Date(property.latestAssessment.propertyUpdatedAt).getTime() ===
      new Date(property.updatedAt).getTime()
  );

  const averageTrustScore = currentAssessments.length
    ? Math.round(
      currentAssessments.reduce(
        (sum, property) =>
          sum + property.latestAssessment!.trustScore,
        0
      ) / currentAssessments.length
    )
    : "—";


  return (
    <DashboardShell
      role="Landlord"
      title="Your portfolio at a glance"
      subtitle="Listings, tenant requests and the intelligence RentEase generates for each property."
      nav={[
        {
          label: "Overview",
          href: "/dashboard/landlord",
        },
        {
          label: "Add Property",
          href: "/dashboard/landlord/add",
        },
        {
          label: "Properties",
          href: "/properties",
        },
        {
          label: "Rent Estimator",
          href: "/rent-estimator",
        },
      ]}
      actions={
        <Link
          href="/dashboard/landlord/add"
          className={buttonVariants()}
        >
          <Plus className="size-4" />
          Add Property
        </Link>
      }
    >
      {/* Stats */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My properties"
          value={loadingProperties ? "..." : properties.length}
          hint="All your property listings"
        />

        <StatCard
          label="Monthly rent listed"
          value={formatINR(monthly)}
          tone="primary"
        />

        <StatCard
          label="Open requests"
          value={
            loadingRequests
              ? "..."
              : rentalRequests.filter((request) => request.status === "PENDING").length
          }
          hint="Requests awaiting your response"
          tone="warm"
        />

        <StatCard
          label="Avg. Trust Score"
          value={loadingProperties ? "..." : averageTrustScore}
          hint={`${currentAssessments.length} current assessments`}
        />
      </div>

      {/* Dashboard Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="mt-8"
      >
        <TabsList className="flex-wrap">
          <TabsTrigger value="properties">
            My Properties
          </TabsTrigger>

          <TabsTrigger value="requests">
            Rental Requests
          </TabsTrigger>

          <TabsTrigger value="trust">
            Trust Scores
          </TabsTrigger>

          <TabsTrigger value="estimates">
            AI Rent Estimates
          </TabsTrigger>

          <TabsTrigger value="notifications">
            Notifications
          </TabsTrigger>

          <TabsTrigger value="profile">
            Profile
          </TabsTrigger>
        </TabsList>

        {/* ==================== */}
        {/* MY PROPERTIES */}
        {/* ==================== */}
        <TabsContent
          value="properties"
          className="mt-6"
        >
          <Panel
            title="My Properties"
            description="Everything you have listed on RentEase."
          >
            <div className="space-y-3">
              {loadingProperties ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Loading your properties...
                </p>
              ) : propertiesError ? (
                <p className="py-8 text-center text-sm text-destructive">
                  {propertiesError}
                </p>
              ) : properties.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="font-medium">You haven't added any properties yet.</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add your first property to start building your portfolio.
                  </p>
                  <Link
                    href="/dashboard/landlord/add"
                    className={buttonVariants({ className: "mt-4" })}
                  >
                    <Plus className="mr-2 size-4" />
                    Add Property
                  </Link>
                </div>
              ) : (
                properties.map((property) => {
                  const assessment = property.latestAssessment;
                  const rents =
                    property.rentalUnits?.length > 0
                      ? property.rentalUnits.map((unit) => Number(unit.rent))
                      : [Number(property.rent)];

                  const minRent = Math.min(...rents);
                  const maxRent = Math.max(...rents);

                  const hasCurrentAssessment =
                    assessment &&
                    new Date(assessment.propertyUpdatedAt).getTime() ===
                    new Date(property.updatedAt).getTime();

                  return (
                    <div
                      key={property.id}
                      className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface p-3"
                    >
                      {property.images[0]?.url ? (
                        <img
                          src={property.images[0].url}
                          alt={property.title}
                          loading="lazy"
                          className="size-16 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="grid size-16 place-items-center rounded-lg bg-muted text-xs text-muted-foreground">
                          No image
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{property.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {property.locality}, {property.city} · {property.bedrooms} BHK ·{" "}
                          {property.area} sqft
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-semibold">
                          {minRent === maxRent
                            ? formatINR(minRent)
                            : `${formatINR(minRent)} – ${formatINR(maxRent)}`}
                        </p>

                        {minRent !== maxRent && (
                          <p className="text-xs text-muted-foreground">
                            Monthly rent range
                          </p>
                        )}

                        <p className="text-xs text-muted-foreground capitalize">
                          {property.status.toLowerCase().replaceAll("_", " ")}
                        </p>
                      </div>
                      {hasCurrentAssessment ? (
                        <RiskChip score={assessment.trustScore} />
                      ) : (
                        <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                          Not assessed
                        </span>
                      )}

                      <Link
                        href={`/dashboard/landlord/properties/${property.id}`}
                        className={buttonVariants({ size: "sm", variant: "outline" })}
                      >
                        View
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
          </Panel>
        </TabsContent>

        {/* ==================== */}
        {/* RENTAL REQUESTS */}
        {/* ==================== */}
        <TabsContent value="requests" className="mt-6">
          <Panel
            title="Rental Requests"
            description="Review tenant enquiries and manage requests for your properties."
          >
            <div className="space-y-4">
              {requestActionError && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {requestActionError}
                </p>
              )}

              {loadingRequests ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Loading rental requests...
                </p>
              ) : requestsError ? (
                <p className="py-8 text-center text-sm text-destructive">
                  {requestsError}
                </p>
              ) : rentalRequests.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="font-medium">No rental requests yet.</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Tenant requests for your published properties will appear here.
                  </p>
                </div>
              ) : (
                rentalRequests.map((request) => {
                  const isProcessing = processingRequestId === request.id;

                  return (
                    <div
                      key={request.id}
                      className="rounded-xl border border-border bg-surface p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          {request.property.images[0]?.url ? (
                            <img
                              src={request.property.images[0].url}
                              alt={request.property.title}
                              className="size-16 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-xs text-muted-foreground">
                              No image
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="font-semibold">{request.tenant.name}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {request.property.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {request.property.locality}, {request.property.city}
                            </p>
                            <p className="mt-1 text-sm font-medium">
                              {formatINR(Number(request.property.rent))}/month
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${request.status === "PENDING"
                            ? "bg-amber-500/10 text-amber-700"
                            : request.status === "ACCEPTED"
                              ? "bg-emerald-500/10 text-emerald-700"
                              : request.status === "REJECTED"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-muted text-muted-foreground"
                            }`}
                        >
                          {request.status.charAt(0) +
                            request.status.slice(1).toLowerCase()}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-border pt-3">
                        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <Mail className="size-3.5" />
                            {request.tenant.email}
                          </span>

                          {request.tenant.phone && (
                            <span className="flex items-center gap-1.5">
                              <Phone className="size-3.5" />
                              {request.tenant.phone}
                            </span>
                          )}

                          <span className="flex items-center gap-1.5">
                            <Clock className="size-3.5" />
                            {new Date(request.createdAt).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>

                        {request.message && (
                          <div className="rounded-lg bg-background p-3">
                            <p className="text-xs font-semibold text-muted-foreground">
                              TENANT MESSAGE
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-sm">
                              {request.message}
                            </p>
                          </div>
                        )}

                        {request.response && (
                          <p className="text-sm text-muted-foreground">
                            **Response:** {request.response}
                          </p>
                        )}
                      </div>

                      {request.status === "PENDING" && (
                        <div className="mt-4 flex flex-wrap justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isProcessing}
                            onClick={() => handleRentalRequest(request.id, "REJECT")}
                          >
                            <X className="mr-1 size-4" />
                            Reject
                          </Button>

                          <Button
                            size="sm"
                            disabled={isProcessing}
                            onClick={() => handleRentalRequest(request.id, "ACCEPT")}
                          >
                            <Check className="mr-1 size-4" />
                            {isProcessing ? "Processing..." : "Accept"}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </Panel>
        </TabsContent>

        {/* ==================== */}
        {/* TRUST SCORES */}
        {/* ==================== */}
        <TabsContent
          value="trust"
          className="mt-6"
        >
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {properties.length === 0 ? (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
                {loadingProperties ? "Loading trust assessments..." : "No property assessments found."}
              </p>
            ) : (
              properties.map((property) => {
                const assessment = property.latestAssessment;
                const signals = Array.isArray(assessment?.signals)
                  ? (assessment.signals as { label: string; score: number }[])
                  : [];

                return (
                  <Panel
                    key={property.id}
                    title={property.title}
                    description={
                      assessment
                        ? `Trust Score ${assessment.trustScore}/100`
                        : "Not assessed yet"
                    }
                  >
                    {signals.length > 0 ? (
                      <ul className="space-y-2.5">
                        {signals.map((signal) => (
                          <li key={signal.label}>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium">{signal.label}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {signal.score}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-surface-strong">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${signal.score}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="py-4 text-xs text-muted-foreground">
                        No assessment data available. Generate an assessment from the Add/Edit Property page.
                      </p>
                    )}
                    <p className="mt-4 text-xs text-muted-foreground">
                      AI-assisted risk indicator. Improve the weakest signals to raise the score.
                    </p>
                  </Panel>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* ==================== */}
        {/* RENT ESTIMATES */}
        {/* ==================== */}
        <TabsContent
          value="estimates"
          className="mt-6"
        >
          <Panel
            title="AI Rent Estimates"
            description="Listed rent compared with the modelled range."
          >
            <div className="space-y-3">
              {properties.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {loadingProperties ? "Loading rent estimates..." : "No property estimates found."}
                </p>
              ) : (
                properties.map((property) => {
                  const assessment = property.latestAssessment;
                  const low = assessment?.estimatedRentLow;
                  const high = assessment?.estimatedRentHigh;
                  const rents =
                    property.rentalUnits?.length > 0
                      ? property.rentalUnits.map((unit) => Number(unit.rent))
                      : [Number(property.rent)];

                  const minRent = Math.min(...rents);
                  const maxRent = Math.max(...rents);

                  return (
                    <div
                      key={property.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {property.title}
                        </p>

                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {low && high
                            ? `Expected ${formatINR(low)} – ${formatINR(high)}`
                            : "Assessment required for estimate"}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-semibold">
                          {minRent === maxRent
                            ? `${formatINR(minRent)} listed`
                            : `${formatINR(minRent)} – ${formatINR(maxRent)} listed`}
                        </p>

                        <p className="text-xs text-muted-foreground">
                          {assessment?.listedRentOutsideRange
                            ? "Outside expected range"
                            : assessment
                              ? "Within expected range"
                              : "Not assessed"}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Panel>
        </TabsContent>

        {/* ==================== */}
        {/* NOTIFICATIONS */}
        {/* ==================== */}
        <TabsContent
          value="notifications"
          className="mt-6"
        >
          <Panel title="Notifications">
            <ul className="space-y-3">
              {NOTIFICATIONS.map(
                (notification) => (
                  <li
                    key={notification.title}
                    className="flex gap-3 rounded-xl border border-border bg-surface px-4 py-3"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Bell className="size-4" />
                    </span>

                    <div>
                      <p className="text-sm font-medium">
                        {notification.title}
                      </p>

                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {notification.body}
                      </p>
                    </div>
                  </li>
                ),
              )}
            </ul>
          </Panel>
        </TabsContent>

        {/* ==================== */}
        {/* PROFILE */}
        {/* ==================== */}
        <TabsContent
          value="profile"
          className="mt-6"
        >
          <Panel
            title="Profile"
            description="Details shown to tenants on your listings."
          >
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface p-5">
              <span className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
                <User className="size-5" />
              </span>

              <div className="flex-1">
                <p className="font-display text-base font-semibold">
                  Ravi Prakash
                </p>

                <p className="mt-0.5 text-xs text-muted-foreground">
                  Landlord since 2021 · Contact
                  verified · Usually replies
                  within 3 hours
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
              >
                Edit profile
              </Button>
            </div>
          </Panel>
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}