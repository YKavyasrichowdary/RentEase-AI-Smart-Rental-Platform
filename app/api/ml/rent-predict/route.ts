
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const ML_API_URL =
  process.env.ML_API_URL ?? "http://127.0.0.1:8000";



export async function GET() {
  try {
    const response = await fetch(`${ML_API_URL}/localities`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data.detail ?? "Unable to retrieve supported localities." },
        { status: response.status },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("ML locality lookup error:", error);

    return NextResponse.json(
      { error: "Unable to connect to the ML service." },
      { status: 503 },
    );
  }
}




export async function POST(request: Request) {
  try {
    const body = await request.json();

    const requiredFields = [
      "locality",
      "property_size",
      "bathroom",
      "floor",
      "bhk",
      "furnishing",
      "parking",
      "gym",
      "lift",
      "swimmingPool",
    ];

    for (const field of requiredFields) {
      if (body[field] === undefined || body[field] === null) {
        return NextResponse.json(
          { error: `Missing required field: ${field}` },
          { status: 400 },
        );
      }
    }

    if (
      typeof body.locality !== "string" ||
      typeof body.property_size !== "number" ||
      !Number.isFinite(body.property_size) ||
      body.property_size < 150 ||
      typeof body.bathroom !== "number" ||
      typeof body.floor !== "number" ||
      typeof body.bhk !== "string" ||
      typeof body.furnishing !== "string" ||
      typeof body.parking !== "string" ||
      typeof body.gym !== "boolean" ||
      typeof body.lift !== "boolean" ||
      typeof body.swimmingPool !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid property details." },
        { status: 400 },
      );
    }

    const upstreamResponse = await fetch(
      `${ML_API_URL}/predict`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      },
    );

    const data = await upstreamResponse.json();

    if (!upstreamResponse.ok) {
      return NextResponse.json(
        {
          error:
            data.detail ??
            data.error ??
            "ML prediction service rejected the request.",
        },
        { status: upstreamResponse.status },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("Rent prediction API error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error &&
          error.name === "TimeoutError"
            ? "Rent prediction service timed out."
            : "Unable to connect to the rent prediction service. Make sure the ML service is running.",
      },
      { status: 503 },
    );
  }
}
