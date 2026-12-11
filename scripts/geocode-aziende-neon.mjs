#!/usr/bin/env node
/**
 * Script sicuro e idempotente per popolare `aziende.location` (GeoJSON Point [lng, lat])
 * su Neon PostgreSQL usando `indirizzo` / `indirizzo_2` / `indirizzo_3` / `zone`
 * tramite OpenStreetMap Nominatim.
 *
 * Uso:
 *   NEON_DATABASE_URL="postgres://..." node scripts/geocode-aziende-neon.mjs
 *   node scripts/geocode-aziende-neon.mjs --dry-run
 *   node scripts/geocode-aziende-neon.mjs --limit=50
 *   node scripts/geocode-aziende-neon.mjs --include-suspended --force
 */
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvFileIfPresent(filename) {
    const full = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(full)) return;
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        const key = trimmed.slice(0, eq).trim();
        let val = trimmed.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (key && !process.env[key]) {
            process.env[key] = val;
        }
    }
}

loadEnvFileIfPresent(".env");
loadEnvFileIfPresent(".env.local");
loadEnvFileIfPresent(".dev.vars");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const includeSuspended = args.includes("--include-suspended");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Math.max(1, Number(limitArg.split("=")[1]) || 0) : 0;

const rawConn =
    process.env.NEON_DATABASE_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    "";

if (!rawConn.trim()) {
    console.error("Errore: imposta NEON_DATABASE_URL o DATABASE_URL prima di eseguire lo script.");
    process.exit(1);
}

const GENERIC_NON_GEO_TERMS = new Set([
    "italia",
    "italy",
    "tutta italia",
    "nazionale",
    "online",
    "ovunque",
    "-",
    "n/d",
]);

function normalizeTextArray(val) {
    if (Array.isArray(val)) return val.map((x) => String(x || "").trim()).filter(Boolean);
    if (typeof val === "string") {
        const s = val.trim();
        if (!s) return [];
        if (s.startsWith("[") && s.endsWith("]")) {
            try {
                const parsed = JSON.parse(s);
                if (Array.isArray(parsed)) return parsed.map((x) => String(x || "").trim()).filter(Boolean);
            } catch {
                // fallback csv
            }
        }
        if (s.startsWith("{") && s.endsWith("}")) {
            return s
                .slice(1, -1)
                .split(",")
                .map((x) => x.replace(/^"+|"+$/g, "").trim())
                .filter(Boolean);
        }
        return s.split(/[,|;]/).map((x) => x.trim()).filter(Boolean);
    }
    return [];
}

function isMeaningfulGeoTerm(val) {
    const clean = String(val || "").trim().replace(/\s+/g, " ");
    if (clean.length < 2) return false;
    return !GENERIC_NON_GEO_TERMS.has(clean.toLowerCase());
}

function stripItalianAddressNoise(raw) {
    return raw
        .replace(/\([^)]*\)/g, " ")
        .replace(/\bs\.?\s*n\.?\s*c\.?\b/gi, " ")
        .replace(/\b\d{5}\b/g, " ")
        .replace(/\s*[-–/]\s*/g, ", ")
        .replace(/\s+/g, " ")
        .replace(/^[,\s]+|[,\s]+$/g, "")
        .trim();
}

