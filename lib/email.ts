import nodemailer from "nodemailer";

const BCC_BATCH_SIZE = 50;

function getMailer() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || "0");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !port || !user || !pass) {
    return null;
  }

  return {
    from: process.env.SMTP_FROM || user,
    transport: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    }),
  };
}

export function isEmailConfigured(): boolean {
  return getMailer() !== null;
}

export async function sendPasswordResetCode(payload: {
  to: string;
  code: string;
  minutes: number;
}) {
  const mailer = getMailer();

  if (!mailer) {
    console.warn("SMTP is not configured; password reset code was not sent.");
    // The code grants account access, so it must never reach production logs.
    if (process.env.NODE_ENV !== "production") {
      console.info(`Password reset code for ${payload.to}: ${payload.code}`);
    }
    return;
  }

  await mailer.transport.sendMail({
    from: mailer.from,
    to: payload.to,
    subject: "Your AquaTrack password reset code",
    text: `Your AquaTrack password reset code is ${payload.code}\n\nEnter it on the Reset Password page within ${payload.minutes} minutes. Never share this code with anyone.\n\nIf you did not ask for it, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #111;">
        <h2 style="margin-bottom: 12px;">AquaTrack password reset</h2>
        <p>Enter this code on the Reset Password page within ${payload.minutes} minutes:</p>
        <p style="font-size: 28px; font-weight: bold; letter-spacing: 4px;">${payload.code}</p>
        <p>Never share this code with anyone. If you did not ask for it, you can ignore this email.</p>
      </div>
    `,
  });
}

// Recipients go in BCC so that nobody sees anyone else's address. Returns how
// many addresses the mail server accepted the message for.
export async function sendNotificationEmail(payload: {
  recipients: string[];
  title: string;
  message: string;
}): Promise<number> {
  const mailer = getMailer();
  if (!mailer) return 0;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  let sent = 0;

  for (let i = 0; i < payload.recipients.length; i += BCC_BATCH_SIZE) {
    const batch = payload.recipients.slice(i, i + BCC_BATCH_SIZE);
    try {
      const result = await mailer.transport.sendMail({
        from: mailer.from,
        to: mailer.from,
        bcc: batch,
        subject: `AquaTrack: ${payload.title}`,
        text: `${payload.message || payload.title}${appUrl ? `\n\nOpen AquaTrack: ${appUrl}` : ""}`,
      });
      const rejected = new Set(
        (result.rejected || []).map((entry) =>
          (typeof entry === "string" ? entry : entry.address).toLowerCase(),
        ),
      );
      sent += batch.filter(
        (address) => !rejected.has(address.toLowerCase()),
      ).length;
    } catch (error) {
      console.error("Notification email batch failed:", error);
    }
  }

  return sent;
}
