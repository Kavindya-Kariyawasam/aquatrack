import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getUserFromRequest } from "@/lib/jwt";
import {
  getCachedAuthMe,
  invalidateAuthMe,
  setCachedAuthMe,
} from "@/lib/authMeCache";
import User from "@/models/User";

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cached = getCachedAuthMe(authUser.userId);
    if (cached) {
      return NextResponse.json(cached);
    }

    await dbConnect();

    const user = await User.findById(authUser.userId)
      .select("email role isApproved profile")
      .lean();
    if (!user) {
      invalidateAuthMe(authUser.userId);
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const profile = user.profile as {
      fullName?: string;
      callingName?: string;
      gender?: "male" | "female" | "";
      mainEvents?: string[];
      extraEvents?: string[];
    };

    const payload = {
      success: true,
      user: {
        email: user.email,
        role: user.role,
        isApproved: Boolean(user.isApproved),
        name: profile?.callingName || profile?.fullName || "Swimmer",
        gender: profile?.gender || "",
        mainEvents: profile?.mainEvents || [],
        extraEvents: profile?.extraEvents || [],
      },
    };

    setCachedAuthMe(authUser.userId, payload);

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