function buildCandidates(row) {
    const zones = normalizeTextArray(row.zone).filter(isMeaningfulGeoTerm);
    const firstZone = zones[0] || "";
    const candidates = [];
    const seen = new Set();
    const push = (q) => {
        const clean = q.replace(/\s+/g, " ").replace(/,\s*,+/g, ",").trim();
        if (!clean || clean.length < 3) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push(clean);
    };

    const addrs = [row.indirizzo, row.indirizzo_2, row.indirizzo_3]
        .map((a) => String(a || "").trim())
        .filter(isMeaningfulGeoTerm);

    for (const addr of addrs) {
        if (firstZone && !addr.toLowerCase().includes(firstZone.toLowerCase())) {
            push(`${addr}, ${firstZone}, Italia`);
        }
        push(`${addr}, Italia`);
        const simplified = stripItalianAddressNoise(addr);
        if (simplified && simplified.toLowerCase() !== addr.toLowerCase()) {
            if (firstZone && !simplified.toLowerCase().includes(firstZone.toLowerCase())) {
                push(`${simplified}, ${firstZone}, Italia`);
            }
            push(`${simplified}, Italia`);
        }
    }

    for (const z of zones.slice(0, 3)) {
        push(`${z}, Italia`);
        const simplifiedZone = stripItalianAddressNoise(z);
        if (simplifiedZone && simplifiedZone.toLowerCase() !== z.toLowerCase()) {
            push(`${simplifiedZone}, Italia`);
        }
    }
    return candidates.slice(0, 6);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastFetchAt = 0;
const queryCache = new Map();

async function geocodeNominatim(row) {
    const candidates = buildCandidates(row);
    for (const q of candidates) {
        const key = q.toLowerCase();
        if (queryCache.has(key)) {
            const cached = queryCache.get(key);
            if (cached) return { point: cached, query: q, cached: true };
            continue;
        }

        const elapsed = Date.now() - lastFetchAt;
        if (elapsed < 1100) {
            await sleep(1100 - elapsed);
        }
        lastFetchAt = Date.now();

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
                q
            )}&countrycodes=it&limit=1&accept-language=it`;
            const res = await fetch(url, {
                headers: {
                    Accept: "application/json",
                    "User-Agent": "CasaLavoroPRO/1.0 (+https://casalavoropro.com)",
                },
                signal: controller.signal,
            });
            if (!res.ok) {
                queryCache.set(key, null);
                continue;
            }
            const data = await res.json();
            const first = Array.isArray(data) ? data[0] : null;
            const lat = Number(first?.lat);
            const lng = Number(first?.lon);
            if (
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                lat >= -90 &&
                lat <= 90 &&
                lng >= -180 &&
                lng <= 180 &&
                !(lat === 0 && lng === 0)
            ) {
                const pt = { type: "Point", coordinates: [lng, lat] };
                queryCache.set(key, pt);
                return { point: pt, query: q, cached: false };
            }
            queryCache.set(key, null);
        } catch {
            queryCache.set(key, null);
        } finally {
            clearTimeout(timer);
        }
    }
    return null;
}

async function main() {
    const sql = neon(rawConn.trim());
    const whereParts = [];
    if (!includeSuspended) {
        whereParts.push("COALESCE(suspended, FALSE) = FALSE");
    }
    if (!force) {
        whereParts.push(
            "(location IS NULL OR BTRIM(location::text) IN ('', 'null', '{}', '[]') OR NOT (location::jsonb ? 'coordinates'))"
        );
    }
    const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";
    const limitSql = limit > 0 ? `LIMIT ${limit}` : "";

    const queryText = `
        SELECT id, nome, indirizzo, indirizzo_2, indirizzo_3, zone, location
        FROM aziende
        ${whereSql}
        ORDER BY created_at DESC
        ${limitSql}
    `;
    const rows = await sql.query(queryText);
    console.log(`Trovate ${rows.length} aziende da geocodificare${dryRun ? " (DRY RUN)" : ""}.`);

    let updated = 0;
    let notFound = 0;
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const res = await geocodeNominatim(r);
        if (!res) {
            notFound++;
            console.log(
                `[${i + 1}/${rows.length}] NON TROVATA: ${r.nome} (indirizzo="${r.indirizzo || ""}", zone=${JSON.stringify(r.zone || [])})`
            );
            continue;
        }
        if (!dryRun) {
            if (force) {
                await sql.query(`UPDATE aziende SET location = $1::jsonb WHERE id::text = $2`, [
                    JSON.stringify(res.point),
                    String(r.id),
                ]);
            } else {
                await sql.query(
                    `UPDATE aziende
                     SET location = $1::jsonb
                     WHERE id::text = $2
                       AND (location IS NULL OR BTRIM(location::text) IN ('', 'null', '{}', '[]') OR NOT (location::jsonb ? 'coordinates'))`,
                    [JSON.stringify(res.point), String(r.id)]
                );
            }
        }
        updated++;
        console.log(
            `[${i + 1}/${rows.length}] ${dryRun ? "SIMULATO" : "AGGIORNATO"}: ${r.nome} -> [${res.point.coordinates[0].toFixed(5)}, ${res.point.coordinates[1].toFixed(5)}] (query: "${res.query}")`
        );
    }

    console.log(`\nCompletato: ${updated} ${dryRun ? "risolte (dry-run)" : "aggiornate su Neon"}, ${notFound} non trovate.`);
}

main().catch((err) => {
    console.error("Errore fatale:", err);
    process.exit(1);
});
