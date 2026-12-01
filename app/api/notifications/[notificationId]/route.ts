
import { NextRequest, NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/authorization";
import { Role } from "@/lib/generated/prisma/client";

interface RouteContext {
  params: Promise<{ notificationId: string }>;
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const { user, error } = await requireRole([Role.TENANT]);

    if (error || !user) {
      return NextResponse.json(
        { error: "Tenant authentication required." },
        { status: error === "UNAUTHORIZED" ? 401 : 403 },
      );
    }

    const { notificationId } = await params;

    if (!notificationId?.trim()) {
      return NextResponse.json(
        { error: "A valid notification ID is required." },
        { status: 400 },
      );
    }

    const notification = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId: user.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    if (notification.count === 0) {
      const existing = await prisma.notification.findFirst({
        where: {
          id: notificationId,
          userId: user.id,
        },
        select: {
          id: true,
          isRead: true,
        },
      });

      if (!existing) {
        return NextResponse.json(
          { error: "Notification not found." },
          { status: 404 },
        );
      }

      return NextResponse.json({
        message: "Notification is already marked as read.",
        notification: existing,
      });
    }

    return NextResponse.json({
      message: "Notification marked as read.",
      notification: {
        id: notificationId,
        isRead: true,
      },
    });
  } catch (error) {
    console.error("Mark notification as read error:", error);

    return NextResponse.json(
      { error: "Unable to update notification." },
      { status: 500 },
    );
  }
}
