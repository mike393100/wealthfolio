#!/usr/bin/env node
// Replace the placeholder IG activities (balancing deposit, guessed buy dates) with the
// real ones read from IG share trading statements (data/ig-share-trading-2026-12-06.csv).
// 1. Deletes IG Share Trading activities whose comment marks them as placeholders.
// 2. Runs import-ig-holdings.mjs with the new CSV (duplicates are skipped, so re-running is safe).
// Back up the app database first. Usage: node scripts/replace-ig-placeholders.mjs [--api http://127.0.0.1:8088] [--dry-run]
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const i = args.indexOf("--api");
const base = i === -1 ? "http://127.0.0.1:8088" : args[i + 1];
const DRY = args.includes("--dry-run");
const API = `${base}/api/v1`;
const MARKERS = ["Balancing deposit", "Buy date is a placeholder", "Buy date approx.", "Real trade 2026-11-27"];

const accounts = await (await fetch(`${API}/accounts`)).json();
const acct = accounts.find((a) => a.name === "IG Share Trading");
if (!acct) throw new Error("IG Share Trading account not found");
const res = await fetch(`${API}/activities/search`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ page: 0, pageSize: 500, accountIdFilter: [acct.id] }),
});
const { data } = await res.json();
const old = data.filter((a) => MARKERS.some((m) => (a.comment || "").includes(m)));
for (const a of old) {
  console.log(`${DRY ? "[dry-run] would delete" : "delete"} ${a.date.slice(0, 10)} ${a.activityType} ${a.assetSymbol || ""} ${a.amount}`);
  if (!DRY) {
    const d = await fetch(`${API}/activities/${a.id}`, { method: "DELETE" });
    if (!d.ok) throw new Error(`DELETE ${a.id} -> ${d.status} ${await d.text()}`);
  }
}
const r = spawnSync(process.execPath, ["scripts/import-ig-holdings.mjs", "--api", base, "--csv", "data/ig-share-trading-2026-12-06.csv", ...(DRY ? ["--dry-run"] : [])], { stdio: "inherit" });
process.exit(r.status ?? 1);
