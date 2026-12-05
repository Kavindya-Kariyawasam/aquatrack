"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { formatDate, todayIsoDate } from "@/lib/utils";

type Kind = "expense" | "income" | "note";

type FinanceEntry = {
  _id: string;
  date: string;
  title: string;
  kind: Kind;
  amount: number;
  notes?: string;
};

const KIND_LABELS: Record<Kind, string> = {
  expense: "Expense",
  income: "Income",
  note: "Note",
};

function formatLkr(amount: number): string {
  return `LKR ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function emptyForm() {
  return {
    date: todayIsoDate(),
    title: "",
    kind: "expense" as Kind,
    amount: "",
    notes: "",
  };
}

export default function FinancePage() {
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const loadEntries = useCallback(
    () =>
      fetch("/api/finance")
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          setEntries(data.entries || []);
        })
        .catch(() => {
          toast.error("Failed to load finance notes. Please refresh the page.");
        })
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
  };

  const onSave = async () => {
    setIsSaving(true);
    try {
      const response = await fetch("/api/finance", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, entryId: editingId || undefined }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to save");
        return;
      }

      toast.success(editingId ? "Entry updated" : "Entry saved");
      resetForm();
      await loadEntries();
    } catch {
      toast.error("Network error while saving");
    } finally {
      setIsSaving(false);
    }
  };

  const onEdit = (entry: FinanceEntry) => {
    setEditingId(entry._id);
    setForm({
      date: entry.date.slice(0, 10),
      title: entry.title,
      kind: entry.kind,
      amount: entry.kind === "note" ? "" : String(entry.amount),
      notes: entry.notes || "",
    });
    document
      .getElementById("finance-form")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const onDelete = async (entry: FinanceEntry) => {
    if (!window.confirm(`Delete "${entry.title}"? This cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch("/api/finance", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: entry._id }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Failed to delete");
        return;
      }

      toast.success("Entry deleted");
      if (editingId === entry._id) resetForm();
      await loadEntries();
    } catch {
      toast.error("Network error while deleting");
    }
  };

  const total = (kind: Kind) =>
    entries
      .filter((entry) => entry.kind === kind)
      .reduce((sum, entry) => sum + entry.amount, 0);
  const income = total("income");
  const expenses = total("expense");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="section-heading">Finance</h1>
        <p className="text-sm text-slate-600 dark:text-gray-400">
          Only admins can see this page.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Income", value: income },
          { label: "Expenses", value: expenses },
          { label: "Balance", value: income - expenses },
        ].map((item) => (
          <Card key={item.label}>
            <div className="text-2xl font-bold text-primary-300">
              {formatLkr(item.value)}
            </div>
            <div className="stat-label">{item.label}</div>
          </Card>
        ))}
      </div>

      <Card id="finance-form">
        <h2 className="text-xl font-semibold text-primary-300 mb-4">
          {editingId ? "Edit Entry" : "Add Entry"}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Title"
            value={form.title}
            maxLength={120}
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            placeholder="e.g. Stopwatches"
          />
          <Input
            label="Date"
            type="date"
            value={form.date}
            onChange={(event) => setForm({ ...form, date: event.target.value })}
          />
          <Select
            label="Type"
            value={form.kind}
            onChange={(event) =>
              setForm({ ...form, kind: event.target.value as Kind })
            }
            options={[
              { value: "expense", label: "Expense" },
              { value: "income", label: "Income" },
              { value: "note", label: "Note only (no amount)" },
            ]}
          />
          {form.kind !== "note" && (
            <Input
              label="Amount (LKR)"
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(event) =>
                setForm({ ...form, amount: event.target.value })
              }
            />
          )}
        </div>
        <textarea
          className="input-field w-full min-h-28 mt-4"
          aria-label="Notes"
          placeholder="Notes: who paid, receipt number, what is still owed..."
          maxLength={2000}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={onSave} isLoading={isSaving}>
            {editingId ? "Save Changes" : "Add Entry"}
          </Button>
          {editingId && (
            <Button variant="secondary" onClick={resetForm} disabled={isSaving}>
              Cancel
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-xl font-semibold text-primary-300 mb-4">Entries</h2>
        {isLoading ? (
          <p className="text-gray-400">Loading entries...</p>
        ) : entries.length === 0 ? (
          <p className="text-gray-400">No entries yet.</p>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <div
                key={entry._id}
                className="rounded-lg border border-primary-500/20 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white break-words">
                      {entry.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {formatDate(entry.date)} · {KIND_LABELS[entry.kind]}
                    </p>
                  </div>
                  {entry.kind !== "note" && (
                    <p
                      className={
                        entry.kind === "income"
                          ? "font-semibold text-green-600 dark:text-green-400"
                          : "font-semibold text-red-600 dark:text-red-400"
                      }
                    >
                      {entry.kind === "income" ? "+" : "-"}{" "}
                      {formatLkr(entry.amount)}
                    </p>
                  )}
                </div>
                {entry.notes && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-gray-300">
                    {entry.notes}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onEdit(entry)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void onDelete(entry)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
