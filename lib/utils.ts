import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type AttendanceStatus =
  | "present"
  | "absent"
  | "absent-requested"
  | "absent-approved"
  | "rejected";

export function normalizeAttendanceStatus(
  status: string | null | undefined,
): AttendanceStatus {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();

  if (normalized === "absent-unrequested") {
    return "absent";
  }

  if (
    normalized === "present" ||
    normalized === "absent" ||
    normalized === "absent-requested" ||
    normalized === "absent-approved" ||
    normalized === "rejected"
  ) {
    return normalized;
  }

  return "present";
}

// Convert time string to seconds for comparison
export function timeToSeconds(time: string): number {
  const parts = time.split(":");
  if (parts.length === 2) {
    // MM:SS.MS format
    const [minutes, seconds] = parts;
    return parseInt(minutes) * 60 + parseFloat(seconds);
  } else {
    // SS.MS format
    return parseFloat(time);
  }
}

// Format time for display
export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(2);

  if (mins > 0) {
    return `${mins}:${secs.padStart(5, "0")}`;
  }
  return secs;
}

// Calculate improvement percentage
export function calculateImprovement(oldTime: string, newTime: string): number {
  const oldSeconds = timeToSeconds(oldTime);
  const newSeconds = timeToSeconds(newTime);

  // Negative means improvement (faster time)
  return ((newSeconds - oldSeconds) / oldSeconds) * 100;
}

// Today's date (YYYY-MM-DD) in the user's own timezone. toISOString() is UTC,
// which is still "yesterday" in Sri Lanka until 5:30 AM.
export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function currentIsoMonth(): string {
  return todayIsoDate().slice(0, 7);
}

// Format date for display
export function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Get initials from name
export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// Validate email
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// Validate time format (MM:SS.MS or SS.MS)
export function isValidTimeFormat(time: string): boolean {
  const timeRegex = /^(\d{1,2}:[0-5]\d|\d{1,2})\.\d{2}$/;
  return timeRegex.test(time) && timeToSeconds(time) > 0;
}

// Nobody swims faster than this, so a quicker "time" is a typing mistake.
const MAX_SPEED_METRES_PER_SECOND = 2.6;

// Returns a message explaining what is wrong, or null when the time is fine.
export function getTimeError(event: string, time: string): string | null {
  if (!isValidTimeFormat(time)) {
    return "Enter the time as m:ss.hh (1:05.32) or ss.hh (26.45)";
  }

  const minimumSeconds = getEventDistance(event) / MAX_SPEED_METRES_PER_SECOND;
  if (timeToSeconds(time) < minimumSeconds) {
    return `${time} is too fast for ${event}. For 1 minute 5 seconds, type 1:05.00, not 1.05`;
  }

  return null;
}

// Validate NIC number (exactly 12 digits)
export function isValidNICNumber(nic: string): boolean {
  const nicRegex = /^\d{12}$/;
  return nicRegex.test(nic.trim());
}

// Validate University ID (6 digits followed by 1 English letter)
export function isValidUniversityId(id: string): boolean {
  const idRegex = /^\d{6}[a-zA-Z]$/;
  return idRegex.test(id.trim());
}

// Validate Batch (2 digits: 10-99)
export function isValidBatch(batch: string | number): boolean {
  const num = typeof batch === "string" ? parseInt(batch, 10) : batch;
  return !isNaN(num) && num >= 10 && num <= 99;
}

// "50 freestyle" -> "50 free", matching the event names in the team's sheets
export function toShortEventName(event: string): string {
  return event
    .replace("individual medley", "IM")
    .replace("freestyle", "free")
    .replace("backstroke", "back")
    .replace("breaststroke", "breast")
    .replace("butterfly", "fly");
}

// "50 free" -> "50 freestyle", the names used inside the app
export function toFullEventName(event: string): string {
  return event
    .trim()
    .replace(/\bim\b/i, "individual medley")
    .replace(/\bfree\b/i, "freestyle")
    .replace(/\bback\b/i, "backstroke")
    .replace(/\bbreast\b/i, "breaststroke")
    .replace(/\bfly\b/i, "butterfly");
}

// Quotes a CSV value. A leading = + - @ would run as a formula in a spreadsheet.
export function toCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

// Get event category
export function getEventCategory(event: string): string {
  if (event.includes("freestyle")) return "Freestyle";
  if (event.includes("backstroke")) return "Backstroke";
  if (event.includes("breaststroke")) return "Breaststroke";
  if (event.includes("butterfly")) return "Butterfly";
  if (event.includes("medley")) return "Individual Medley";
  return "Other";
}

// Get event distance
export function getEventDistance(event: string): number {
  const match = event.match(/\d+/);
  return match ? parseInt(match[0]) : 0;
}

// Sort events by distance and stroke
export function sortEvents(events: string[]): string[] {
  return [...events].sort((a, b) => {
    const catA = getEventCategory(a);
    const catB = getEventCategory(b);

    if (catA !== catB) {
      return catA.localeCompare(catB);
    }

    return getEventDistance(a) - getEventDistance(b);
  });
}
