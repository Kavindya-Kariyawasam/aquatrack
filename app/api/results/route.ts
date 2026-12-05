import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import { parseResults } from "@/lib/resultsImport";
import MeetResult from "@/models/MeetResult";

const MAX_IMPORT_CHARACTERS = 500_000;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function GET(req: NextRequest) {
  try {
    if (!getUserFromRequest(req)) return fail("Unauthorized", 401);

    await dbConnect();
    const results = await MeetResult.find()
      .select("meetName meetYear gender eventName rank swimmerName time notes")
      .lean();

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error("Results GET error:", error);
    return fail("Failed to load results", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return fail("Unauthorized", 401);
    if (user.role !== "admin") return fail("Forbidden - Admin only", 403);

    const text = String((await req.json()).text || "");
    if (text.length > MAX_IMPORT_CHARACTERS) {
      return fail("That is too much text for one import", 400);
    }

    const parsed = parseResults(text);
    if ("error" in parsed) return fail(parsed.error, 400);

    await dbConnect();

    const importId = randomUUID();
    await MeetResult.insertMany(
      parsed.results.map((result) => ({
        ...result,
        importId,
        createdBy: user.userId,
      })),
    );

    // Importing a meet again replaces it. The old rows go only after the new
    // ones are saved, so a failed import never loses results.
    const meets = new Map(
      parsed.results.map(({ meetName, meetYear }) => [
        `${meetName}|${meetYear}`,
        { meetName, meetYear },
      ]),
    );
    await MeetResult.deleteMany({
      $or: Array.from(meets.values()),
      importId: { $ne: importId },
    });

    return NextResponse.json(
      { success: true, imported: parsed.results.length, meets: meets.size },
      { status: 201 },
    );
  } catch (error) {
    console.error("Results POST error:", error);
    return fail("Failed to import results", 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return fail("Unauthorized", 401);
    if (user.role !== "admin") return fail("Forbidden - Admin only", 403);

    const body = await req.json();
    const meetName = String(body.meetName || "");
    const meetYear = String(body.meetYear || "");
    if (!meetName || !meetYear) return fail("Meet and year are required", 400);

    await dbConnect();
    const { deletedCount } = await MeetResult.deleteMany({
      meetName,
      meetYear,
    });
    if (!deletedCount) return fail("No imported results for that meet", 404);

    return NextResponse.json({ success: true, deleted: deletedCount });
  } catch (error) {
    console.error("Results DELETE error:", error);
    return fail("Failed to delete results", 500);
  }
}
