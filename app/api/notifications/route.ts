
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import { Role } from "@/lib/generated/prisma/client";

export async function GET() {
  try {
    const { user, error } = await requireRole([Role.TENANT]);

    if (error || !user) {
      return NextResponse.json(
        { error: "Tenant authentication required." },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId: user.id,
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          isRead: true,
          readAt: true,
          rentalRequestId: true,
          propertyId: true,
          createdAt: true,
        },
      }),

      prisma.notification.count({
        where: {
          userId: user.id,
          isRead: false,
        },
      }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
      count: notifications.length,
    });
  } catch (error) {
    console.error("Fetch notifications error:", error);

    return NextResponse.json(
      { error: "Unable to fetch notifications." },
      { status: 500 },
    );
  }
}
