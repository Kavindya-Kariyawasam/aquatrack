"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Check, Circle, Pencil, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { getAuthMeUser } from "@/lib/authMeClient";
import { DEFAULT_WEEKLY_SCHEDULE, LEAVE_TYPES } from "@/lib/constants";
import { currentIsoMonth, formatDate, todayIsoDate } from "@/lib/utils";

type Role = "swimmer" | "coach" | "admin";

type AttendanceRecord = {
  _id: string;
  userId: string;
  userName?: string;
  date: string;
  type: "swimming" | "land";
  status:
    | "present"
    | "rejected"
    | "absent-requested"
    | "absent-approved"
    | "absent";
  leaveType?: string;
  reason?: string;
};

type AttendanceSummaryRow = {
  userId: string;
  userName: string;
  approved: number;
  present: number;
  absent: number;
  pending: number;
  rejected: number;
  markedDates: number;
  byLeaveType: Record<string, number>;
};

type SettingsResponse = {
  settings?: {
    weeklySchedule?: Record<string, "swimming" | "land" | "none">;
    holidays?: Array<{
      date: string;
      reason?: string;
      sessionType: "swimming" | "land" | "none";
    }>;
    specialDates?: Array<{
      date: string;
      label?: string;
      category: "meet" | "trial" | "team-event" | "other";
      sessionType: "swimming" | "land" | "none";
    }>;
  };
};

type SpecialDateCategory = "meet" | "trial" | "team-event" | "other";

type SpecialDateItem = {
  date: string;
  label?: string;
  category: SpecialDateCategory;
  sessionType: "swimming" | "land" | "none";
};

type SwimmerOption = {
  _id: string;
  name: string;
};

type DaySummary = {
  present: number;
  approved: number;
  absent: number;
};

type SwimmerMonthSummary = {
  byLeaveType: Record<string, number>;
};

type LeaveLogFilter =
  | "all"
  | "absent-requested"
  | "absent-approved"
  | "rejected";
type AttendanceLogFilter = "all" | "present" | "absent" | "absent-approved";

type RejectResolution = "present" | "rejected";

const STATUS_STYLES: Record<string, string> = {
  "absent-requested": "text-yellow-300",
  "absent-approved": "text-green-400",
  rejected: "text-red-400",
  absent: "text-red-400",
  present: "text-blue-300",
};

const STATUS_LABELS: Record<string, string> = {
  present: "Present",
  "absent-approved": "Approved Leave",
  "absent-requested": "Pending Leave Request",
  rejected: "Rejected Leave",
  absent: "Absent",
};

const STATUS_SHORT_LABELS: Record<string, string> = {
  present: "P",
  "absent-approved": "AL",
  "absent-requested": "ABS",
  rejected: "RJ",
  absent: "ABS",
};

const STATUS_BADGE_STYLES: Record<string, string> = {
  "absent-requested": "bg-red-500/15 text-red-300 border-red-500/30",
  "absent-approved": "bg-green-500/15 text-green-300 border-green-500/30",
  rejected: "bg-red-500/15 text-red-300 border-red-500/30",
  absent: "bg-red-500/15 text-red-300 border-red-500/30",
  present: "bg-blue-500/15 text-blue-300 border-blue-500/30",
};

const SPECIAL_DATE_LABELS: Record<SpecialDateCategory, string> = {
  meet: "Meet",
  trial: "Trial",
  "team-event": "Team Event",
  other: "Special",
};

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

const WEEKDAY_LOOKUP = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

function toIsoDate(dateLike: Date | string) {
  if (typeof dateLike === "string") {
    const trimmed = dateLike.trim();
    const datePrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (datePrefixMatch) {
      return datePrefixMatch[1];
    }
  }

  return new Date(dateLike).toISOString().slice(0, 10);
}

