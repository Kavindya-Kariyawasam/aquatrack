import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/jwt";
import dbConnect from "@/lib/mongodb";
import { notifyQuietly } from "@/lib/notifications";
import SetRequest from "@/models/SetRequest";
import TrainingSet from "@/models/TrainingSet";
import User from "@/models/User";

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();

    const isManager = authUser.role === "admin" || authUser.role === "coach";
    const query = isManager ? {} : { userId: authUser.userId };

    const requests = await SetRequest.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({ success: true, requests });
  } catch (error) {
    console.error("Set request GET error:", error);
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
    const type = String(body.type || "")
      .trim()
      .toLowerCase();
    const message = String(body.message || "")
      .trim()
      .slice(0, 500);

    if (type !== "swimming" && type !== "land") {
      return NextResponse.json({ error: "Invalid set type" }, { status: 400 });
    }

    if (!message) {
      return NextResponse.json(
        { error: "Request message is required" },
        { status: 400 },
      );
    }

    await dbConnect();

    const user = await User.findById(authUser.userId)
      .select("profile email")
      .lean();
    const profile = user?.profile as {
      callingName?: string;
      fullName?: string;
    };
    const userName =
      profile?.callingName ||
      profile?.fullName ||
      user?.email ||
      authUser.email;

    const requestDoc = await SetRequest.create({
      userId: authUser.userId,
      userName,
      type,
      message,
      status: "pending",
    });

    return NextResponse.json(
      { success: true, request: requestDoc },
      { status: 201 },
    );
  } catch (error) {
    console.error("Set request POST error:", error);
    return NextResponse.json(
      { error: "Failed to create set request" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (authUser.role !== "admin" && authUser.role !== "coach") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const requestId = String(body.requestId || "").trim();
    const incomingStatus = String(body.status || "").trim();
    const response = String(body.response || "")
      .trim()
      .slice(0, 500);
    const personalSetContent = String(body.personalSetContent || "")
      .trim()
      .slice(0, 6000);

    if (!requestId) {
      return NextResponse.json(
        { error: "requestId is required" },
        { status: 400 },
      );
    }

    if (!["pending", "approved", "fulfilled"].includes(incomingStatus)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    await dbConnect();

    const existingRequest = await SetRequest.findById(requestId).lean();
    if (!existingRequest) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    const managerProfile = await User.findById(authUser.userId)
      .select("profile email")
      .lean();
    const managerDisplayName =
      (managerProfile?.profile as { callingName?: string; fullName?: string })
        ?.callingName ||
      (managerProfile?.profile as { callingName?: string; fullName?: string })
        ?.fullName ||
      managerProfile?.email ||
      authUser.email;

    let privateSet = null;
    let status = incomingStatus;

    if (personalSetContent) {
      status = "fulfilled";

      privateSet = await TrainingSet.findOneAndUpdate(
        {
          isPrivate: true,
          assignedToUserId: existingRequest.userId,
          type: existingRequest.type,
        },
        {
          $set: {
            type: existingRequest.type,
            date: new Date(),
            content: personalSetContent,
            postedBy: authUser.userId,
            postedByName: managerDisplayName,
            isAIGenerated: false,
            isPrivate: true,
            assignedToUserId: existingRequest.userId,
            assignedToUserName: existingRequest.userName,
            sourceRequestId: String(existingRequest._id),
          },
        },
        { new: true, upsert: true },
      ).lean();
    }

    const updated = await SetRequest.findByIdAndUpdate(
      requestId,
      {
        $set: {
          status,
          // Changing only the status keeps the response already written.
          ...("response" in body ? { response } : {}),
          fulfilledBy: status === "fulfilled" ? authUser.userId : "",
        },
      },
      { new: true },
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    if (privateSet) {
      await notifyQuietly(
        { userIds: [existingRequest.userId] },
        {
          title: "Your private training set is ready",
          message: `Posted by ${managerDisplayName}`,
          link: "/training",
        },
      );
    }

    return NextResponse.json({
      success: true,
      request: updated,
      privateSetPosted: Boolean(privateSet),
    });
  } catch (error) {
    console.error("Set request PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update set request" },
      { status: 500 },
    );
  }
}
