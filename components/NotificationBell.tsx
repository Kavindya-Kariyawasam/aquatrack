"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";

const REFRESH_MS = 60_000;

// Lets the notifications page update the badge straight away.
export const NOTIFICATIONS_CHANGED = "aquatrack:notifications-changed";

export default function NotificationBell() {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      fetch("/api/notifications?countOnly=1")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data) setUnreadCount(data.unreadCount || 0);
        })
        .catch(() => {
          // The next refresh tries again.
        });
    };

    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  return (
    <Link
      href="/notifications"
      aria-label={
        unreadCount > 0
          ? `Notifications, ${unreadCount} unread`
          : "Notifications"
      }
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-primary-500/30 bg-white/70 text-slate-700 transition hover:border-primary-500 dark:bg-dark-card/60 dark:text-gray-200"
    >
      <Bell size={18} />
      {unreadCount > 0 && (
        <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-semibold leading-5 text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
