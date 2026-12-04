
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const ML_API_URL =
  process.env.ML_API_URL ?? "http://127.0.0.1:8000";

export async function GET() {
  try {
    const response = await fetch(
      `${ML_API_URL}/localities`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: "Unable to load supported localities." },
        { status: response.status },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("Locality API error:", error);

    return NextResponse.json(
      { error: "Unable to connect to the ML service." },
      { status: 503 },
    );
  }
}
