
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import { Role } from "@/lib/generated/prisma/client";

export async function PATCH() {
  try {
    const { user, error } = await requireRole([Role.TENANT]);

    if (error || !user) {
      return NextResponse.json(
        { error: "Tenant authentication required." },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const result = await prisma.notification.updateMany({
      where: {
        userId: user.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return NextResponse.json({
      message: "All notifications marked as read.",
      updatedCount: result.count,
      unreadCount: 0,
    });
  } catch (error) {
    console.error("Mark all notifications as read error:", error);

    return NextResponse.json(
      { error: "Unable to update notifications." },
      { status: 500 },
    );
  }
}
