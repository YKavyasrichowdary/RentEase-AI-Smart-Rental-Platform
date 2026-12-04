
"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Info } from "lucide-react";

import { Panel } from "@/components/rentease/DashboardShell";
import { TrustScoreRing } from "@/components/rentease/TrustScore";
import { Disclaimer } from "@/components/rentease/Section";
import { formatINR } from "@/lib/rentease-data";

interface AssessmentSignal {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  status: "AVAILABLE" | "UNAVAILABLE";
  explanation: string;
  warnings: string[];
}

interface Assessment {
  score: number;
  scoreStatus: "COMPLETE" | "PROVISIONAL";
  availableWeight: number;
  signals: AssessmentSignal[];
  issues: string[];
  estimate: {
    low: number;
    mid: number;
    high: number;
    typicalAbsoluteError?: number;
  } | null;
  listed: number;
}

interface AssessmentPanelProps {
  assessment: Assessment;
}

export function AssessmentPanel({
  assessment,
}: AssessmentPanelProps) {
  const isProvisional =
    assessment.scoreStatus === "PROVISIONAL";

  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 14,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
    >
      <Panel
        title="Listing Reliability Assessment"
        description="An automated assessment of the information provided in your listing."
      >
        {/* Overall score */}
        <div className="flex flex-col items-center">
          <TrustScoreRing
            score={assessment.score}
            size={168}
          />

          <p className="mt-3 text-sm font-semibold">
            Listing Reliability Score
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            {assessment.availableWeight}% of assessment weight available
          </p>

          {isProvisional && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-warm/35 bg-warm-soft px-3 py-2 text-xs">
              <Info className="size-4 shrink-0" />
              Provisional assessment — price assessment is unavailable.
            </div>
          )}
        </div>

        {/* Assessment signals */}
        <div className="mt-7">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground">
            Assessment breakdown
          </p>

          <ul className="mt-4 space-y-5">
            {assessment.signals.map((signal) => (
              <li key={signal.key}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {signal.label}
                    </p>
                    <p className="text-[0.6875rem] text-muted-foreground">
                      Weight: {signal.weight}%
                    </p>
                  </div>

                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {signal.status === "AVAILABLE" &&
                    signal.score !== null
                      ? `${signal.score}/100`
                      : "Unavailable"}
                  </span>
                </div>

                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-strong">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width:
                        signal.status === "AVAILABLE" &&
                        signal.score !== null
                          ? `${signal.score}%`
                          : "0%",
                    }}
                  />
                </div>

                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {signal.explanation}
                </p>

                {signal.warnings.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {signal.warnings.map((warning) => (
                      <li
                        key={warning}
                        className="flex items-start gap-1.5 text-xs text-warm"
                      >
                        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                        {warning}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Rent estimate */}
        <div className="mt-7 rounded-xl border border-border bg-surface p-4">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground">
            ML-based rent estimate
          </p>

          {assessment.estimate ? (
            <>
              <p className="mt-1.5 font-display text-lg font-semibold">
                {formatINR(assessment.estimate.low)}
                {" – "}
                {formatINR(assessment.estimate.high)}
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Estimated midpoint:{" "}
                {formatINR(assessment.estimate.mid)}
              </p>

              <p className="mt-3 text-xs text-muted-foreground">
                Your listed rent:{" "}
                <span className="font-semibold text-foreground">
                  {formatINR(assessment.listed)}
                </span>
              </p>

              {assessment.estimate.typicalAbsoluteError !==
                undefined && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Historical typical absolute prediction error:{" "}
                  {formatINR(
                    assessment.estimate.typicalAbsoluteError,
                  )}
                </p>
              )}
            </>
          ) : (
            <div className="mt-2">
              <p className="text-sm font-medium">
                Rent estimate unavailable
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                The prediction service could not provide an estimate.
                The other assessment signals are still available.
                Manual rent review is recommended.
              </p>
            </div>
          )}
        </div>

        {/* Additional issues */}
        {assessment.issues.length > 0 ? (
          <div className="mt-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-warm">
              <AlertTriangle className="size-3.5" />
              Needs attention
            </p>

            <ul className="mt-3 space-y-2">
              {assessment.issues.map((issue) => (
                <li
                  key={issue}
                  className="rounded-lg border border-warm/35 bg-warm-soft px-3 py-2 text-xs"
                >
                  {issue}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-5 rounded-lg border border-primary/25 bg-accent px-3 py-2 text-xs">
            No additional issues were reported.
          </p>
        )}

        {/* Disclaimer */}
        <div className="mt-5">
          <Disclaimer>
            The Listing Reliability Score evaluates the completeness
            and consistency of submitted listing information. It
            does not verify landlord identity, property ownership,
            title, physical address, or photo authenticity. Rent
            estimates are model-generated estimates, not guaranteed
            market prices. Admin verification may still be required
            before publication.
          </Disclaimer>
        </div>
      </Panel>
    </motion.div>
  );
}
