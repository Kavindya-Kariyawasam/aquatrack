import { timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import {
  hashResetCode,
  RESET_CODE_LENGTH,
  RESET_CODE_MAX_ATTEMPTS,
} from "@/lib/resetCode";
import {
  createRateLimiter,
  getRequestIdentifier,
  isStrongPassword,
  normalizeEmail,
} from "@/lib/security";
import User from "@/models/User";

const NO_STORE = { "Cache-Control": "no-store" };

const resetLimiter = createRateLimiter({
  maxRequests: 8,
  windowMs: 60_000,
});

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  try {
    const limit = resetLimiter(getRequestIdentifier(req));

    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many reset attempts. Try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds),
            ...NO_STORE,
          },
        },
      );
    }

    const body = await req.json();
    const email = normalizeEmail(body.email);
    const code = String(body.code || "").replace(/\s/g, "");
    const nextPassword = String(body.password || "");

    if (!email || !new RegExp(`^\\d{${RESET_CODE_LENGTH}}$`).test(code)) {
      return fail(
        `Enter your email and the ${RESET_CODE_LENGTH}-digit code`,
        400,
      );
    }

    // Checked before the code, so a weak password does not use up an attempt.
    if (!isStrongPassword(nextPassword)) {
      return fail(
        "Password must be 8+ chars and include uppercase, lowercase, number, and symbol",
        400,
      );
    }

    await dbConnect();

    // Counting the attempt and reading the code in one step means parallel
    // guesses cannot get past the limit.
    const user = await User.findOneAndUpdate(
      {
        email,
        resetPasswordToken: { $nin: ["", null] },
        resetPasswordExpires: { $gt: new Date() },
        resetPasswordAttempts: { $lt: RESET_CODE_MAX_ATTEMPTS },
      },
      { $inc: { resetPasswordAttempts: 1 } },
      { new: true },
    ).lean();

    const expected = Buffer.from(hashResetCode(email, code));
    const stored = Buffer.from(String(user?.resetPasswordToken || ""));
    const isMatch =
      stored.length === expected.length && timingSafeEqual(stored, expected);

    if (!user || !isMatch) {
      return fail(
        "That code is wrong or has expired. After 5 wrong tries you need a new code.",
        400,
      );
    }

    const updated = await User.findOneAndUpdate(
      { _id: user._id, resetPasswordToken: user.resetPasswordToken },
      {
        $set: {
          password: await bcrypt.hash(nextPassword, 12),
          resetPasswordToken: "",
          resetPasswordAttempts: 0,
        },
        $unset: { resetPasswordExpires: "" },
      },
    ).lean();

    if (!updated) {
      return fail("That code has already been used", 400);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successful. You can now sign in.",
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error("Reset password error:", error);
    return fail("Internal server error", 500);
  }
}
