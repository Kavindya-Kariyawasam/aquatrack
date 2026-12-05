import { after, NextRequest, NextResponse } from "next/server";
import { sendPasswordResetCode } from "@/lib/email";
import dbConnect from "@/lib/mongodb";
import {
  generateResetCode,
  hashResetCode,
  RESET_CODE_COOLDOWN_MS,
  RESET_CODE_MINUTES,
} from "@/lib/resetCode";
import {
  createRateLimiter,
  getRequestIdentifier,
  isValidEmailFormat,
  normalizeEmail,
} from "@/lib/security";
import User from "@/models/User";

const forgotLimiter = createRateLimiter({
  maxRequests: 5,
  windowMs: 60_000,
});

export async function POST(req: NextRequest) {
  try {
    const limit = forgotLimiter(getRequestIdentifier(req));

    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const { email } = await req.json();
    const normalizedEmail = normalizeEmail(email);

    if (isValidEmailFormat(normalizedEmail)) {
      await dbConnect();

      const code = generateResetCode();
      const now = Date.now();

      // One code per minute per account. This stops inbox flooding and limits
      // how many codes someone can guess against.
      const user = await User.findOneAndUpdate(
        {
          email: normalizedEmail,
          $or: [
            { resetPasswordRequestedAt: null },
            {
              resetPasswordRequestedAt: {
                $lt: new Date(now - RESET_CODE_COOLDOWN_MS),
              },
            },
          ],
        },
        {
          $set: {
            resetPasswordToken: hashResetCode(normalizedEmail, code),
            resetPasswordExpires: new Date(now + RESET_CODE_MINUTES * 60_000),
            resetPasswordRequestedAt: new Date(now),
            resetPasswordAttempts: 0,
          },
        },
      ).lean();

      if (user) {
        // Sent after the response, so the reply takes the same time whether or
        // not the account exists.
        after(async () => {
          try {
            await sendPasswordResetCode({
              to: normalizedEmail,
              code,
              minutes: RESET_CODE_MINUTES,
            });
          } catch (mailError) {
            console.error("Password reset email failed:", mailError);
          }
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "If that email has an account, a reset code was sent.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
