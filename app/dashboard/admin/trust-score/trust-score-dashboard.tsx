
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type AssessmentSignal = {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  status: "AVAILABLE" | "UNAVAILABLE";
  explanation: string;
  warnings: string[];
};

type AssessmentRecord = {
  property: {
    id: string;
    title: string;
    city: string;
    locality: string;
    rent: number;
    status: string;
    updatedAt: string;
  };
  owner: {
    id: string;
    name: string;
    email: string;
  };
  assessment: {
    id: string;
    reliabilityScore: number;
    scoreStatus: "COMPLETE" | "PROVISIONAL";
    availableWeight: number;
    signals: AssessmentSignal[];
    estimatedRent: {
      low: number | null;
      mid: number | null;
      high: number | null;
    };
    listedRentOutsideRange: boolean;
    createdAt: string;
    propertyUpdatedAt: string;
    isCurrent: boolean;
    hasValidSignalStructure: boolean;
    requiresManualReview: boolean;
  };
};

type DashboardSummary = {
  total: number;
  averageScore: number;
  provisionalCount: number;
  manualReviewCount: number;
  staleCount: number;
  legacyCount: number;
  validCurrentCount: number;
};

type ApiResponse = {
  success: boolean;
  summary: DashboardSummary;
  records: AssessmentRecord[];
  message?: string;
  error?: string;
};

const initialSummary: DashboardSummary = {
  total: 0,
  averageScore: 0,
  provisionalCount: 0,
  manualReviewCount: 0,
  staleCount: 0,
  legacyCount: 0,
  validCurrentCount: 0,
};

