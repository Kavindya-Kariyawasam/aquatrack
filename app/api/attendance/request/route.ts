import { NextRequest, NextResponse } from "next/server";
import { LEAVE_TYPES } from "@/lib/constants";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import { notifyQuietly } from "@/lib/notifications";
import { normalizeAttendanceStatus } from "@/lib/utils";
import Attendance from "@/models/Attendance";
import Settings from "@/models/Settings";

const WEEKDAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();

    const records = await Attendance.find({
      userId: authUser.userId,
      status: {
        $in: ["absent-requested", "absent-approved", "rejected"],
      },
    })
      .sort({ date: -1 })
      .lean();

    return NextResponse.json({ success: true, records });
  } catch (error) {
    console.error("Attendance request GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    const rawDates: unknown[] = Array.isArray(body.dates)
      ? body.dates
      : body.date
        ? [body.date]
        : [];
    const providedType = String(body.type || "")
      .trim()
      .toLowerCase();
    const leaveType = String(body.leaveType || "").trim();
    const reason = String(body.reason || "")
      .trim()
      .slice(0, 200);

    const normalizedDates = Array.from(
      new Set(
        rawDates
          .map((value: unknown) => String(value || "").trim())
          .filter((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)),
      ),
    );

    if (normalizedDates.length === 0) {
      return NextResponse.json(
        { error: "At least one valid date is required" },
        { status: 400 },
      );
    }

    await dbConnect();

    const settings = await Settings.findOne().sort({ updatedAt: -1 }).lean();

    if (!Object.prototype.hasOwnProperty.call(LEAVE_TYPES, leaveType)) {
      return NextResponse.json(
        { error: "Invalid leave type" },
        { status: 400 },
      );
    }

    if (leaveType === "other" && !reason) {
      return NextResponse.json(
        { error: "Reason is required for 'other' leave type" },
        { status: 400 },
      );
    }

    const holidays = (settings?.holidays || []) as Array<{
      date: Date | string;
      sessionType: "swimming" | "land" | "none";
    }>;

    const records: unknown[] = [];
    const failedDates: Array<{ date: string; error: string }> = [];

    for (const dateText of normalizedDates) {
      const date = new Date(dateText);
      if (Number.isNaN(date.getTime())) {
        failedDates.push({ date: dateText, error: "Invalid date" });
        continue;
      }

      let resolvedType = providedType;
      if (resolvedType !== "swimming" && resolvedType !== "land") {
        const weekdayKey = WEEKDAY_KEYS[date.getUTCDay()];
        const inferredType = settings?.weeklySchedule?.[weekdayKey];

        if (inferredType === "swimming" || inferredType === "land") {
          resolvedType = inferredType;
        } else {
          failedDates.push({
            date: dateText,
            error: "No scheduled practice session on selected date",
          });
          continue;
        }
      }

      // "none" means the holiday covers every session that day.
      const isHoliday = holidays.some(
        (holiday) =>
          new Date(holiday.date).toISOString().slice(0, 10) === dateText &&
          (holiday.sessionType === "none" ||
            holiday.sessionType === resolvedType),
      );
      if (isHoliday) {
        failedDates.push({
          date: dateText,
          error: "Cannot request leave on a holiday/no-practice day",
        });
        continue;
      }

      const sessionKey = { userId: authUser.userId, date, type: resolvedType };
      const existing = await Attendance.findOne(sessionKey).lean();

      // A request must not overwrite what a coach has already recorded.
      if (
        existing?.status === "present" ||
        existing?.status === "absent-approved"
      ) {
        failedDates.push({
          date: dateText,
          error:
            existing.status === "present"
              ? "You are already marked present for this session"
              : "Leave is already approved for this session",
        });
        continue;
      }

      const wasMarkedAbsent =
        normalizeAttendanceStatus(existing?.status) === "absent" ||
        existing?.previousStatus === "absent";

      const record = await Attendance.findOneAndUpdate(
        sessionKey,
        {
          $set: {
            status: "absent-requested",
            leaveType,
            reason,
            requestedAt: new Date(),
            previousStatus: wasMarkedAbsent ? "absent" : "",
          },
        },
        { upsert: true, new: true },
      ).lean();

      records.push(record);
    }

    if (records.length === 0) {
      return NextResponse.json(
        {
          error: failedDates[0]?.error || "Failed to submit leave request",
          failedDates,
        },
        { status: 400 },
      );
    }

    await notifyQuietly(
      { audience: "managers", exceptUserId: authUser.userId },
      {
        title: "New leave request",
        message: `${authUser.email} asked for leave for ${records.length} session${records.length > 1 ? "s" : ""}`,
        link: "/attendance",
      },
    );

    return NextResponse.json({
      success: true,
      records,
      submittedCount: records.length,
      failedCount: failedDates.length,
      failedDates,
    });
  } catch (error) {
    console.error("Attendance request POST error:", error);
    return NextResponse.json(
      { error: "Failed to submit leave request" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const attendanceId = String(body.attendanceId || "").trim();

    if (!attendanceId) {
      return NextResponse.json(
        { error: "attendanceId is required" },
        { status: 400 },
      );
    }

    await dbConnect();

    const record = await Attendance.findById(attendanceId).lean();
    if (!record) {
      return NextResponse.json(
        { error: "Leave request not found" },
        { status: 404 },
      );
    }

    const canManageAll = authUser.role === "admin" || authUser.role === "coach";
    const isOwner = record.userId === authUser.userId;

    if (!canManageAll && !isOwner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (record.status !== "absent-requested") {
      return NextResponse.json(
        {
          error:
            "This request has already been processed by admins and cannot be deleted",
        },
        { status: 409 },
      );
    }

    if (record.previousStatus === "absent") {
      await Attendance.findByIdAndUpdate(attendanceId, {
        $set: { status: "absent", previousStatus: "" },
        $unset: { leaveType: "", reason: "", requestedAt: "" },
      });
    } else {
      await Attendance.findByIdAndDelete(attendanceId);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Attendance request DELETE error:", error);
    return NextResponse.json(
      { error: "Failed to delete leave request" },
      { status: 500 },
    );
  }
}
