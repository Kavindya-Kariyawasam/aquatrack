import { toFullEventName } from "@/lib/utils";

export type ImportedResult = {
  meetName: string;
  meetYear: string;
  gender: "male" | "female";
  eventName: string;
  rank: number;
  swimmerName: string;
  time: string;
  notes: string;
};

// Splits pasted spreadsheet cells (tabs) or CSV (commas), honouring quotes.
function splitRows(text: string): string[][] {
  const firstLine = text.split("\n", 1)[0];
  const delimiter = firstLine.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else inQuotes = false;
    } else if (char === '"' && cell === "") inQuotes = true;
    else if (char === delimiter || char === "\n") {
      row.push(cell.trim());
      cell = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += char;
  }

  rows.push([...row, cell.trim()]);
  return rows.filter((cells) => cells.some(Boolean));
}

// Reads the "Results Log" tab: Meet, Year, Gender, Event, Relay?,
// Swimmer / team, Time, Place, Points, Notes.
export function parseResults(
  raw: string,
): { results: ImportedResult[] } | { error: string } {
  const text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const rows = splitRows(text.trim());
  const headerIndex = rows.findIndex(
    (cells) => cells[0] === "Meet" && cells[1] === "Year",
  );
  if (headerIndex === -1) {
    return { error: "Include the header row that starts with Meet and Year" };
  }

  const header = rows[headerIndex];
  const column = (name: string) => header.indexOf(name);
  const missing = ["Gender", "Event", "Swimmer / team", "Time", "Place"].find(
    (name) => column(name) === -1,
  );
  if (missing) return { error: `Column "${missing}" is missing` };

  const results: ImportedResult[] = [];
  const dataRows = rows.slice(headerIndex + 1);

  for (const [index, cells] of dataRows.entries()) {
    const get = (name: string) => (cells[column(name)] || "").slice(0, 200);
    // Rows prepared in advance have a meet but no swimmer yet.
    if (!get("Swimmer / team")) continue;

    const rowLabel = `Result row ${index + 1}`;
    const gender = get("Gender").toLowerCase();
    if (!["men", "women"].includes(gender)) {
      return { error: `${rowLabel}: Gender must be Men or Women` };
    }
    if (!get("Meet") || !/^\d{4}$/.test(get("Year")) || !get("Event")) {
      return { error: `${rowLabel}: Meet, Year and Event are required` };
    }
    if (!/^\d*$/.test(get("Place"))) {
      return { error: `${rowLabel}: Place must be a number or empty` };
    }

    results.push({
      meetName: get("Meet"),
      meetYear: get("Year"),
      gender: gender === "men" ? "male" : "female",
      eventName: toFullEventName(get("Event").toLowerCase()),
      rank: Number(get("Place") || 0),
      swimmerName: get("Swimmer / team"),
      time: get("Time"),
      notes: column("Notes") === -1 ? "" : get("Notes"),
    });
  }

  return results.length > 0 ? { results } : { error: "No results found" };
}