function formatCurrency(value: number | null) {
  if (value === null) return "Unavailable";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Unknown";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({
  children,
  variant = "neutral",
}: {
  children: React.ReactNode;
  variant?: "success" | "warning" | "danger" | "neutral";
}) {
  const styles = {
    success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    warning: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    danger: "bg-red-500/10 text-red-700 dark:text-red-400",
    neutral: "bg-muted text-muted-foreground",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${styles[variant]}`}
    >
      {children}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string;
  value: number | string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

export default function TrustScoreDashboard() {
  const [data, setData] = useState<DashboardSummary>(initialSummary);
  const [records, setRecords] = useState<AssessmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [assessmentFilter, setAssessmentFilter] = useState("ALL");
  const [reviewFilter, setReviewFilter] = useState("ALL");

  const fetchAssessments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/admin/trust-score", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            result.error ||
            "Unable to load listing assessments.",
        );
      }

      setData(result.summary);
      setRecords(result.records);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading assessments.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAssessments();
  }, [fetchAssessments]);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        record.property.title.toLowerCase().includes(query) ||
        record.property.locality.toLowerCase().includes(query) ||
        record.property.city.toLowerCase().includes(query) ||
        record.owner.name.toLowerCase().includes(query) ||
        record.owner.email.toLowerCase().includes(query);

      const matchesPropertyStatus =
        statusFilter === "ALL" ||
        record.property.status === statusFilter;

      const matchesAssessment =
        assessmentFilter === "ALL" ||
        record.assessment.scoreStatus === assessmentFilter;

      const matchesReview =
        reviewFilter === "ALL" ||
        (reviewFilter === "REVIEW" &&
          record.assessment.requiresManualReview) ||
        (reviewFilter === "NO_REVIEW" &&
          !record.assessment.requiresManualReview);

      return (
        matchesSearch &&
        matchesPropertyStatus &&
        matchesAssessment &&
        matchesReview
      );
    });
  }, [
    records,
    search,
    statusFilter,
    assessmentFilter,
    reviewFilter,
  ]);

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="label-eyebrow">Admin workspace</p>

          <h1 className="mt-2 font-display text-2xl font-semibold">
            Listing Reliability
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Monitor property assessments, identify incomplete evaluations,
            and review listings that require additional verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAssessments()}
          disabled={loading}
          className="inline-flex items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh data"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            Failed to load assessments
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          <button
            type="button"
            onClick={() => void fetchAssessments()}
            className="mt-3 text-sm font-medium underline underline-offset-4"
          >
            Try again
          </button>
        </div>
      )}

      {/* Summary cards */}
      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">Assessment overview</h2>
          <span className="text-xs text-muted-foreground">
            {loading ? "Updating..." : `${data.total} total records`}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Total assessments"
            value={data.total}
            description="Properties with assessment records"
          />

          <SummaryCard
            label="Average reliability"
            value={`${data.averageScore}/100`}
            description={`Based on ${data.validCurrentCount} valid current assessments`}
          />

          <SummaryCard
            label="Manual review required"
            value={data.manualReviewCount}
            description="Records flagged for administrator attention"
          />

          <SummaryCard
            label="Provisional assessments"
            value={data.provisionalCount}
            description="Current assessments with unavailable price evaluation"
          />

          <SummaryCard
            label="Stale assessments"
            value={data.staleCount}
            description="Property data changed after assessment"
          />

          <SummaryCard
            label="Legacy records"
            value={data.legacyCount}
            description="Records without the expected signal structure"
          />

          <SummaryCard
            label="Valid current records"
            value={data.validCurrentCount}
            description="Current assessments with valid signals"
          />
        </div>
      </section>

      {/* Assessment table */}
      <section className="mt-10">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold">Property assessments</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Search and filter assessment records.
            </p>
          </div>

          <span className="text-sm text-muted-foreground">
            Showing {filteredRecords.length} of {records.length}
          </span>
        </div>

        {/* Filters */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search property, locality or owner..."
            className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="ALL">All property statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="PUBLISHED">Published</option>
            <option value="REJECTED">Rejected</option>
            <option value="RENTED">Rented</option>
          </select>

          <select
            value={assessmentFilter}
            onChange={(event) => setAssessmentFilter(event.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="ALL">All assessment types</option>
            <option value="COMPLETE">Complete</option>
            <option value="PROVISIONAL">Provisional</option>
          </select>

          <select
            value={reviewFilter}
            onChange={(event) => setReviewFilter(event.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="ALL">All review states</option>
            <option value="REVIEW">Manual review required</option>
            <option value="NO_REVIEW">No manual review flag</option>
          </select>
        </div>

        {/* Loading */}
        {loading && records.length === 0 && (
          <div className="mt-6 rounded-2xl border border-border p-10 text-center">
            <p className="text-sm text-muted-foreground">
              Loading assessment records...
            </p>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && filteredRecords.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center">
            <h3 className="font-medium">No matching assessments</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Try changing your search or filters.
            </p>
          </div>
        )}

        {/* Records */}
        {filteredRecords.length > 0 && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-border">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-4 font-medium">Property</th>
                    <th className="px-5 py-4 font-medium">Owner</th>
                    <th className="px-5 py-4 font-medium">Rent</th>
                    <th className="px-5 py-4 font-medium">Score</th>
                    <th className="px-5 py-4 font-medium">Assessment</th>
                    <th className="px-5 py-4 font-medium">Property status</th>
                    <th className="px-5 py-4 font-medium">Review</th>
                    <th className="px-5 py-4 font-medium">Updated</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-border">
                  {filteredRecords.map((record) => {
                    const assessment = record.assessment;
                    const property = record.property;

                    return (
                      <tr
                        key={assessment.id}
                        className="transition hover:bg-muted/30"
                      >
                        <td className="max-w-[260px] px-5 py-4">
                          <p className="truncate font-medium">
                            {property.title}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {property.locality}, {property.city}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-medium">{record.owner.name}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {record.owner.email}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                          {formatCurrency(property.rent)}
                        </td>

                        <td className="px-5 py-4">
                          <span className="font-semibold tabular-nums">
                            {assessment.reliabilityScore}/100
                          </span>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {assessment.availableWeight}% weight
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge
                            variant={
                              assessment.scoreStatus === "COMPLETE"
                                ? "success"
                                : "warning"
                            }
                          >
                            {assessment.scoreStatus}
                          </StatusBadge>

                          {!assessment.hasValidSignalStructure && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Legacy format
                            </p>
                          )}

                          {!assessment.isCurrent && (
                            <p className="mt-1 text-xs text-amber-600">
                              Stale
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge variant="neutral">
                            {property.status}
                          </StatusBadge>
                        </td>

                        <td className="px-5 py-4">
                          {assessment.requiresManualReview ? (
                            <StatusBadge variant="danger">
                              Required
                            </StatusBadge>
                          ) : (
                            <StatusBadge variant="success">
                              Not flagged
                            </StatusBadge>
                          )}

                          {assessment.listedRentOutsideRange && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Rent outside estimate
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-muted-foreground">
                          {formatDate(property.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Assessment detail cards */}
      {filteredRecords.length > 0 && (
        <section className="mt-10">
          <h2 className="font-semibold">Assessment breakdown</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect individual signals and estimated rent for each property.
          </p>

          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {filteredRecords.map((record) => {
              const assessment = record.assessment;

              return (
                <details
                  key={`details-${assessment.id}`}
                  className="group rounded-2xl border border-border bg-card"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {record.property.title}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {record.property.locality} ·{" "}
                        {assessment.reliabilityScore}/100
                      </p>
                    </div>

                    <span className="shrink-0 text-xs text-muted-foreground group-open:rotate-180">
                      ▼
                    </span>
                  </summary>

                  <div className="border-t border-border p-5">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Estimated low
                        </p>
                        <p className="mt-1 text-sm font-medium">
                          {formatCurrency(assessment.estimatedRent.low)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-muted-foreground">
                          Estimated midpoint
                        </p>
                        <p className="mt-1 text-sm font-medium">
                          {formatCurrency(assessment.estimatedRent.mid)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-muted-foreground">
                          Estimated high
                        </p>
                        <p className="mt-1 text-sm font-medium">
                          {formatCurrency(assessment.estimatedRent.high)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 space-y-4">
                      {assessment.signals.length === 0 ? (
                        <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
                          This is a legacy assessment. Individual signal
                          details are unavailable.
                        </p>
                      ) : (
                        assessment.signals.map((signal) => (
                          <div
                            key={signal.key}
                            className="border-t border-border pt-4 first:border-0 first:pt-0"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-medium">
                                {signal.label}
                              </p>

                              {signal.score === null ? (
                                <StatusBadge variant="warning">
                                  Unavailable
                                </StatusBadge>
                              ) : (
                                <span className="text-sm font-semibold tabular-nums">
                                  {signal.score}/100
                                </span>
                              )}
                            </div>

                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{
                                  width: `${signal.score ?? 0}%`,
                                }}
                              />
                            </div>

                            <p className="mt-2 text-xs text-muted-foreground">
                              {signal.explanation}
                            </p>

                            {signal.warnings.length > 0 && (
                              <ul className="mt-2 space-y-1">
                                {signal.warnings.map((warning, index) => (
                                  <li
                                    key={`${signal.key}-${index}`}
                                    className="text-xs text-amber-700 dark:text-amber-400"
                                  >
                                    • {warning}
                                  </li>
                                ))}
                              </ul>
                            )}

                            <p className="mt-2 text-xs text-muted-foreground">
                              Weight: {signal.weight}%
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
                      Assessment created: {formatDate(assessment.createdAt)}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </section>
      )}

      <p className="mt-8 text-xs text-muted-foreground">
        Reliability scores are assessment indicators, not proof of property
        ownership, listing authenticity, or fraud.
      </p>
    </main>
  );
}
