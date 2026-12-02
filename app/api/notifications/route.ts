import { isValidObjectId } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { isEmailConfigured, sendNotificationEmail } from "@/lib/email";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import {
  type Audience,
  createNotifications,
  findRecipients,
} from "@/lib/notifications";
import { createRateLimiter, sanitizeText } from "@/lib/security";
import Notification from "@/models/Notification";

// Sending an email to a whole team can take a while.
export const maxDuration = 60;

const sendLimiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return fail("Unauthorized", 401);

    await dbConnect();

    const unreadCount = await Notification.countDocuments({
      userId: user.userId,
      readAt: null,
    });
    const countOnly = req.nextUrl.searchParams.get("countOnly") === "1";
    const notifications = countOnly
      ? []
      : await Notification.find({ userId: user.userId })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean();

    return NextResponse.json(
      { success: true, unreadCount, notifications },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Notifications GET error:", error);
    return fail("Failed to load notifications", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return fail("Unauthorized", 401);
    if (user.role !== "admin" && user.role !== "coach") {
      return fail("Forbidden", 403);
    }
    if (!sendLimiter(user.userId).allowed) {
      return fail("Too many notifications. Wait a minute and try again.", 429);
    }

    const body = await req.json();
    const title = sanitizeText(body.title, 120).replace(/\s+/g, " ");
    const message = sanitizeText(body.message, 1000);
    const audience = String(body.audience || "");
    const viaApp = body.viaApp === true;
    const viaEmail = body.viaEmail === true;

    if (!title || !message) return fail("Title and message are required", 400);
    if (!["all", "swimmers", "coaches"].includes(audience)) {
      return fail("Choose who to notify", 400);
    }
    if (!viaApp && !viaEmail) return fail("Choose app, email or both", 400);
    if (viaEmail && !isEmailConfigured()) {
      return fail(
        "Email is not set up on the server yet. Send in the app only, or add the SMTP settings.",
        503,
      );
    }

    await dbConnect();

    const recipients = await findRecipients(audience as Audience);
    if (recipients.length === 0) return fail("Nobody matches that choice", 400);

    if (viaApp) {
      await createNotifications(
        recipients.map((recipient) => recipient.userId),
        { title, message },
      );
    }

    const emailed = viaEmail
      ? await sendNotificationEmail({
          recipients: recipients.map((recipient) => recipient.email),
          title,
          message,
        })
      : 0;

    return NextResponse.json({
      success: true,
      recipients: recipients.length,
      viaApp,
      viaEmail,
      emailed,
    });
  } catch (error) {
    console.error("Notifications POST error:", error);
    return fail("Failed to send notification", 500);
  }
}

// Marks one notification as read, or all of them when no id is given.
export async function PATCH(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return fail("Unauthorized", 401);

    const { notificationId } = await req.json();
    if (
      notificationId !== undefined &&
      (typeof notificationId !== "string" || !isValidObjectId(notificationId))
    ) {
      return fail("Notification not found", 404);
    }

    await dbConnect();
    await Notification.updateMany(
      {
        userId: user.userId,
        readAt: null,
        ...(notificationId ? { _id: notificationId } : {}),
      },
      { $set: { readAt: new Date() } },
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Notifications PATCH error:", error);
    return fail("Failed to update notifications", 500);
  }
}
