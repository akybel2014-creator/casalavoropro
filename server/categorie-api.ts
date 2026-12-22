import {
  SERVICE_CATEGORY_CATALOG_CORE,
  slugifyCategorySegmentCore,
} from "./neon-core.ts";

export type CategorieQueryFn = (
  sql: string,
  params?: any[]
) => Promise<{ rows: any[]; rowCount?: number; [key: string]: any }>;

export interface CategorieRowItem {
  id: string;
  slug: string;
  nome: string;
  ordine: number;
  attiva: boolean;
  updated_at: string | null;
  created_at: string | null;
}

export interface CategorieApiResponse {
  status: number;
  body: Record<string, any>;
  cacheControl: string;
}

const CACHE_TTL_MS = 5_000;

let cachedPayload: {
  expiresAt: number;
  items: CategorieRowItem[];
  categorie: string[];
  source: "neon" | "static";
} | null = null;

function buildStaticFallbackItems(): CategorieRowItem[] {
  return [...SERVICE_CATEGORY_CATALOG_CORE].map((c, idx) => ({
    id: c.slug,
    slug: c.slug,
    nome: c.name,
    ordine: idx + 1,
    attiva: true,
    updated_at: null,
    created_at: null,
  }));
}

function normalizeCategoryNameInput(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function isUndefinedTableError(err: any): boolean {
  const code = String(err?.code || "").trim();
  const msg = String(err?.message || "").toLowerCase();
  return code === "42P01" || msg.includes("does not exist");
}

function isUndefinedColumnError(err: any): boolean {
  const code = String(err?.code || "").trim();
  const msg = String(err?.message || "").toLowerCase();
  return code === "42703" || (msg.includes("column") && msg.includes("does not exist"));
}

function isUniqueViolationError(err: any): boolean {
  const code = String(err?.code || "").trim();
  return code === "23505";
}

function sortItemsByOrdineNome(items: CategorieRowItem[]): CategorieRowItem[] {
  return [...items].sort((a, b) => {
    const ordDiff = Number(a.ordine || 0) - Number(b.ordine || 0);
    if (ordDiff !== 0) return ordDiff;
    return a.nome.localeCompare(b.nome, "it", { sensitivity: "base" });
  });
}

function mapCategorieServiziRow(r: any): CategorieRowItem {
  const slug = String(r?.slug || "").trim();
  const nome = normalizeCategoryNameInput(r?.nome);
  const ts = r?.updated_at ? new Date(r.updated_at).toISOString() : null;
  return {
    id: slug,
    slug,
    nome,
    ordine: Number.isFinite(Number(r?.ordine)) ? Number(r.ordine) : 0,
    attiva: r?.attiva !== false,
    updated_at: ts,
    created_at: ts,
  };
}

async function getCategorieServiziColumnFlags(queryFn: CategorieQueryFn): Promise<{
  hasTranslations: boolean;
  hasUpdatedAt: boolean;
}> {
  try {
    const res = await queryFn(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'categorie_servizi'`
    );
    const cols = new Set(
      (res?.rows || []).map((r: any) => String(r?.column_name || "").toLowerCase())
    );
    return {
      hasTranslations: cols.has("translations"),
      hasUpdatedAt: cols.has("updated_at"),
    };
  } catch {
    return { hasTranslations: false, hasUpdatedAt: false };
  }
}

async function findExistingCategory(
  queryFn: CategorieQueryFn,
  slug: string,
  nome: string
): Promise<CategorieRowItem | null> {
  let res: { rows: any[] };
  try {
    res = await queryFn(
      `SELECT slug, nome, ordine, attiva, updated_at
       FROM public.categorie_servizi
       WHERE slug = $1 OR LOWER(BTRIM(nome)) = LOWER(BTRIM($2))
       ORDER BY (CASE WHEN attiva = TRUE THEN 0 ELSE 1 END),
                (CASE WHEN slug = $1 THEN 0 ELSE 1 END)
       LIMIT 1`,
      [slug, nome]
    );
  } catch (err) {
    if (!isUndefinedColumnError(err)) throw err;
    res = await queryFn(
      `SELECT slug, nome, ordine, attiva
       FROM public.categorie_servizi
       WHERE slug = $1 OR LOWER(BTRIM(nome)) = LOWER(BTRIM($2))
       ORDER BY (CASE WHEN attiva = TRUE THEN 0 ELSE 1 END),
                (CASE WHEN slug = $1 THEN 0 ELSE 1 END)
       LIMIT 1`,
      [slug, nome]
    );
  }
  const row = res?.rows?.[0];
  return row ? mapCategorieServiziRow(row) : null;
}

export function invalidateCategorieCache(): void {
  cachedPayload = null;
}

export async function fetchActiveServiceCategoryNames(
  queryFn: CategorieQueryFn,
  options?: { bypassCache?: boolean }
): Promise<string[]> {
  if (!options?.bypassCache && cachedPayload && cachedPayload.source === "neon" && Date.now() < cachedPayload.expiresAt) {
    return [...cachedPayload.categorie];
  }
  try {
    const res = await queryFn(
      `SELECT nome
       FROM public.categorie_servizi
       WHERE attiva = TRUE
       ORDER BY ordine ASC, LOWER(nome) ASC, nome ASC`
    );
    const out: string[] = [];
    const seen = new Set<string>();
    for (const row of res?.rows || []) {
      const clean = normalizeCategoryNameInput(row?.nome);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  } catch (err) {
    if (!isUndefinedTableError(err)) {
      console.error("Errore lettura nomi attivi public.categorie_servizi:", err);
    }
    return [];
  }
}

export async function handleGetCategorie(
  queryFn: CategorieQueryFn,
  options?: { neonConfigured?: boolean; bypassCache?: boolean }
): Promise<CategorieApiResponse> {
  const neonConfigured = options?.neonConfigured !== false;
  const bypassCache = Boolean(options?.bypassCache);

  if (!neonConfigured) {
    const items = buildStaticFallbackItems();
    return {
      status: 200,
      body: {
        source: "static",
        items,
        categorie: items.map((i) => i.nome),
      },
      cacheControl: "no-store",
    };
  }

  if (!bypassCache && cachedPayload && Date.now() < cachedPayload.expiresAt) {
    return {
      status: 200,
      body: {
        source: cachedPayload.source,
        items: cachedPayload.items,
        categorie: cachedPayload.categorie,
      },
      cacheControl: "no-store",
    };
  }

  const bySlug = new Map<string, CategorieRowItem>();
  let loadedFromNeon = false;

  try {
    let res: { rows: any[] };
    try {
      res = await queryFn(
        `SELECT slug, nome, ordine, attiva, updated_at
         FROM public.categorie_servizi
         WHERE attiva = TRUE
         ORDER BY ordine ASC, LOWER(nome) ASC, nome ASC`
      );
    } catch (colErr) {
      if (!isUndefinedColumnError(colErr)) throw colErr;
      res = await queryFn(
        `SELECT slug, nome, ordine, attiva
         FROM public.categorie_servizi
         WHERE attiva = TRUE
         ORDER BY ordine ASC, LOWER(nome) ASC, nome ASC`
      );
    }
    loadedFromNeon = true;
    for (const r of res?.rows || []) {
      const item = mapCategorieServiziRow(r);
      if (!item.slug || !item.nome || !item.attiva) continue;
      bySlug.set(item.slug, item);
    }
  } catch (err) {
    if (!isUndefinedTableError(err)) {
      console.error("Errore lettura public.categorie_servizi:", err);
    }
  }

  let items: CategorieRowItem[];
  let source: "neon" | "static";

  if (bySlug.size > 0) {
    items = sortItemsByOrdineNome(Array.from(bySlug.values()));
    source = loadedFromNeon ? "neon" : "static";
  } else {
    items = buildStaticFallbackItems();
    source = "static";
  }

  const categorie = items.map((i) => i.nome);

  // Memorizza in cache solo quando proviene davvero da Neon con dati validi
  if (source === "neon") {
    cachedPayload = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      items,
      categorie,
      source,
    };
  }

  return {
    status: 200,
    body: {
      source,
      items,
      categorie,
    },
    cacheControl: "no-store",
  };
}

export async function handlePostCategorie(
  queryFn: CategorieQueryFn,
  rawBody: Record<string, any> | null | undefined
): Promise<CategorieApiResponse> {
  const nome = normalizeCategoryNameInput(rawBody?.nome ?? rawBody?.name);
  if (!nome || nome.length < 2) {
    return {
      status: 400,
      body: { detail: "Inserisci un nome di categoria valido (almeno 2 caratteri)." },
      cacheControl: "no-store",
    };
  }
  if (nome.length > 80) {
    return {
      status: 400,
      body: { detail: "Il nome della categoria non può superare gli 80 caratteri." },
      cacheControl: "no-store",
    };
  }

  const slug = slugifyCategorySegmentCore(nome);
  if (!slug) {
    return {
      status: 400,
      body: { detail: "Impossibile generare uno slug valido per questa categoria." },
      cacheControl: "no-store",
    };
  }

  try {
    // 1. Verifica conflitti su slug e nome (case-insensitive) senza mai riattivare doppioni disattivati
    const existing = await findExistingCategory(queryFn, slug, nome);
    if (existing) {
      if (!existing.attiva) {
        return {
          status: 409,
          body: {
            detail: `La categoria "${existing.nome}" esiste già in public.categorie_servizi ma è disattivata (doppione già riallineato). Usa la gestione categorie se vuoi riattivarla manualmente.`,
            existing,
            inactive: true,
          },
          cacheControl: "no-store",
        };
      }
      return {
        status: 200,
        body: {
          ...existing,
          item: existing,
          created: false,
        },
        cacheControl: "no-store",
      };
    }

    // 2. Calcola ordine successivo e inserisce nella tabella canonica public.categorie_servizi
    const flags = await getCategorieServiziColumnFlags(queryFn);
    const maxOrdRes = await queryFn(
      `SELECT COALESCE(MAX(ordine), 0)::int + 1 AS next_ordine FROM public.categorie_servizi`
    );
    const nextOrdine = Number(maxOrdRes?.rows?.[0]?.next_ordine || 1);

    let insertRes: { rows: any[] };
    try {
      if (flags.hasTranslations) {
        insertRes = await queryFn(
          `INSERT INTO public.categorie_servizi (slug, nome, ordine, attiva, translations${
            flags.hasUpdatedAt ? ", updated_at" : ""
          })
           VALUES ($1, $2, $3, TRUE, $4::jsonb${flags.hasUpdatedAt ? ", NOW()" : ""})
           ON CONFLICT DO NOTHING
           RETURNING slug, nome, ordine, attiva${flags.hasUpdatedAt ? ", updated_at" : ""}`,
          [slug, nome, nextOrdine, JSON.stringify({ it: nome })]
        );
      } else {
        insertRes = await queryFn(
          `INSERT INTO public.categorie_servizi (slug, nome, ordine, attiva)
           VALUES ($1, $2, $3, TRUE)
           ON CONFLICT DO NOTHING
           RETURNING slug, nome, ordine, attiva`,
          [slug, nome, nextOrdine]
        );
      }
    } catch (insertErr) {
      if (!isUniqueViolationError(insertErr)) throw insertErr;
      insertRes = { rows: [] };
    }

    const insertedRow = insertRes?.rows?.[0];
    if (!insertedRow) {
      // Gestisce eventuali inserimenti concorrenti su slug o nome senza errore 500
      const conflictRow = await findExistingCategory(queryFn, slug, nome);
      if (conflictRow) {
        if (!conflictRow.attiva) {
          return {
            status: 409,
            body: {
              detail: `La categoria "${conflictRow.nome}" esiste già in public.categorie_servizi ma è disattivata (doppione già riallineato).`,
              existing: conflictRow,
              inactive: true,
            },
            cacheControl: "no-store",
          };
        }
        return {
          status: 200,
          body: {
            ...conflictRow,
            item: conflictRow,
            created: false,
          },
          cacheControl: "no-store",
        };
      }
      return {
        status: 500,
        body: { detail: "Salvataggio categoria non riuscito." },
        cacheControl: "no-store",
      };
    }

    invalidateCategorieCache();

    const item = mapCategorieServiziRow(insertedRow);
    return {
      status: 201,
      body: {
        ...item,
        item,
        created: true,
      },
      cacheControl: "no-store",
    };
  } catch (err: any) {
    console.error("Errore POST /api/categorie:", err);
    return {
      status: 500,
      body: { detail: "Errore durante il salvataggio della categoria su database." },
      cacheControl: "no-store",
    };
  }
}
