
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import { Role } from "@/lib/generated/prisma/client";

export async function GET() {
  try {
    const { user, error } = await requireRole([Role.LANDLORD]);

    if (error || !user) {
      return NextResponse.json(
        {
          error:
            error === "UNAUTHORIZED"
              ? "Authentication required."
              : "Landlord access required.",
        },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const rentalRequests = await prisma.rentalRequest.findMany({
      where: {
        property: {
          ownerId: user.id,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        property: {
          select: {
            id: true,
            title: true,
            city: true,
            locality: true,
            rent: true,
            status: true,
            images: {
              orderBy: {
                sortOrder: "asc",
              },
              take: 1,
            },
          },
        },
      },
    });

    return NextResponse.json({
      rentalRequests,
      count: rentalRequests.length,
    });
  } catch (error) {
    console.error("Landlord rental requests GET error:", error);

    return NextResponse.json(
      { error: "Unable to fetch rental requests." },
      { status: 500 },
    );
  }
}
