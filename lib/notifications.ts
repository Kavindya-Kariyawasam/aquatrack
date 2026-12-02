import Notification from "@/models/Notification";
import User from "@/models/User";

export type Audience = "all" | "swimmers" | "coaches" | "managers";

export type NotificationContent = {
  title: string;
  message?: string;
  link?: string;
};

type Recipient = { _id: unknown; email: string };

// Swimmers waiting for approval cannot sign in, so they are left out.
export async function findRecipients(
  audience: Audience,
): Promise<Array<{ userId: string; email: string }>> {
  const swimmers = { role: "swimmer", isApproved: true };
  const query = {
    all: { $or: [swimmers, { role: { $in: ["coach", "admin"] } }] },
    swimmers,
    coaches: { role: "coach" },
    managers: { role: { $in: ["coach", "admin"] } },
  }[audience];

  const users = (await User.find(query).select("email").lean()) as Recipient[];
  return users.map((user) => ({ userId: String(user._id), email: user.email }));
}

export async function createNotifications(
  userIds: string[],
  content: NotificationContent,
) {
  if (userIds.length === 0) return;

  await Notification.insertMany(
    userIds.map((userId) => ({
      userId,
      title: content.title.slice(0, 120),
      message: (content.message || "").slice(0, 1000),
      link: content.link || "",
    })),
  );
}

// For notifications that follow another action. A failure here is logged and
// must not undo or hide the action that has already been saved.
export async function notifyQuietly(
  target: { userIds: string[] } | { audience: Audience; exceptUserId?: string },
  content: NotificationContent,
) {
  try {
    const userIds =
      "userIds" in target
        ? target.userIds
        : (await findRecipients(target.audience))
            .map((recipient) => recipient.userId)
            .filter((userId) => userId !== target.exceptUserId);

    await createNotifications(userIds, content);
  } catch (error) {
    console.error("Notification failed:", error);
  }
}
