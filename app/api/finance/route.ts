import { NextRequest, NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import { sanitizeText } from "@/lib/security";
import FinanceNote from "@/models/FinanceNote";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function getAdmin(req: NextRequest) {
  const user = getUserFromRequest(req);
  if (!user) return { denied: fail("Unauthorized", 401) };
  if (user.role !== "admin") return { denied: fail("Forbidden", 403) };
  return { user };
}

function parseEntry(body: Record<string, unknown>) {
  const title = sanitizeText(body.title, 120);
  const notes = sanitizeText(body.notes, 2000);
  const kind = String(body.kind || "");
  const dateText = String(body.date || "");
  const date = new Date(dateText);
  const amount = kind === "note" ? 0 : Number(body.amount);

  if (!title) return { error: "Title is required" };
  if (!["expense", "income", "note"].includes(kind)) {
    return { error: "Type must be expense, income or note" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText) || Number.isNaN(date.getTime())) {
    return { error: "A valid date is required" };
  }
  if (kind !== "note" && (!Number.isFinite(amount) || amount <= 0)) {
    return { error: "Enter an amount greater than 0" };
  }

  return {
    entry: {
      title,
      notes,
      kind: kind as "expense" | "income" | "note",
      date,
      amount: Math.round(amount * 100) / 100,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const { denied } = getAdmin(req);
    if (denied) return denied;

    await dbConnect();
    const entries = await FinanceNote.find()
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({ success: true, entries }, NO_STORE);
  } catch (error) {
    console.error("Finance GET error:", error);
    return fail("Failed to load finance notes", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = getAdmin(req);
    if (denied) return denied;

    const { entry, error } = parseEntry(await req.json());
    if (!entry) return fail(error, 400);

    await dbConnect();
    const created = await FinanceNote.create({
      ...entry,
      createdBy: user.userId,
    });

    return NextResponse.json({ success: true, entry: created }, { status: 201 });
  } catch (error) {
    console.error("Finance POST error:", error);
    return fail("Failed to save finance note", 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { denied } = getAdmin(req);
    if (denied) return denied;

    const body = await req.json();
    const entryId = String(body.entryId || "");
    if (!isValidObjectId(entryId)) return fail("Entry not found", 404);

    const { entry, error } = parseEntry(body);
    if (!entry) return fail(error, 400);

    await dbConnect();
    const updated = await FinanceNote.findByIdAndUpdate(
      entryId,
      { $set: entry },
      { new: true },
    ).lean();
    if (!updated) return fail("Entry not found", 404);

    return NextResponse.json({ success: true, entry: updated });
  } catch (error) {
    console.error("Finance PATCH error:", error);
    return fail("Failed to update finance note", 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { denied } = getAdmin(req);
    if (denied) return denied;

    const entryId = String((await req.json()).entryId || "");
    if (!isValidObjectId(entryId)) return fail("Entry not found", 404);

    await dbConnect();
    const deleted = await FinanceNote.findByIdAndDelete(entryId).lean();
    if (!deleted) return fail("Entry not found", 404);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Finance DELETE error:", error);
    return fail("Failed to delete finance note", 500);
  }
}
