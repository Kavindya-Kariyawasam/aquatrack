"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { NOTIFICATIONS_CHANGED } from "@/components/NotificationBell";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { getAuthMeUser } from "@/lib/authMeClient";
import { formatDate } from "@/lib/utils";

type NotificationItem = {
  _id: string;
  title: string;
  message?: string;
  link?: string;
  readAt?: string | null;
  createdAt: string;
};

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isManager, setIsManager] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all");
  const [viaApp, setViaApp] = useState(true);
  const [viaEmail, setViaEmail] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const loadItems = useCallback(
    () =>
      fetch("/api/notifications")
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          setItems(data.notifications || []);
        })
        .catch(() => {
          toast.error("Failed to load notifications. Please refresh the page.");
        })
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    void loadItems();
    void getAuthMeUser().then((user) => {
      setIsManager(user?.role === "admin" || user?.role === "coach");
    });
  }, [loadItems]);

  const onSend = async () => {
    setIsSending(true);
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, message, audience, viaApp, viaEmail }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to send notification");
        return;
      }

      if (data.viaEmail && data.emailed < data.recipients) {
        toast.error(
          `${data.viaApp ? "Sent in the app. " : ""}Email was accepted for only ${data.emailed} of ${data.recipients} people.`,
          { duration: 8000 },
        );
      } else {
        toast.success(`Sent to ${data.recipients} people`);
      }
      setTitle("");
      setMessage("");
      await loadItems();
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    } catch {
      toast.error("Network error while sending");
    } finally {
      setIsSending(false);
    }
  };

  const markRead = async (notificationId?: string) => {
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      if (!response.ok) throw new Error();

      const readAt = new Date().toISOString();
      setItems((previous) =>
        previous.map((item) =>
          !notificationId || item._id === notificationId
            ? { ...item, readAt: item.readAt || readAt }
            : item,
        ),
      );
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    } catch {
      toast.error("Failed to mark as read");
    }
  };

  const hasUnread = items.some((item) => !item.readAt);

  return (
    <div className="space-y-6">
      <h1 className="section-heading">Notifications</h1>

      {isManager && (
        <Card>
          <h2 className="text-xl font-semibold text-primary-300 mb-4">
            Send Notification
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Title"
              value={title}
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. No practice on Thursday"
            />
            <Select
              label="Send to"
              value={audience}
              onChange={(event) => setAudience(event.target.value)}
              options={[
                { value: "all", label: "Everyone" },
                { value: "swimmers", label: "Swimmers" },
                { value: "coaches", label: "Coaches" },
              ]}
            />
          </div>
          <textarea
            className="input-field w-full min-h-28 mt-4"
            aria-label="Message"
            placeholder="Message"
            maxLength={1000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <div className="mt-3 flex flex-wrap gap-6 text-sm text-slate-700 dark:text-gray-300">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={viaApp}
                onChange={(event) => setViaApp(event.target.checked)}
              />
              In the app
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={viaEmail}
                onChange={(event) => setViaEmail(event.target.checked)}
              />
              By email
            </label>
          </div>
          <div className="mt-4">
            <Button
              onClick={onSend}
              isLoading={isSending}
              disabled={
                !title.trim() || !message.trim() || (!viaApp && !viaEmail)
              }
            >
              Send
            </Button>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-primary-300">
            My Notifications
          </h2>
          {hasUnread && (
            <Button size="sm" variant="secondary" onClick={() => markRead()}>
              Mark all as read
            </Button>
          )}
        </div>
        {isLoading ? (
          <p className="text-gray-400">Loading notifications...</p>
        ) : items.length === 0 ? (
          <p className="text-gray-400">No notifications yet.</p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item._id}
                className={`rounded-lg border p-4 ${
                  item.readAt
                    ? "border-primary-500/20"
                    : "border-primary-500/60 bg-primary-500/10"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 break-words font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {formatDate(item.createdAt)}
                  </p>
                </div>
                {item.message && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-gray-300">
                    {item.message}
                  </p>
                )}
                <div className="mt-2 flex gap-4 text-sm text-primary-500 dark:text-primary-300">
                  {item.link && (
                    <Link
                      href={item.link}
                      className="underline"
                      onClick={() => {
                        if (!item.readAt) void markRead(item._id);
                      }}
                    >
                      Open
                    </Link>
                  )}
                  {!item.readAt && (
                    <button
                      type="button"
                      className="underline"
                      onClick={() => void markRead(item._id)}
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