export default function AttendancePage() {
  const [role, setRole] = useState<Role>("swimmer");
  const [isRoleLoaded, setIsRoleLoaded] = useState(false);
  const [date, setDate] = useState(todayIsoDate());
  const [selectedLeaveDates, setSelectedLeaveDates] = useState<string[]>([]);
  const [type, setType] = useState<"swimming" | "land">("swimming");
  const [leaveType, setLeaveType] = useState<keyof typeof LEAVE_TYPES>("exam");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaveFilterMode, setLeaveFilterMode] = useState<"all" | "month">(
    "all",
  );
  const [leaveMonth, setLeaveMonth] = useState(
    currentIsoMonth(),
  );

  const [monthFilter, setMonthFilter] = useState(
    currentIsoMonth(),
  );
  const [leaveLogsFilter, setLeaveLogsFilter] = useState<LeaveLogFilter>("all");
  const [attendanceLogsFilter, setAttendanceLogsFilter] =
    useState<AttendanceLogFilter>("all");
  const [summaryRows, setSummaryRows] = useState<AttendanceSummaryRow[]>([]);
  const [totalMarkedDates, setTotalMarkedDates] = useState(0);
  const [swimmerMonthSummary, setSwimmerMonthSummary] =
    useState<SwimmerMonthSummary | null>(null);
  const [calendarRecords, setCalendarRecords] = useState<AttendanceRecord[]>(
    [],
  );
  const [managerDate, setManagerDate] = useState(
    todayIsoDate(),
  );
  const [managerType, setManagerType] = useState<"swimming" | "land">(
    "swimming",
  );
  const [swimmers, setSwimmers] = useState<SwimmerOption[]>([]);
  const [isMarking, setIsMarking] = useState(false);
  const [markingButtonKey, setMarkingButtonKey] = useState<string | null>(null);
  const [overrideNoPractice, setOverrideNoPractice] = useState(false);
  const [leaveApprovalTarget, setLeaveApprovalTarget] =
    useState<SwimmerOption | null>(null);
  const [leaveApprovalAttendanceId, setLeaveApprovalAttendanceId] = useState<
    string | null
  >(null);
  const [leaveApprovalType, setLeaveApprovalType] =
    useState<keyof typeof LEAVE_TYPES>("exam");
  const [leaveApprovalReason, setLeaveApprovalReason] = useState("");
  const [leaveApprovalDate, setLeaveApprovalDate] = useState("");
  const [leaveApprovalSessionType, setLeaveApprovalSessionType] = useState<
    "swimming" | "land"
  >("swimming");
  const [pendingRejectRecord, setPendingRejectRecord] =
    useState<AttendanceRecord | null>(null);
  const [rejectResolution, setRejectResolution] =
    useState<RejectResolution>("rejected");
  const [attendanceEditRecord, setAttendanceEditRecord] =
    useState<AttendanceRecord | null>(null);
  const [attendanceEditStatus, setAttendanceEditStatus] = useState<
    "present" | "absent" | "absent-approved"
  >("present");
  const [attendanceEditLeaveType, setAttendanceEditLeaveType] =
    useState<keyof typeof LEAVE_TYPES>("exam");
  const [attendanceEditReason, setAttendanceEditReason] = useState("");
  const [deletingLeaveRequestId, setDeletingLeaveRequestId] = useState<
    string | null
  >(null);

  const [weeklySchedule, setWeeklySchedule] = useState<
    Record<string, "swimming" | "land" | "none">
  >(DEFAULT_WEEKLY_SCHEDULE);
  const [holidays, setHolidays] = useState<
    Array<{
      date: string;
      reason?: string;
      sessionType: "swimming" | "land" | "none";
    }>
  >([]);
  const [specialDates, setSpecialDates] = useState<SpecialDateItem[]>([]);
  const [holidayDate, setHolidayDate] = useState(
    todayIsoDate(),
  );
  const [holidayReason, setHolidayReason] = useState("");
  const [holidayType, setHolidayType] = useState<"swimming" | "land" | "none">(
    "none",
  );
  const [showAllHolidays, setShowAllHolidays] = useState(false);
  const [specialDate, setSpecialDate] = useState(
    todayIsoDate(),
  );
  const [specialLabel, setSpecialLabel] = useState("");
  const [specialCategory, setSpecialCategory] =
    useState<SpecialDateCategory>("meet");
  const [specialSessionType, setSpecialSessionType] = useState<
    "swimming" | "land" | "none"
  >("none");
  const [showAllSpecialDates, setShowAllSpecialDates] = useState(false);

  const isManager = role === "admin" || role === "coach";

  const loadCore = async () => {
    try {
      const user = await getAuthMeUser();
      if (user?.role) {
        setRole(user.role as Role);
      }
    } catch {
      toast.error("Failed to load user role");
    } finally {
      setIsRoleLoaded(true);
    }
  };

  const loadSwimmerRecords = useCallback(async () => {
    try {
      const response = await fetch("/api/attendance/request");
      const data = await response.json();
      if (response.ok) {
        setRecords(data.records || []);
      }
    } catch {
      toast.error("Failed to load leave history");
    }
  }, []);

  const loadManagerRecords = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (monthFilter) params.set("month", monthFilter);

      const response = await fetch(`/api/attendance?${params.toString()}`);
      const data = await response.json();
      if (response.ok) {
        setRecords(data.records || []);
      }
    } catch {
      toast.error("Failed to load attendance records");
    }
  }, [monthFilter]);

  const loadSummary = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/attendance/summary?month=${monthFilter}`,
      );
      const data = await response.json();
      if (response.ok && Array.isArray(data.summary)) {
        setSummaryRows(data.summary);
        setTotalMarkedDates(data.totalMarkedDates || 0);
      }
    } catch {
      toast.error("Failed to load attendance summary");
    }
  }, [monthFilter]);

  const loadSwimmerSummary = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/attendance/summary?month=${monthFilter}`,
      );
      const data = await response.json();
      if (response.ok && data.summary && !Array.isArray(data.summary)) {
        setSwimmerMonthSummary(data.summary as SwimmerMonthSummary);
      }
    } catch {
      toast.error("Failed to load monthly leave summary");
    }
  }, [monthFilter]);

  const loadCalendarRecords = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (monthFilter) params.set("month", monthFilter);

      const response = await fetch(`/api/attendance?${params.toString()}`);
      const data = await response.json();
      if (response.ok) {
        setCalendarRecords(data.records || []);
      }
    } catch {
      toast.error("Failed to load monthly calendar records");
    }
  }, [monthFilter]);

  const loadSwimmers = useCallback(async () => {
    try {
      const response = await fetch("/api/users");
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.users)) {
        return;
      }

      const nextSwimmers: SwimmerOption[] = data.users
        .filter((user: { role?: string; isApproved?: boolean }) => {
          return user.role === "swimmer" && user.isApproved !== false;
        })
        .map(
          (user: {
            _id: string;
            email?: string;
            profile?: { callingName?: string; fullName?: string };
          }) => ({
            _id: user._id,
            name:
              user.profile?.callingName ||
              user.profile?.fullName ||
              user.email ||
              user._id,
          }),
        )
        .sort((a: SwimmerOption, b: SwimmerOption) =>
          a.name.localeCompare(b.name),
        );

      setSwimmers(nextSwimmers);
    } catch {
      toast.error("Failed to load swimmers list");
    }
  }, []);

  const loadSettings = async () => {
    try {
      const response = await fetch("/api/settings");
      const data = (await response.json()) as SettingsResponse;
      if (!response.ok || !data.settings) return;

      if (data.settings.weeklySchedule) {
        setWeeklySchedule((prev) => ({
          ...prev,
          ...data.settings?.weeklySchedule,
        }));
      }

      if (Array.isArray(data.settings.holidays)) {
        setHolidays(
          data.settings.holidays
            .map((holiday) => ({
              date: toIsoDate(holiday.date),
              reason: holiday.reason || "",
              sessionType: holiday.sessionType,
            }))
            .sort((a, b) => b.date.localeCompare(a.date)),
        );
      }

      if (Array.isArray(data.settings.specialDates)) {
        setSpecialDates(
          data.settings.specialDates
            .map((item) => ({
              date: toIsoDate(item.date),
              label: item.label || "",
              category: item.category,
              sessionType: item.sessionType,
            }))
            .sort((a, b) => b.date.localeCompare(a.date)),
        );
      }
    } catch {
      toast.error("Failed to load attendance settings");
    }
  };

  useEffect(() => {
    void loadCore();
  }, []);

  useEffect(() => {
    if (!isRoleLoaded) return;

    if (isManager) {
      void Promise.all([
        loadManagerRecords(),
        loadCalendarRecords(),
        loadSummary(),
        loadSettings(),
        loadSwimmers(),
      ]);
    } else {
      void Promise.all([
        loadSwimmerRecords(),
        loadSwimmerSummary(),
        loadCalendarRecords(),
        loadSettings(),
      ]);
    }
  }, [
    isManager,
    loadCalendarRecords,
    loadManagerRecords,
    loadSummary,
    loadSwimmerSummary,
    loadSwimmerRecords,
    loadSwimmers,
    isRoleLoaded,
  ]);

  useEffect(() => {
    if (!isManager) return;
    if (!managerDate.startsWith(monthFilter)) {
      setManagerDate(`${monthFilter}-01`);
    }
  }, [isManager, managerDate, monthFilter]);

  const onRequestLeave = async () => {
    const datesToSubmit = Array.from(
      new Set([
        ...(selectedLeaveDates.length > 0 ? selectedLeaveDates : [date]),
      ]),
    ).filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item));

    if (datesToSubmit.length === 0) {
      toast.error("Please select at least one date");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/attendance/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dates: datesToSubmit, type, leaveType, reason }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to submit request");
        return;
      }

      if (data.failedCount > 0) {
        const skipped = (
          data.failedDates as Array<{ date: string; error: string }>
        )
          .map((item) => `${item.date}: ${item.error}`)
          .join("\n");
        toast.success(
          `Submitted ${data.submittedCount} request${data.submittedCount > 1 ? "s" : ""}. Skipped:\n${skipped}`,
          { duration: 8000 },
        );
      } else {
        toast.success(
          `Leave request submitted for ${data.submittedCount} date${data.submittedCount > 1 ? "s" : ""}`,
        );
      }

      setSelectedLeaveDates([]);
      setReason("");
      await Promise.all([loadSwimmerRecords(), loadCalendarRecords()]);
    } catch {
      toast.error("Network error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const onDeleteLeaveRequest = async (record: AttendanceRecord) => {
    if (record.status !== "absent-requested") {
      toast.error(
        "This request has already been processed by admins and cannot be deleted",
      );
      return;
    }

    const confirmed = window.confirm(
      `Delete pending leave request for ${formatDate(record.date)}?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingLeaveRequestId(record._id);
    try {
      const response = await fetch("/api/attendance/request", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendanceId: record._id }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to delete leave request");
        return;
      }

      toast.success("Leave request deleted");
      await Promise.all([
        loadSwimmerRecords(),
        loadSwimmerSummary(),
        loadCalendarRecords(),
      ]);
    } catch {
      toast.error("Network error while deleting leave request");
    } finally {
      setDeletingLeaveRequestId(null);
    }
  };

  const saveAttendanceSettings = async (
    nextSchedule = weeklySchedule,
    nextHolidays = holidays,
    nextSpecialDates = specialDates,
  ) => {
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weeklySchedule: nextSchedule,
          holidays: nextHolidays,
          specialDates: nextSpecialDates,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to save attendance settings");
        return false;
      }

      toast.success("Attendance settings saved");
      return true;
    } catch {
      toast.error("Network error while saving settings");
      return false;
    }
  };

  const addHoliday = async () => {
    if (!holidayDate) {
      toast.error("Holiday date is required");
      return;
    }

    const nextHolidays = [
      ...holidays.filter((holiday) => holiday.date !== holidayDate),
      {
        date: holidayDate,
        reason: holidayReason.trim(),
        sessionType: holidayType,
      },
    ].sort((a, b) => b.date.localeCompare(a.date));

    const saved = await saveAttendanceSettings(weeklySchedule, nextHolidays);
    if (saved) {
      setHolidays(nextHolidays);
      setHolidayReason("");
    }
  };

  const removeHoliday = async (dateText: string) => {
    const nextHolidays = holidays.filter(
      (holiday) => holiday.date !== dateText,
    );
    const saved = await saveAttendanceSettings(weeklySchedule, nextHolidays);
    if (saved) {
      setHolidays(nextHolidays);
    }
  };

  const specialKey = (item: SpecialDateItem) =>
    `${item.date}-${item.category}-${item.sessionType}-${item.label || ""}`;

  const addSpecialDate = async () => {
    if (!specialDate) {
      toast.error("Special date is required");
      return;
    }

    const nextSpecialDates = [
      ...specialDates.filter(
        (item) =>
          specialKey(item) !==
          specialKey({
            date: specialDate,
            category: specialCategory,
            sessionType: specialSessionType,
            label: specialLabel.trim(),
          }),
      ),
      {
        date: specialDate,
        label: specialLabel.trim(),
        category: specialCategory,
        sessionType: specialSessionType,
      },
    ].sort((a, b) => b.date.localeCompare(a.date));

    const saved = await saveAttendanceSettings(
      weeklySchedule,
      holidays,
      nextSpecialDates,
    );
    if (saved) {
      setSpecialDates(nextSpecialDates);
      setSpecialLabel("");
    }
  };

  const removeSpecialDate = async (target: SpecialDateItem) => {
    const nextSpecialDates = specialDates.filter(
      (item) => specialKey(item) !== specialKey(target),
    );
    const saved = await saveAttendanceSettings(
      weeklySchedule,
      holidays,
      nextSpecialDates,
    );
    if (saved) {
      setSpecialDates(nextSpecialDates);
    }
  };

  const saveSchedule = async () => {
    await saveAttendanceSettings();
  };

  const monthGrid = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(monthFilter)) return [] as Array<string | null>;

    const [yearText, monthText] = monthFilter.split("-");
    const year = Number(yearText);
    const monthIndex = Number(monthText) - 1;

    const firstOfMonth = new Date(year, monthIndex, 1);
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const cells: Array<string | null> = Array.from({ length: firstWeekday })
      .fill(null)
      .map(() => null);

    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(`${monthFilter}-${String(day).padStart(2, "0")}`);
    }

    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    return cells;
  }, [monthFilter]);

  const daySummaries = useMemo(() => {
    const summary = new Map<string, DaySummary>();

    for (const record of calendarRecords) {
      const dayKey = toIsoDate(record.date);
      const existing = summary.get(dayKey) || {
        present: 0,
        approved: 0,
        absent: 0,
      };

      if (record.status === "present") existing.present += 1;
      if (record.status === "absent-approved") existing.approved += 1;
      if (record.status === "absent") existing.absent += 1;

      summary.set(dayKey, existing);
    }

    return summary;
  }, [calendarRecords]);

  const selectedDateRecords = useMemo(() => {
    return calendarRecords
      .filter((record) => record.status !== "rejected")
      .filter(
        (record) =>
          toIsoDate(record.date) === managerDate && record.type === managerType,
      )
      .sort((a, b) => a.userName?.localeCompare(b.userName || "") || 0);
  }, [calendarRecords, managerDate, managerType]);

  const filteredLeaveRecords = useMemo(() => {
    if (leaveFilterMode === "all") {
      return records;
    }

    if (!leaveMonth) {
      return records;
    }

    return records.filter((record) =>
      toIsoDate(record.date).startsWith(leaveMonth),
    );
  }, [leaveFilterMode, leaveMonth, records]);

  const managerLeaveLogRecords = useMemo(() => {
    const leaveRecords = records.filter((record) =>
      ["absent-requested", "absent-approved", "rejected"].includes(
        record.status,
      ),
    );

    const filtered =
      leaveLogsFilter === "all"
        ? leaveRecords
        : leaveRecords.filter((record) => record.status === leaveLogsFilter);

    return [...filtered].sort((a, b) => {
      const dateCompare = toIsoDate(b.date).localeCompare(toIsoDate(a.date));
      if (dateCompare !== 0) return dateCompare;
      return (a.userName || a.userId).localeCompare(b.userName || b.userId);
    });
  }, [leaveLogsFilter, records]);

  const managerAttendanceLogRecords = useMemo(() => {
    const attendanceRecords = records.filter((record) =>
      ["present", "absent-approved", "absent"].includes(record.status),
    );

    const filtered =
      attendanceLogsFilter === "all"
        ? attendanceRecords
        : attendanceRecords.filter(
            (record) => record.status === attendanceLogsFilter,
          );

    return [...filtered].sort((a, b) => {
      const dateCompare = toIsoDate(b.date).localeCompare(toIsoDate(a.date));
      if (dateCompare !== 0) return dateCompare;
      return (a.userName || a.userId).localeCompare(b.userName || b.userId);
    });
  }, [attendanceLogsFilter, records]);

  const selectedStatusByUser = useMemo(() => {
    const map = new Map<string, AttendanceRecord["status"]>();
    for (const record of selectedDateRecords) {
      map.set(record.userId, record.status);
    }
    return map;
  }, [selectedDateRecords]);

  const selectedPracticeMeta = useMemo(() => {
    const day = new Date(`${managerDate}T00:00:00`);
    const weekdayKey = WEEKDAY_LOOKUP[day.getDay()];
    const plannedSession = weeklySchedule[weekdayKey];
    const isScheduled = plannedSession === managerType;

    const holiday = holidays.find((item) => {
      return (
        item.date === managerDate &&
        (item.sessionType === "none" || item.sessionType === managerType)
      );
    });

    const special = specialDates.find((item) => {
      return (
        item.date === managerDate &&
        (item.sessionType === "none" || item.sessionType === managerType)
      );
    });

    return {
      weekday: weekdayKey,
      isScheduled,
      holiday,
      special,
      blocked: !isScheduled || Boolean(holiday),
    };
  }, [holidays, managerDate, managerType, specialDates, weeklySchedule]);

  const visibleHolidays = showAllHolidays ? holidays : holidays.slice(0, 5);
  const visibleSpecialDates = showAllSpecialDates
    ? specialDates
    : specialDates.slice(0, 5);

  const swimmerDayStatuses = useMemo(() => {
    const map = new Map<
      string,
      {
        swimming?: AttendanceRecord["status"];
        land?: AttendanceRecord["status"];
      }
    >();

    for (const record of calendarRecords) {
      const dayKey = toIsoDate(record.date);
      const existing = map.get(dayKey) || {};
      existing[record.type] = record.status;
      map.set(dayKey, existing);
    }

    return map;
  }, [calendarRecords]);

  const markAttendance = async (
    swimmerId: string,
    status: "present" | "absent" | "absent-approved",
    details?: { leaveType?: keyof typeof LEAVE_TYPES; reason?: string },
    actionKey?: string,
  ) => {
    if (selectedPracticeMeta.blocked && !overrideNoPractice) {
      toast.error("Selected date is marked as no-practice. Enable override.");
      return;
    }

    setMarkingButtonKey(actionKey || null);
    setIsMarking(true);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: swimmerId,
          date: managerDate,
          type: managerType,
          status,
          leaveType:
            status === "absent-approved" ? details?.leaveType : undefined,
          reason:
            status === "absent-approved" ? details?.reason?.trim() : undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to mark attendance");
        return;
      }

      toast.success(
        status === "present"
          ? "Marked present"
          : status === "absent-approved"
            ? "Marked approved absence"
            : "Marked absent",
      );
      await Promise.all([
        loadManagerRecords(),
        loadCalendarRecords(),
        loadSummary(),
      ]);
    } catch {
      toast.error("Network error while marking attendance");
    } finally {
      setIsMarking(false);
      setMarkingButtonKey(null);
    }
  };

  const openApprovedLeavePanel = (swimmer: SwimmerOption) => {
    if (selectedPracticeMeta.blocked && !overrideNoPractice) {
      toast.error("Selected date is marked as no-practice. Enable override.");
      return;
    }

    const existing = selectedDateRecords.find(
      (record) => record.userId === swimmer._id,
    );
    const existingLeaveType = existing?.leaveType as
      | keyof typeof LEAVE_TYPES
      | undefined;

    setLeaveApprovalType(existingLeaveType || "exam");
    setLeaveApprovalReason(existing?.reason || "");
    setLeaveApprovalTarget(swimmer);
    setLeaveApprovalAttendanceId(null);
    setLeaveApprovalDate(managerDate);
    setLeaveApprovalSessionType(managerType);
  };

  const openApproveFromRecord = (record: AttendanceRecord) => {
    setLeaveApprovalType(
      (record.leaveType || "exam") as keyof typeof LEAVE_TYPES,
    );
    setLeaveApprovalReason(record.reason || "");
    setLeaveApprovalTarget({
      _id: record.userId,
      name: record.userName || record.userId,
    });
    setLeaveApprovalAttendanceId(record._id);
    setLeaveApprovalDate(toIsoDate(record.date));
    setLeaveApprovalSessionType(record.type);
  };

  const closeApprovedLeavePanel = () => {
    setLeaveApprovalTarget(null);
    setLeaveApprovalAttendanceId(null);
    setLeaveApprovalReason("");
  };

  const confirmApprovedLeave = async () => {
    if (!leaveApprovalTarget) return;

    // If approving an existing attendance request, call the approve endpoint
    if (leaveApprovalAttendanceId) {
      try {
        setIsMarking(true);
        const response = await fetch("/api/attendance/approve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attendanceId: leaveApprovalAttendanceId,
            approve: true,
            leaveType: leaveApprovalType,
            reason: leaveApprovalReason?.trim(),
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          toast.error(data.error || "Failed to approve request");
          return;
        }

        toast.success("Request approved");
        await Promise.all([
          loadManagerRecords(),
          loadSummary(),
          loadCalendarRecords(),
        ]);
      } catch {
        toast.error("Network error while approving request");
      } finally {
        setIsMarking(false);
      }
    } else {
      await markAttendance(leaveApprovalTarget._id, "absent-approved", {
        leaveType: leaveApprovalType,
        reason: leaveApprovalReason,
      });
    }

    closeApprovedLeavePanel();
  };

  const getIsPastDate = (dateText: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${toIsoDate(dateText)}T00:00:00`);
    return target.getTime() < today.getTime();
  };

  const setLeaveRequestStatus = async (
    record: AttendanceRecord,
    targetStatus: "absent-requested" | "rejected",
  ) => {
    if (targetStatus === "absent-requested" && getIsPastDate(record.date)) {
      toast.error("Cannot set pending on a past date");
      return;
    }

    setIsMarking(true);
    try {
      const response = await fetch("/api/attendance/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId: record._id,
          targetStatus,
          leaveType: record.leaveType,
          reason: record.reason,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to update leave request");
        return;
      }

      toast.success(
        targetStatus === "absent-requested"
          ? "Set to pending"
          : "Set to rejected",
      );
      await Promise.all([
        loadManagerRecords(),
        loadSummary(),
        loadCalendarRecords(),
      ]);
    } catch {
      toast.error("Network error while updating leave request");
    } finally {
      setIsMarking(false);
    }
  };

  const confirmRejectResolution = async () => {
    if (!pendingRejectRecord) return;

    if (rejectResolution === "rejected") {
      await setLeaveRequestStatus(pendingRejectRecord, "rejected");
    } else {
      setIsMarking(true);
      try {
        const response = await fetch("/api/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: pendingRejectRecord.userId,
            date: toIsoDate(pendingRejectRecord.date),
            type: pendingRejectRecord.type,
            status: "present",
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          toast.error(data.error || "Failed to set present status");
          return;
        }

        toast.success("Updated to present");
        await Promise.all([
          loadManagerRecords(),
          loadSummary(),
          loadCalendarRecords(),
        ]);
      } catch {
        toast.error("Network error while updating status");
      } finally {
        setIsMarking(false);
      }
    }

    setPendingRejectRecord(null);
  };

  const openAttendanceEditPanel = (record: AttendanceRecord) => {
    if (record.status === "absent-requested") {
      toast.error(
        "Pending leave requests can only be updated in Leave Request Logs",
      );
      return;
    }

    const nextStatus =
      record.status === "present" ||
      record.status === "absent" ||
      record.status === "absent-approved"
        ? record.status
        : "present";

    setAttendanceEditRecord(record);
    setAttendanceEditStatus(nextStatus);
    setAttendanceEditLeaveType(
      (record.leaveType || "exam") as keyof typeof LEAVE_TYPES,
    );
    setAttendanceEditReason(record.reason || "");
  };

  const confirmAttendanceEdit = async () => {
    if (!attendanceEditRecord) return;

    setIsMarking(true);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: attendanceEditRecord.userId,
          date: toIsoDate(attendanceEditRecord.date),
          type: attendanceEditRecord.type,
          status: attendanceEditStatus,
          leaveType:
            attendanceEditStatus === "absent-approved"
              ? attendanceEditLeaveType
              : undefined,
          reason:
            attendanceEditStatus === "absent-approved"
              ? attendanceEditReason
              : undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to update attendance log");
        return;
      }

      toast.success("Attendance log updated");
      await Promise.all([
        loadManagerRecords(),
        loadSummary(),
        loadCalendarRecords(),
      ]);
      setAttendanceEditRecord(null);
    } catch {
      toast.error("Network error while updating attendance log");
    } finally {
      setIsMarking(false);
    }
  };

  const addLeaveDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      toast.error("Please select a valid date");
      return;
    }

    setSelectedLeaveDates((prev) => {
      if (prev.includes(date)) {
        toast("Date already selected");
        return prev;
      }

      return [...prev, date].sort((a, b) => a.localeCompare(b));
    });
  };

  const removeLeaveDate = (dateText: string) => {
    setSelectedLeaveDates((prev) => prev.filter((item) => item !== dateText));
  };

  if (!isRoleLoaded) {
    return (
      <div className="space-y-6">
        <h1 className="section-heading">Attendance</h1>
        <Card>
          <p className="text-gray-400">Loading attendance workspace...</p>
        </Card>
      </div>
    );
  }

  if (!isManager) {
    return (
      <div className="space-y-6">
        <h1 className="section-heading">Attendance</h1>

        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            Request Leave
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <div className="flex items-end">
              <Button type="button" variant="secondary" onClick={addLeaveDate}>
                Add Date
              </Button>
            </div>
            <Select
              label="Session Type"
              value={type}
              onChange={(e) => setType(e.target.value as "swimming" | "land")}
              options={[
                { value: "swimming", label: "Swimming" },
                { value: "land", label: "Land / Dryland" },
              ]}
            />
            <Select
              label="Leave Type"
              value={leaveType}
              onChange={(e) =>
                setLeaveType(e.target.value as keyof typeof LEAVE_TYPES)
              }
              options={Object.entries(LEAVE_TYPES).map(([value, label]) => ({
                value,
                label,
              }))}
            />
            <Input
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                leaveType === "other" ? "Reason required for other" : "Optional"
              }
            />
          </div>

          <div className="mt-4">
            <p className="text-sm text-slate-700 dark:text-gray-300 mb-2">
              Selected dates for this request
            </p>
            {selectedLeaveDates.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-gray-400">
                No dates added yet. Add one or more dates, then submit once.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selectedLeaveDates.map((dateText) => (
                  <button
                    key={dateText}
                    type="button"
                    onClick={() => removeLeaveDate(dateText)}
                    className="text-xs rounded-full px-3 py-1 bg-sky-100 text-sky-800 dark:bg-primary-500/20 dark:text-primary-200"
                    title="Click to remove"
                  >
                    {dateText} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4">
            <Button onClick={onRequestLeave} isLoading={isSubmitting}>
              Submit Request{selectedLeaveDates.length > 1 ? "s" : ""}
            </Button>
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-xl font-semibold text-primary-300">
              Approved Leave Count By Type
            </h2>
            <Input
              label="Month"
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {Object.entries(LEAVE_TYPES).map(([key, label]) => (
              <div
                key={key}
                className="rounded border border-primary-500/20 p-3 bg-primary-500/5"
              >
                <p className="text-sm text-gray-300">{label}</p>
                <p className="text-2xl text-green-400 font-semibold">
                  {swimmerMonthSummary?.byLeaveType?.[key] || 0}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            My Attendance Calendar
          </h2>
          <p className="text-sm text-slate-600 dark:text-gray-400 mb-3">
            Day-by-day status for swimming and land sessions, including
            holidays/no-practice days.
          </p>

          <div className="overflow-x-auto -mx-2 sm:mx-0">
            <div className="min-w-[560px] sm:min-w-0 px-2 sm:px-0">
              <div className="grid grid-cols-7 gap-2 text-xs uppercase tracking-wide text-slate-500 dark:text-gray-400 mb-2">
                <p>Mon</p>
                <p>Tue</p>
                <p>Wed</p>
                <p>Thu</p>
                <p>Fri</p>
                <p>Sat</p>
                <p>Sun</p>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {monthGrid.map((cellDate, index) => {
                  if (!cellDate) {
                    return (
                      <div
                        key={`swimmer-empty-${index}`}
                        className="h-28 sm:h-24 rounded border border-transparent"
                      />
                    );
                  }

                  const dayNumber = Number(cellDate.slice(-2));
                  const dayStatuses = swimmerDayStatuses.get(cellDate);
                  const holidayForDate = holidays.find(
                    (item) => item.date === cellDate,
                  );
                  const specialForDate = specialDates.find(
                    (item) => item.date === cellDate,
                  );
                  const specialLabel = specialForDate
                    ? specialForDate.label ||
                      SPECIAL_DATE_LABELS[specialForDate.category]
                    : "";
                  const specialSessionSuffix =
                    specialForDate && specialForDate.sessionType !== "none"
                      ? ` (${specialForDate.sessionType === "swimming" ? "Swim" : "Land"})`
                      : "";
                  const specialDisplay = specialLabel
                    ? `${specialLabel}${specialSessionSuffix}`
                    : "";
                  const titleParts = [] as string[];

                  if (holidayForDate) {
                    titleParts.push(
                      `Holiday: ${holidayForDate.reason || "No reason provided"}`,
                    );
                  }

                  if (specialDisplay) {
                    titleParts.push(`Special: ${specialDisplay}`);
                  }

                  return (
                    <div
                      key={`swimmer-${cellDate}`}
                      className={`h-28 sm:h-24 rounded border p-2 overflow-hidden ${
                        holidayForDate
                          ? "border-yellow-500/40 bg-yellow-500/10"
                          : specialForDate
                            ? "border-sky-500/40 bg-sky-500/10"
                            : "border-primary-500/20"
                      }`}
                      title={
                        titleParts.length > 0
                          ? titleParts.join(" | ")
                          : undefined
                      }
                    >
                      <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                        {dayNumber}
                      </p>
                      {holidayForDate && (
                        <p className="text-[10px] uppercase tracking-wide text-yellow-600 dark:text-yellow-300">
                          Holiday
                        </p>
                      )}
                      {specialForDate && (
                        <p className="text-[10px] uppercase tracking-wide text-sky-600 dark:text-sky-300">
                          {specialDisplay}
                        </p>
                      )}
                      <div className="mt-1 space-y-1 text-[10px]">
                        <p className="text-slate-600 dark:text-gray-400">
                          S:{" "}
                          {dayStatuses?.swimming ? (
                            <span
                              title={
                                STATUS_LABELS[dayStatuses.swimming] ||
                                dayStatuses.swimming
                              }
                              className={`inline-block rounded border px-1 ${
                                STATUS_BADGE_STYLES[dayStatuses.swimming] ||
                                "border-primary-500/20 text-gray-300"
                              }`}
                            >
                              {STATUS_SHORT_LABELS[dayStatuses.swimming] ||
                                dayStatuses.swimming}
                            </span>
                          ) : (
                            "-"
                          )}
                        </p>
                        <p className="text-slate-600 dark:text-gray-400">
                          L:{" "}
                          {dayStatuses?.land ? (
                            <span
                              title={
                                STATUS_LABELS[dayStatuses.land] ||
                                dayStatuses.land
                              }
                              className={`inline-block rounded border px-1 ${
                                STATUS_BADGE_STYLES[dayStatuses.land] ||
                                "border-primary-500/20 text-gray-300"
                              }`}
                            >
                              {STATUS_SHORT_LABELS[dayStatuses.land] ||
                                dayStatuses.land}
                            </span>
                          ) : (
                            "-"
                          )}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded border border-primary-500/20 bg-primary-500/5 p-3">
            <p className="text-sm font-medium text-slate-800 dark:text-gray-100 mb-2">
              Legend
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <p className="text-slate-700 dark:text-gray-300">
                <span className="font-semibold">S</span> = Swimming session
              </p>
              <p className="text-slate-700 dark:text-gray-300">
                <span className="font-semibold">L</span> = Land session
              </p>
              <p className="text-slate-700 dark:text-gray-300">
                <span className="inline-block rounded border border-blue-500/30 bg-blue-500/15 px-1 mr-1 text-blue-300">
                  P
                </span>
                Present
              </p>
              <p className="text-slate-700 dark:text-gray-300">
                <span className="inline-block rounded border border-green-500/30 bg-green-500/15 px-1 mr-1 text-green-300">
                  AL
                </span>
                Approved Leave
              </p>
              <p className="text-slate-700 dark:text-gray-300">
                <span className="inline-block rounded border border-red-500/30 bg-red-500/15 px-1 mr-1 text-red-300">
                  ABS
                </span>
                Absent
              </p>
            </div>
            <p className="text-xs text-slate-600 dark:text-gray-400 mt-2">
              Yellow-highlighted day cells indicate configured holiday or
              no-practice.
            </p>
            <p className="text-xs text-slate-600 dark:text-gray-400 mt-1">
              Blue-highlighted day cells indicate special dates (meet, trial,
              trip).
            </p>
          </div>
        </Card>

        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            My Leave Requests
          </h2>
          <div className="flex flex-wrap items-end gap-3 mb-3">
            <Select
              label="View"
              value={leaveFilterMode}
              onChange={(e) =>
                setLeaveFilterMode(e.target.value as "all" | "month")
              }
              options={[
                { value: "all", label: "All" },
                { value: "month", label: "By Month" },
              ]}
            />
            {leaveFilterMode === "month" && (
              <Input
                label="Month"
                type="month"
                value={leaveMonth}
                onChange={(e) => setLeaveMonth(e.target.value)}
              />
            )}
          </div>
          {filteredLeaveRecords.length === 0 ? (
            <p className="text-gray-400">
              {leaveFilterMode === "month"
                ? "No leave requests for the selected month."
                : "No leave requests found."}
            </p>
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Leave Type</th>
                    <th>Reason</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaveRecords.map((record) => (
                    <tr key={record._id}>
                      <td>{formatDate(record.date)}</td>
                      <td className="capitalize">{record.type}</td>
                      <td
                        className={`capitalize font-medium ${STATUS_STYLES[record.status] || "text-gray-200"}`}
                      >
                        {record.status.replaceAll("-", " ")}
                      </td>
                      <td>{record.leaveType || "-"}</td>
                      <td>{record.reason || "-"}</td>
                      <td>
                        {record.status === "absent-requested" ? (
                          <button
                            type="button"
                            onClick={() => void onDeleteLeaveRequest(record)}
                            disabled={deletingLeaveRequestId === record._id}
                            aria-label="Delete leave request"
                            title="Delete leave request"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-300 transition hover:bg-red-500/25 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <Trash2 size={15} />
                          </button>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="section-heading">Attendance Management</h1>

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Month"
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
          />
          <Select
            label="Session"
            value={managerType}
            onChange={(e) =>
              setManagerType(e.target.value as "swimming" | "land")
            }
            options={[
              { value: "swimming", label: "Swimming" },
              { value: "land", label: "Land / Dryland" },
            ]}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-xl font-semibold text-primary-300 mb-3">
          Daily Attendance
        </h2>

        <div className="overflow-x-auto -mx-2 sm:mx-0">
          <div className="min-w-[560px] sm:min-w-0 px-2 sm:px-0">
            <div className="grid grid-cols-7 gap-2 text-xs uppercase tracking-wide text-slate-500 dark:text-gray-400 mb-2">
              <p>Mon</p>
              <p>Tue</p>
              <p>Wed</p>
              <p>Thu</p>
              <p>Fri</p>
              <p>Sat</p>
              <p>Sun</p>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {monthGrid.map((cellDate, index) => {
                if (!cellDate) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="h-28 sm:h-24 rounded border border-transparent"
                    />
                  );
                }

                const daySummary = daySummaries.get(cellDate);
                const selected = cellDate === managerDate;
                const dayNumber = Number(cellDate.slice(-2));
                const holidayForDate = holidays.find((item) => {
                  return (
                    item.date === cellDate &&
                    (item.sessionType === "none" ||
                      item.sessionType === managerType)
                  );
                });
                const specialForDate = specialDates.find(
                  (item) => item.date === cellDate,
                );
                const specialLabel = specialForDate
                  ? specialForDate.label ||
                    SPECIAL_DATE_LABELS[specialForDate.category]
                  : "";
                const specialSessionSuffix =
                  specialForDate && specialForDate.sessionType !== "none"
                    ? ` (${specialForDate.sessionType === "swimming" ? "Swim" : "Land"})`
                    : "";
                const specialDisplay = specialLabel
                  ? `${specialLabel}${specialSessionSuffix}`
                  : "";
                const titleParts = [] as string[];

                if (holidayForDate) {
                  titleParts.push(
                    `Holiday: ${holidayForDate.reason || "No reason provided"}`,
                  );
                }

                if (specialDisplay) {
                  titleParts.push(`Special: ${specialDisplay}`);
                }

                return (
                  <button
                    key={cellDate}
                    type="button"
                    onClick={() => setManagerDate(cellDate)}
                    title={
                      titleParts.length > 0 ? titleParts.join(" | ") : undefined
                    }
                    className={`h-28 sm:h-24 rounded border p-2 text-left transition overflow-hidden ${
                      selected
                        ? "border-primary-300 bg-primary-500/10"
                        : holidayForDate
                          ? "border-yellow-500/40 bg-yellow-500/10 hover:border-yellow-500/60"
                          : specialForDate
                            ? "border-sky-500/40 bg-sky-500/10 hover:border-sky-500/60"
                            : "border-primary-500/20 hover:border-primary-400"
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                      {dayNumber}
                    </p>
                    {holidayForDate && (
                      <p className="text-[10px] uppercase tracking-wide text-yellow-600 dark:text-yellow-300">
                        Holiday
                      </p>
                    )}
                    {specialForDate && (
                      <p className="text-[10px] uppercase tracking-wide text-sky-600 dark:text-sky-300">
                        {specialDisplay}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                      <span className="inline-block rounded border border-blue-500/30 bg-blue-500/15 px-1 text-blue-300">
                        P {daySummary?.present || 0}
                      </span>
                      <span className="inline-block rounded border border-green-500/30 bg-green-500/15 px-1 text-green-300">
                        AL {daySummary?.approved || 0}
                      </span>
                      <span className="inline-block rounded border border-red-500/30 bg-red-500/15 px-1 text-red-300">
                        ABS {daySummary?.absent || 0}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-3 rounded border border-primary-500/20 bg-primary-500/5 p-3">
          <p className="text-sm font-medium text-slate-800 dark:text-gray-100 mb-2">
            Calendar Legend
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
            <p className="text-slate-700 dark:text-gray-300">
              <span className="inline-block rounded border border-blue-500/30 bg-blue-500/15 px-1 mr-1 text-blue-300">
                P
              </span>
              Present count
            </p>
            <p className="text-slate-700 dark:text-gray-300">
              <span className="inline-block rounded border border-green-500/30 bg-green-500/15 px-1 mr-1 text-green-300">
                AL
              </span>
              Approved leave count
            </p>
            <p className="text-slate-700 dark:text-gray-300">
              <span className="inline-block rounded border border-red-500/30 bg-red-500/15 px-1 mr-1 text-red-300">
                ABS
              </span>
              Absent count
            </p>
          </div>
          <p className="text-xs text-slate-600 dark:text-gray-400 mt-2">
            Yellow-highlighted day cells indicate holiday/no-practice. Blue
            indicates special dates (meet, trial, trip).
          </p>
        </div>

        <div className="mt-4 border border-primary-500/20 rounded p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-200">
              Selected:{" "}
              <span className="font-semibold">{formatDate(managerDate)}</span> (
              {selectedPracticeMeta.weekday})
            </p>
            <Input
              label="Selected Date"
              type="date"
              value={managerDate}
              onChange={(e) => setManagerDate(e.target.value)}
            />
          </div>

          {selectedPracticeMeta.blocked && (
            <div className="rounded border border-yellow-500/40 bg-yellow-500/10 p-2 text-sm text-yellow-200">
              <p>
                {selectedPracticeMeta.holiday
                  ? `Holiday / no-practice: ${selectedPracticeMeta.holiday.reason || "No reason provided"}`
                  : "Weekly schedule marks this session as no-practice."}
              </p>
              <label className="mt-2 inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={overrideNoPractice}
                  onChange={(e) => setOverrideNoPractice(e.target.checked)}
                />
                <span>Allow override and still mark attendance</span>
              </label>
            </div>
          )}

          {selectedPracticeMeta.special && (
            <div className="rounded border border-sky-500/40 bg-sky-500/10 p-2 text-sm text-sky-200">
              <p>
                Special date:{" "}
                {selectedPracticeMeta.special.label ||
                  SPECIAL_DATE_LABELS[selectedPracticeMeta.special.category]}
              </p>
            </div>
          )}

          <div>
            <p className="text-sm text-gray-300 mb-2">
              Mark attendance for selected date and session:
            </p>
            {swimmers.length === 0 ? (
              <p className="text-gray-400 text-sm">No swimmers found.</p>
            ) : (
              <div className="max-h-[70vh] overflow-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Swimmer</th>
                      <th>Current Status</th>
                      <th>Mark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {swimmers.map((swimmer) => {
                      const selectedStatus = selectedStatusByUser.get(
                        swimmer._id,
                      );
                      const presentButtonKey = `${swimmer._id}-present`;
                      const approvedButtonKey = `${swimmer._id}-approved`;
                      const absentButtonKey = `${swimmer._id}-absent`;

                      return (
                        <tr key={swimmer._id}>
                          <td>{swimmer.name}</td>
                          <td
                            className={`capitalize font-medium ${
                              selectedStatus
                                ? STATUS_STYLES[selectedStatus]
                                : "text-gray-400"
                            }`}
                          >
                            {selectedStatus
                              ? selectedStatus.replaceAll("-", " ")
                              : "not marked"}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                className={
                                  selectedStatus === "present"
                                    ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                                    : ""
                                }
                                isLoading={
                                  markingButtonKey === presentButtonKey
                                }
                                disabled={
                                  markingButtonKey !== null &&
                                  markingButtonKey !== presentButtonKey
                                }
                                onClick={() =>
                                  void markAttendance(
                                    swimmer._id,
                                    "present",
                                    undefined,
                                    presentButtonKey,
                                  )
                                }
                              >
                                Present
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className={
                                  selectedStatus === "absent-approved"
                                    ? "border-sky-500/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30"
                                    : ""
                                }
                                isLoading={
                                  markingButtonKey === approvedButtonKey
                                }
                                disabled={
                                  markingButtonKey !== null &&
                                  markingButtonKey !== approvedButtonKey
                                }
                                onClick={() => openApprovedLeavePanel(swimmer)}
                              >
                                Approved Leave
                              </Button>
                              <Button
                                size="sm"
                                variant={
                                  selectedStatus === "absent"
                                    ? "danger"
                                    : "secondary"
                                }
                                className={
                                  selectedStatus === "absent"
                                    ? "border-red-500/60"
                                    : ""
                                }
                                isLoading={markingButtonKey === absentButtonKey}
                                disabled={
                                  markingButtonKey !== null &&
                                  markingButtonKey !== absentButtonKey
                                }
                                onClick={() =>
                                  void markAttendance(
                                    swimmer._id,
                                    "absent",
                                    undefined,
                                    absentButtonKey,
                                  )
                                }
                              >
                                Absent
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <p className="text-sm text-gray-300 mb-2">
              Recorded for selected date and session ({managerType}):
            </p>
            {selectedDateRecords.length === 0 ? (
              <p className="text-gray-400 text-sm">No records marked yet.</p>
            ) : (
              <div className="max-h-[70vh] overflow-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Swimmer</th>
                      <th>Status</th>
                      <th>Leave Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDateRecords.map((record) => (
                      <tr key={record._id}>
                        <td>{record.userName || record.userId}</td>
                        <td
                          className={`capitalize font-medium ${STATUS_STYLES[record.status] || "text-gray-200"}`}
                        >
                          {record.status.replaceAll("-", " ")}
                        </td>
                        <td>{record.leaveType || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <h2 className="text-xl font-semibold text-primary-300">
            Leave Request Logs
          </h2>
          <Select
            label="Leave Status"
            value={leaveLogsFilter}
            onChange={(e) =>
              setLeaveLogsFilter(e.target.value as LeaveLogFilter)
            }
            options={[
              { value: "all", label: "All" },
              { value: "absent-requested", label: "Pending" },
              { value: "absent-approved", label: "Approved" },
              { value: "rejected", label: "Rejected" },
            ]}
          />
        </div>

        {managerLeaveLogRecords.length === 0 ? (
          <p className="text-gray-400">No leave request records found.</p>
        ) : (
          <div className="max-h-[55vh] overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Swimmer</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Leave Type</th>
                  <th>Reason</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {managerLeaveLogRecords.map((record, index) => {
                  const dateKey = toIsoDate(record.date);
                  const previousDateKey =
                    index > 0
                      ? toIsoDate(managerLeaveLogRecords[index - 1].date)
                      : null;
                  const isPastDate = getIsPastDate(record.date);
                  const canSetPending = !isPastDate;

                  return (
                    <Fragment key={record._id}>
                      {dateKey !== previousDateKey && (
                        <tr key={`leave-group-${dateKey}`}>
                          <td
                            colSpan={7}
                            className="bg-primary-500/10 text-primary-200 font-semibold"
                          >
                            {formatDate(record.date)}
                          </td>
                        </tr>
                      )}
                      <tr key={record._id}>
                        <td>{record.userName || record.userId}</td>
                        <td>{formatDate(record.date)}</td>
                        <td className="capitalize">{record.type}</td>
                        <td
                          className={`capitalize font-medium ${STATUS_STYLES[record.status] || "text-gray-200"}`}
                        >
                          {record.status.replaceAll("-", " ")}
                        </td>
                        <td>{record.leaveType || "-"}</td>
                        <td>{record.reason || "-"}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              title={
                                record.status === "absent-approved"
                                  ? "Approved"
                                  : "Set approved"
                              }
                              onClick={() => openApproveFromRecord(record)}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                record.status === "absent-approved"
                                  ? "border-green-500/70 bg-green-500/25 text-green-300"
                                  : "border-green-500/40 bg-green-500/10 text-green-300 hover:bg-green-500/20"
                              }`}
                            >
                              <Check size={15} />
                            </button>
                            <button
                              type="button"
                              title={
                                record.status === "absent-requested"
                                  ? "Pending"
                                  : canSetPending
                                    ? "Set pending"
                                    : "Pending blocked for past dates"
                              }
                              disabled={!canSetPending || isMarking}
                              onClick={() =>
                                void setLeaveRequestStatus(
                                  record,
                                  "absent-requested",
                                )
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:opacity-50 disabled:cursor-not-allowed ${
                                record.status === "absent-requested"
                                  ? "border-yellow-500/70 bg-yellow-500/25 text-yellow-300"
                                  : "border-yellow-500/40 bg-yellow-500/10 text-yellow-300 hover:bg-yellow-500/20"
                              }`}
                            >
                              <Circle size={15} />
                            </button>
                            <button
                              type="button"
                              title={
                                record.status === "rejected"
                                  ? "Rejected"
                                  : "Set rejected"
                              }
                              onClick={() => {
                                setPendingRejectRecord(record);
                                setRejectResolution("rejected");
                              }}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                record.status === "rejected"
                                  ? "border-red-500/70 bg-red-500/25 text-red-300"
                                  : "border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                              }`}
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <h2 className="text-xl font-semibold text-primary-300">
            Attendance Logs
          </h2>
          <Select
            label="Attendance Status"
            value={attendanceLogsFilter}
            onChange={(e) =>
              setAttendanceLogsFilter(e.target.value as AttendanceLogFilter)
            }
            options={[
              { value: "all", label: "All" },
              { value: "present", label: "Present" },
              { value: "absent", label: "Absent" },
              { value: "absent-approved", label: "Approved Leave" },
            ]}
          />
        </div>

        {managerAttendanceLogRecords.length === 0 ? (
          <p className="text-gray-400">No attendance logs found.</p>
        ) : (
          <div className="max-h-[55vh] overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Swimmer</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Leave Type</th>
                  <th>Reason</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {managerAttendanceLogRecords.map((record, index) => {
                  const dateKey = toIsoDate(record.date);
                  const previousDateKey =
                    index > 0
                      ? toIsoDate(managerAttendanceLogRecords[index - 1].date)
                      : null;

                  return (
                    <Fragment key={record._id}>
                      {dateKey !== previousDateKey && (
                        <tr key={`attendance-group-${dateKey}`}>
                          <td
                            colSpan={7}
                            className="bg-primary-500/10 text-primary-200 font-semibold"
                          >
                            {formatDate(record.date)}
                          </td>
                        </tr>
                      )}
                      <tr key={record._id}>
                        <td>{record.userName || record.userId}</td>
                        <td>{formatDate(record.date)}</td>
                        <td className="capitalize">{record.type}</td>
                        <td
                          className={`capitalize font-medium ${STATUS_STYLES[record.status] || "text-gray-200"}`}
                        >
                          {record.status.replaceAll("-", " ")}
                        </td>
                        <td>{record.leaveType || "-"}</td>
                        <td>{record.reason || "-"}</td>
                        <td>
                          <button
                            type="button"
                            title="Update attendance log"
                            onClick={() => openAttendanceEditPanel(record)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 transition hover:bg-sky-500/20"
                          >
                            <Pencil size={15} />
                          </button>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-xl font-semibold text-primary-300 mb-3">
          Monthly Swimmer Summary
          <span className="ml-2 text-sm font-normal text-gray-400">
            ({totalMarkedDates} marked dates)
          </span>
        </h2>
        {summaryRows.length === 0 ? (
          <p className="text-gray-400">No swimmer summary for this month.</p>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Swimmer
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Present
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Absent
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Approved
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Pending
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Rejected
                  </th>
                  <th className="md:sticky md:top-0 md:z-20 md:bg-slate-900 md:dark:bg-dark-card">
                    Leave Type Breakdown
                  </th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((row) => (
                  <tr key={row.userId}>
                    <td className="md:sticky md:left-0 md:z-10 md:bg-slate-900 md:dark:bg-dark-card">
                      {row.userName}
                    </td>
                    <td className="text-blue-300">{row.present}</td>
                    <td className="text-red-300">{row.absent}</td>
                    <td className="text-green-400">{row.approved}</td>
                    <td className="text-yellow-300">{row.pending}</td>
                    <td className="text-red-400">{row.rejected}</td>
                    <td>
                      {Object.entries(row.byLeaveType).length === 0
                        ? "-"
                        : Object.entries(row.byLeaveType)
                            .map(([key, count]) => `${key}: ${count}`)
                            .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {role === "admin" && (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            Weekly Practice Schedule
          </h2>
          <div className="space-y-3">
            {WEEKDAYS.map((day) => (
              <Select
                key={day}
                label={day.charAt(0).toUpperCase() + day.slice(1)}
                value={weeklySchedule[day]}
                onChange={(e) =>
                  setWeeklySchedule((prev) => ({
                    ...prev,
                    [day]: e.target.value as "swimming" | "land" | "none",
                  }))
                }
                options={[
                  { value: "swimming", label: "Swimming" },
                  { value: "land", label: "Land" },
                  { value: "none", label: "No Practice" },
                ]}
              />
            ))}
            <Button onClick={saveSchedule}>Save Weekly Schedule</Button>
          </div>
        </Card>

        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            Holiday / No-Practice Days
          </h2>
          <div className="space-y-3">
            <Input
              label="Date"
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
            />
            <Select
              label="Affected Session"
              value={holidayType}
              onChange={(e) =>
                setHolidayType(e.target.value as "swimming" | "land" | "none")
              }
              options={[
                { value: "none", label: "All / General Holiday" },
                { value: "swimming", label: "Swimming Session" },
                { value: "land", label: "Land Session" },
              ]}
            />
            <Input
              label="Reason"
              value={holidayReason}
              onChange={(e) => setHolidayReason(e.target.value)}
              placeholder="Public holiday / meet / cancellation"
            />
            <Button onClick={addHoliday}>Add / Update Holiday</Button>
          </div>

          <div className="mt-4 space-y-2 max-h-64 overflow-auto">
            {holidays.length === 0 ? (
              <p className="text-gray-400">No holidays configured.</p>
            ) : (
              visibleHolidays.map((holiday) => (
                <div
                  key={holiday.date}
                  className="border border-primary-500/20 rounded p-2 flex items-center justify-between gap-3"
                >
                  <div className="text-sm">
                    <p className="text-slate-800 dark:text-gray-100">
                      {holiday.date} (
                      {holiday.sessionType === "none"
                        ? "General / All Sessions"
                        : holiday.sessionType === "swimming"
                          ? "Swimming"
                          : "Land"}
                      )
                    </p>
                    <p className="text-slate-600 dark:text-gray-400">
                      {holiday.reason || "-"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void removeHoliday(holiday.date)}
                  >
                    Remove
                  </Button>
                </div>
              ))
            )}
            {holidays.length > 5 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowAllHolidays((prev) => !prev)}
              >
                {showAllHolidays
                  ? "Show Recent 5"
                  : `Show All (${holidays.length})`}
              </Button>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-3">
            Special Dates
          </h2>
          <div className="space-y-3">
            <Input
              label="Date"
              type="date"
              value={specialDate}
              onChange={(e) => setSpecialDate(e.target.value)}
            />
            <Select
              label="Category"
              value={specialCategory}
              onChange={(e) =>
                setSpecialCategory(e.target.value as SpecialDateCategory)
              }
              options={[
                { value: "meet", label: "Meet" },
                { value: "trial", label: "Trial" },
                { value: "team-event", label: "Team Event" },
                { value: "other", label: "Other" },
              ]}
            />
            <Select
              label="Affected Session"
              value={specialSessionType}
              onChange={(e) =>
                setSpecialSessionType(
                  e.target.value as "swimming" | "land" | "none",
                )
              }
              options={[
                { value: "none", label: "All / General" },
                { value: "swimming", label: "Swimming Session" },
                { value: "land", label: "Land Session" },
              ]}
            />
            <Input
              label="Label"
              value={specialLabel}
              onChange={(e) => setSpecialLabel(e.target.value)}
              placeholder="Meet name / team event / trial"
            />
            <Button onClick={addSpecialDate}>Add / Update Special Date</Button>
          </div>

          <div className="mt-4 space-y-2 max-h-64 overflow-auto">
            {specialDates.length === 0 ? (
              <p className="text-gray-400">No special dates configured.</p>
            ) : (
              visibleSpecialDates.map((item) => (
                <div
                  key={specialKey(item)}
                  className="border border-primary-500/20 rounded p-2 flex items-center justify-between gap-3"
                >
                  <div className="text-sm">
                    <p className="text-slate-800 dark:text-gray-100">
                      {item.date} (
                      {item.sessionType === "none"
                        ? "General / All Sessions"
                        : item.sessionType === "swimming"
                          ? "Swimming"
                          : "Land"}
                      )
                    </p>
                    <p className="text-slate-600 dark:text-gray-400">
                      {item.label || "-"} · {SPECIAL_DATE_LABELS[item.category]}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void removeSpecialDate(item)}
                  >
                    Remove
                  </Button>
                </div>
              ))
            )}
            {specialDates.length > 5 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowAllSpecialDates((prev) => !prev)}
              >
                {showAllSpecialDates
                  ? "Show Recent 5"
                  : `Show All (${specialDates.length})`}
              </Button>
            )}
          </div>
        </Card>
      </div>
      )}

      {leaveApprovalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-primary-500/20 bg-white p-4 shadow-xl dark:bg-dark-card">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Approve Leave Details
            </h3>
            <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
              {leaveApprovalTarget.name} · {formatDate(leaveApprovalDate)} ·{" "}
              {leaveApprovalSessionType === "swimming" ? "Swimming" : "Land"}
            </p>

            <div className="mt-4 space-y-3">
              <Select
                label="Leave Type"
                value={leaveApprovalType}
                onChange={(e) =>
                  setLeaveApprovalType(
                    e.target.value as keyof typeof LEAVE_TYPES,
                  )
                }
                options={Object.entries(LEAVE_TYPES).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
              <Input
                label="Reason (optional)"
                value={leaveApprovalReason}
                onChange={(e) => setLeaveApprovalReason(e.target.value)}
                placeholder="Optional note for this leave"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={closeApprovedLeavePanel}
                disabled={isMarking}
              >
                Cancel
              </Button>
              <Button onClick={confirmApprovedLeave} isLoading={isMarking}>
                Confirm Approved Leave
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingRejectRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-primary-500/20 bg-white p-4 shadow-xl dark:bg-dark-card">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Confirm Rejected Leave Resolution
            </h3>
            <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
              {pendingRejectRecord.userName || pendingRejectRecord.userId} ·{" "}
              {formatDate(pendingRejectRecord.date)} ·{" "}
              {pendingRejectRecord.type}
            </p>

            <div className="mt-4 space-y-3">
              <Select
                label="Set final status as"
                value={rejectResolution}
                onChange={(e) =>
                  setRejectResolution(e.target.value as RejectResolution)
                }
                options={[
                  { value: "rejected", label: "Rejected" },
                  { value: "present", label: "Present" },
                ]}
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setPendingRejectRecord(null)}
                disabled={isMarking}
              >
                Cancel
              </Button>
              <Button onClick={confirmRejectResolution} isLoading={isMarking}>
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}

      {attendanceEditRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-primary-500/20 bg-white p-4 shadow-xl dark:bg-dark-card">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Update Attendance Log
            </h3>
            <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
              {attendanceEditRecord.userName || attendanceEditRecord.userId} ·{" "}
              {formatDate(attendanceEditRecord.date)} ·{" "}
              {attendanceEditRecord.type}
            </p>

            <div className="mt-4 space-y-3">
              <Select
                label="Status"
                value={attendanceEditStatus}
                onChange={(e) =>
                  setAttendanceEditStatus(
                    e.target.value as "present" | "absent" | "absent-approved",
                  )
                }
                options={[
                  { value: "present", label: "Present" },
                  { value: "absent", label: "Absent" },
                  { value: "absent-approved", label: "Approved Leave" },
                ]}
              />

              {attendanceEditStatus === "absent-approved" && (
                <>
                  <Select
                    label="Leave Type"
                    value={attendanceEditLeaveType}
                    onChange={(e) =>
                      setAttendanceEditLeaveType(
                        e.target.value as keyof typeof LEAVE_TYPES,
                      )
                    }
                    options={Object.entries(LEAVE_TYPES).map(
                      ([value, label]) => ({
                        value,
                        label,
                      }),
                    )}
                  />
                  <Input
                    label="Reason (optional)"
                    value={attendanceEditReason}
                    onChange={(e) => setAttendanceEditReason(e.target.value)}
                    placeholder="Optional note for approved leave"
                  />
                </>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setAttendanceEditRecord(null)}
                disabled={isMarking}
              >
                Cancel
              </Button>
              <Button onClick={confirmAttendanceEdit} isLoading={isMarking}>
                Confirm Update
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
