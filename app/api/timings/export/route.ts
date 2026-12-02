import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import { timeToSeconds, toCsvCell, toShortEventName } from "@/lib/utils";
import Timing from "@/models/Timing";
import User from "@/models/User";

// Column order matches the "Time Trials" tab of the Squad & Training Hub sheet.
const COLUMNS = [
  "Date",
  "Trial / meet",
  "Swimmer",
  "Gender",
  "Faculty",
  "Event",
  "Time",
  "Seconds",
  "PB?",
  "Notes",
];

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (authUser.role !== "admin" && authUser.role !== "coach") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await dbConnect();

    const swimmers = await User.find({ role: "swimmer", isApproved: true })
      .select("email profile")
      .lean();
    const swimmerById = new Map(
      swimmers.map((swimmer) => [String(swimmer._id), swimmer]),
    );

    const timings = await Timing.find({
      userId: { $in: Array.from(swimmerById.keys()) },
    })
      .sort({ date: 1, createdAt: 1 })
      .lean();

    const bestSeconds = new Map<string, number>();
    for (const timing of timings) {
      const key = `${timing.userId}|${timing.event}`;
      const seconds = timeToSeconds(timing.time);
      bestSeconds.set(key, Math.min(bestSeconds.get(key) ?? seconds, seconds));
    }

    const rows = timings.map((timing) => {
      const swimmer = swimmerById.get(timing.userId);
      const profile = (swimmer?.profile || {}) as {
        callingName?: string;
        fullName?: string;
        gender?: string;
        faculty?: string;
      };
      const seconds = timeToSeconds(timing.time);
      const isBest =
        bestSeconds.get(`${timing.userId}|${timing.event}`) === seconds;

      return [
        new Date(timing.date).toISOString().slice(0, 10),
        timing.meetName || (timing.type === "meet" ? "Meet" : "Time trial"),
        profile.callingName || profile.fullName || swimmer?.email || "",
        profile.gender === "male" ? "M" : profile.gender === "female" ? "F" : "",
        (profile.faculty || "").replace(/^Faculty of /, ""),
        toShortEventName(timing.event),
        timing.time,
        seconds.toFixed(2),
        isBest ? "PB" : "",
        timing.notes || "",
      ];
    });

    const csv = [COLUMNS, ...rows]
      .map((row) => row.map(toCsvCell).join(","))
      .join("\r\n");

    // The BOM makes Excel read names with non-English letters correctly.
    return new NextResponse(`﻿${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="aquatrack-timings.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Timings export error:", error);
    return NextResponse.json(
      { error: "Failed to export timings" },
      { status: 500 },
    );
  }
}
