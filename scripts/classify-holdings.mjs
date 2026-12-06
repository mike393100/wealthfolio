#!/usr/bin/env node
// Classify Mike's holdings (asset class, GICS sector, region, instrument type)
// and add notes, through the running Wealthfolio web server's REST API.
// Idempotent: replaces the assignments in each taxonomy for the listed assets.
// Usage: node scripts/classify-holdings.mjs [--api http://127.0.0.1:8088] [--dry-run]
const args = process.argv.slice(2);
const i = args.indexOf("--api");
const API = `${i === -1 ? "http://127.0.0.1:8088" : args[i + 1]}/api/v1`;
const DRY = args.includes("--dry-run");

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

// Two custom categories so assets with no country or GICS sector are not "Unknown":
//   Regions > "Global (not country-specific)": physical gold/silver and BTC.
//   Sectors > "Crypto (no GICS sector)": BTC. Delete them in Settings > Taxonomies to undo.
const CUSTOM = [
  { id: "custom_region_global", taxonomyId: "regions", name: "Global (not country-specific)", key: "GLOBAL", color: "#6f7a8a", description: "Assets with no single country exposure: physical metals and crypto. Added 6 Dec 2026.", sortOrder: 60 },
  { id: "custom_sector_crypto", taxonomyId: "industries_gics", name: "Crypto (no GICS sector)", key: "CRYPTO", color: "#b8860b", description: "GICS has no sector for crypto assets. Added 6 Dec 2026.", sortOrder: 70 },
];
for (const c of CUSTOM) {
  const tx = await api("GET", `/taxonomies/${c.taxonomyId}`);
  if (tx.categories.some((x) => x.id === c.id)) continue;
  console.log(`${DRY ? "[dry-run] " : ""}create category ${c.taxonomyId}/${c.name}`);
  if (!DRY) await api("POST", "/taxonomies/categories", { ...c, parentId: null, icon: null });
}

// key = instrumentSymbol as stored by the app.
const PLAN = {
  XAU: { classes: "COMM_PRECIOUS_GOLD", sector: "15104030", type: "PHYSICAL_METAL", region: "custom_region_global",
    notes: "Mike's physical gold: 3 troy oz (added 6 Dec 2026). Priced from the COMEX gold front-month future in USD per troy oz. Cost basis unknown; the opening transfer is a placeholder at market price. Storage location not recorded." },
  XAG: { classes: "COMM_PRECIOUS_SILVER", sector: "15104045", type: "PHYSICAL_METAL", region: "custom_region_global",
    notes: "Mike's physical silver: 1.2 kg = 38.5809 troy oz (added 6 Dec 2026). Priced from the COMEX silver front-month future in USD per troy oz. Cost basis unknown; the opening transfer is a placeholder at market price. Storage location not recorded." },
  ETPMAG: { classes: "COMM_PRECIOUS_SILVER", sector: "15104045", type: "ETC", region: "country_AU",
    notes: "Global X Physical Silver Structured Product, listed on the ASX (ETPMAG), held in the IG Share Trading account. 43 units. Exposure is physical silver; the Australia tag is its ASX listing, not where the silver is held. Buy date approx. 3 Dec 2026, unconfirmed; fees unknown." },
  BTC: { classes: "DA_CRYPTO_PAYMENTS", type: "CRYPTO_NATIVE", sector: "custom_sector_crypto", region: "custom_region_global",
    notes_append: "\n\nMike: Bitcoin priced in AUD (Yahoo BTC-AUD). Mike says he holds 0.22 BTC but the app currently shows 0.32 BTC: to be confirmed. Cost basis unknown. Crypto has no GICS sector or country, so it is tagged with the custom Sector \"Crypto (no GICS sector)\" and Region \"Global (not country-specific)\"." },
  SPCX: { sector: "20101010" },
  TSLA: { sector: "25102010" },
  NVDA: { sector: "45301020" },
  NXT: { sector: "45102030",
    notes_append: "\n\nMike holds 15 shares via IG (ASX: NXT). Buy date and price are placeholders (A$6.10 on 1 Nov 2026); fees unknown." },
};

const assets = await api("GET", "/assets");
for (const [sym, p] of Object.entries(PLAN)) {
  const a = assets.find((x) => (x.instrumentSymbol || x.displayCode) === sym && x.kind !== "FX");
  if (!a) { console.log(`skip ${sym}: asset not found`); continue; }
  const set = async (tax, cat) => {
    if (!cat) return;
    console.log(`${DRY ? "[dry-run] " : ""}${sym}: ${tax} -> ${cat}`);
    if (!DRY)
      await api("PUT", `/taxonomies/assignments/asset/${a.id}/taxonomy/${tax}`, [
        { assetId: a.id, taxonomyId: tax, categoryId: cat, weight: 10000, source: "manual" },
      ]);
  };
  await set("asset_classes", p.classes);
  await set("industries_gics", p.sector);
  await set("regions", p.region);
  await set("instrument_type", p.type);
  let notes = p.notes;
  if (p.notes_append && !(a.notes || "").includes(p.notes_append.trim().slice(0, 20))) notes = (a.notes || "") + p.notes_append;
  const STALE = "so it stays outside the Sector and Region breakdowns.";
  if (notes === undefined && (a.notes || "").includes(STALE)) // fix a sentence written by an earlier run
    notes = a.notes.replace(STALE, "so it is tagged with the custom Sector \"Crypto (no GICS sector)\" and Region \"Global (not country-specific)\".");
  if (notes !== undefined && notes !== a.notes) {
    console.log(`${DRY ? "[dry-run] " : ""}${sym}: notes updated`);
    if (!DRY) await api("PUT", `/assets/profile/${a.id}`, { name: a.name, notes }); // name must be resent: omitting it clears it
  }
}




