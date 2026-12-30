import {
  buildOrderedAnnunciMetaCore,
  buildProductTreeFromRowsCore,
  buildServiceCatalogFromRowsCore,
  normalizeTranslationsJsonCore,
  sanitizePgError,
  slugifyCategorySegmentCore,
} from "./neon-core.ts";

export type CategoryQueryFn = (
  text: string,
  params?: any[]
) => Promise<{ rows: any[]; rowCount?: number | null }>;

export interface CategoryHttpResult {
  status: number;
  body: Record<string, any>;
}

const VALID_DOMAINS = new Set(["servizi", "prodotti"]);
const VALID_KINDS = new Set(["category", "subcategory"]);

async function getCategoryColumnFlags(queryFn: CategoryQueryFn): Promise<{
  serviziHasTranslations: boolean;
  sottocategorieHasTranslations: boolean;
  prodottiHasTranslations: boolean;
  serviziHasUpdatedAt: boolean;
  sottocategorieHasUpdatedAt: boolean;
  prodottiHasUpdatedAt: boolean;
  hasRichieste: boolean;
  hasProdottiMarketplace: boolean;
  hasAziende: boolean;
  hasMercatino: boolean;
}> {
  try {
    const res = await queryFn(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN (
           'categorie_servizi',
           'sottocategorie_servizi',
           'categorie_prodotti',
           'aziende',
           'richieste',
           'mercatino',
           'prodotti_marketplace'
         )`
    );
    const byTable = new Map<string, Set<string>>();
    for (const r of res.rows || []) {
      const t = String(r.table_name || "").toLowerCase();
      const c = String(r.column_name || "").toLowerCase();
      if (!byTable.has(t)) byTable.set(t, new Set());
      byTable.get(t)!.add(c);
    }
    return {
      serviziHasTranslations: Boolean(byTable.get("categorie_servizi")?.has("translations")),
      sottocategorieHasTranslations: Boolean(byTable.get("sottocategorie_servizi")?.has("translations")),
      prodottiHasTranslations: Boolean(byTable.get("categorie_prodotti")?.has("translations")),
      serviziHasUpdatedAt: Boolean(byTable.get("categorie_servizi")?.has("updated_at")),
      sottocategorieHasUpdatedAt: Boolean(byTable.get("sottocategorie_servizi")?.has("updated_at")),
      prodottiHasUpdatedAt: Boolean(byTable.get("categorie_prodotti")?.has("updated_at")),
      hasAziende: Boolean(byTable.has("aziende")),
      hasRichieste: Boolean(byTable.has("richieste")),
      hasMercatino: Boolean(byTable.has("mercatino")),
      hasProdottiMarketplace: Boolean(byTable.has("prodotti_marketplace")),
    };
  } catch {
    return {
      serviziHasTranslations: false,
      sottocategorieHasTranslations: false,
      prodottiHasTranslations: false,
      serviziHasUpdatedAt: false,
      sottocategorieHasUpdatedAt: false,
      prodottiHasUpdatedAt: false,
      hasAziende: true,
      hasRichieste: false,
      hasMercatino: true,
      hasProdottiMarketplace: false,
    };
  }
}

export async function fetchPublicServiceMetaFromDb(
  queryFn: CategoryQueryFn
): Promise<ReturnType<typeof buildServiceCatalogFromRowsCore>> {
  try {
    const flags = await getCategoryColumnFlags(queryFn);
    const catCols = `slug, nome, ordine, attiva${flags.serviziHasTranslations ? ", translations" : ""}${
      flags.serviziHasUpdatedAt ? ", updated_at" : ""
    }`;
    const subCols = `slug, categoria_slug, nome, ordine, attiva${
      flags.sottocategorieHasTranslations ? ", translations" : ""
    }${flags.sottocategorieHasUpdatedAt ? ", updated_at" : ""}`;
    const [catRes, subRes] = await Promise.all([
      queryFn(`SELECT ${catCols} FROM categorie_servizi WHERE attiva = TRUE ORDER BY ordine ASC, nome ASC`),
      queryFn(`SELECT ${subCols} FROM sottocategorie_servizi WHERE attiva = TRUE ORDER BY ordine ASC, nome ASC`),
    ]);
    return buildServiceCatalogFromRowsCore(catRes.rows || [], subRes.rows || [], { includeInactive: false });
  } catch {
    return buildServiceCatalogFromRowsCore([], [], { includeInactive: false });
  }
}

export async function fetchPublicProductMetaFromDb(
  queryFn: CategoryQueryFn
): Promise<ReturnType<typeof buildOrderedAnnunciMetaCore>> {
  try {
    const flags = await getCategoryColumnFlags(queryFn);
    const cols = `id, parent_id, slug, nome, sort_order, depth, path, attiva${
      flags.prodottiHasTranslations ? ", translations" : ""
    }${flags.prodottiHasUpdatedAt ? ", updated_at" : ""}`;
    const countRes = await queryFn(`SELECT COUNT(*)::int AS total FROM categorie_prodotti`).catch(() => ({
      rows: [{ total: 0 }],
    }));
    const hasAnyRows = Number(countRes.rows?.[0]?.total || 0) > 0;
    const { rows } = await queryFn(
      `SELECT ${cols}
       FROM categorie_prodotti
       WHERE attiva = TRUE
       ORDER BY depth ASC, sort_order ASC, id ASC`
    );
    if (!hasAnyRows) {
      return buildOrderedAnnunciMetaCore([], { fromNeon: false });
    }
    return buildOrderedAnnunciMetaCore(rows || [], { fromNeon: true });
  } catch {
    return buildOrderedAnnunciMetaCore([], { fromNeon: false });
  }
}

function normKey(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

async function computeServiceCategoryUsage(
  queryFn: CategoryQueryFn,
  flags: Awaited<ReturnType<typeof getCategoryColumnFlags>>,
  kind: "category" | "subcategory",
  slug: string,
  nome: string
) {
  let subCount = 0;
  let aziendeCount = 0;
  let richiesteCount = 0;

  if (kind === "category") {
    const sRes = await queryFn(
      `SELECT COUNT(*)::int AS c FROM sottocategorie_servizi WHERE categoria_slug = $1`,
      [slug]
    ).catch(() => ({ rows: [{ c: 0 }] }));
    subCount = Number(sRes.rows?.[0]?.c || 0);
  }

  if (flags.hasAziende) {
    const col = kind === "category" ? "categorie" : "sottocategorie";
    const aRes = await queryFn(
      `SELECT COUNT(*)::int AS c
       FROM aziende
       WHERE EXISTS (
         SELECT 1 FROM unnest(COALESCE(${col}, ARRAY[]::text[])) AS item
         WHERE LOWER(BTRIM(item)) = LOWER(BTRIM($1))
       )`,
      [nome]
    ).catch(() => ({ rows: [{ c: 0 }] }));
    aziendeCount = Number(aRes.rows?.[0]?.c || 0);
  }

  if (flags.hasRichieste) {
    const col = kind === "category" ? "categoria" : "sottocategoria";
    const rRes = await queryFn(
      `SELECT COUNT(*)::int AS c FROM richieste WHERE LOWER(BTRIM(COALESCE(${col}, ''))) = LOWER(BTRIM($1))`,
      [nome]
    ).catch(() => ({ rows: [{ c: 0 }] }));
    richiesteCount = Number(rRes.rows?.[0]?.c || 0);
  }

  return {
    children_count: subCount,
    aziende_count: aziendeCount,
    richieste_count: richiesteCount,
    total_linked: subCount + aziendeCount + richiesteCount,
  };
}

async function computeProductCategoryUsage(
  queryFn: CategoryQueryFn,
  flags: Awaited<ReturnType<typeof getCategoryColumnFlags>>,
  id: number,
  slug: string,
  nome: string,
  isRoot: boolean
) {
  const cRes = await queryFn(
    `SELECT COUNT(*)::int AS c FROM categorie_prodotti WHERE parent_id = $1`,
    [id]
  ).catch(() => ({ rows: [{ c: 0 }] }));
  const childrenCount = Number(cRes.rows?.[0]?.c || 0);

  let mercatinoCount = 0;
  let marketplaceCount = 0;

  if (flags.hasMercatino) {
    const mRes = await queryFn(
      `SELECT COUNT(*)::int AS c
       FROM mercatino
       WHERE categoria_id = $1
          OR LOWER(BTRIM(COALESCE(categoria_slug, ''))) = LOWER(BTRIM($2))
          OR (${isRoot ? "LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($3))" : "LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($3))"})`,
      [id, slug, nome]
    ).catch(() => ({ rows: [{ c: 0 }] }));
    mercatinoCount = Number(mRes.rows?.[0]?.c || 0);
  }

  if (flags.hasProdottiMarketplace) {
    const pRes = await queryFn(
      `SELECT COUNT(*)::int AS c
       FROM prodotti_marketplace
       WHERE categoria_id = $1
          OR LOWER(BTRIM(COALESCE(categoria_slug, ''))) = LOWER(BTRIM($2))
          OR (${isRoot ? "LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($3))" : "LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($3))"})`,
      [id, slug, nome]
    ).catch(() => ({ rows: [{ c: 0 }] }));
    marketplaceCount = Number(pRes.rows?.[0]?.c || 0);
  }

  return {
    children_count: childrenCount,
    mercatino_count: mercatinoCount,
    prodotti_marketplace_count: marketplaceCount,
    total_linked: childrenCount + mercatinoCount + marketplaceCount,
  };
}

export async function handleAdminGetCategories(
  queryFn: CategoryQueryFn,
  scopeRaw?: string | null
): Promise<CategoryHttpResult> {
  try {
    const scope = String(scopeRaw || "all").trim().toLowerCase();
    const flags = await getCategoryColumnFlags(queryFn);

    let serviziPayload: any = null;
    if (scope === "all" || scope === "servizi") {
      const catCols = `slug, nome, ordine, attiva${flags.serviziHasTranslations ? ", translations" : ""}${
        flags.serviziHasUpdatedAt ? ", updated_at" : ""
      }`;
      const subCols = `slug, categoria_slug, nome, ordine, attiva${
        flags.sottocategorieHasTranslations ? ", translations" : ""
      }${flags.sottocategorieHasUpdatedAt ? ", updated_at" : ""}`;
      const [catRes, subRes, azCatCounts, azSubCounts, reqCatCounts, reqSubCounts] = await Promise.all([
        queryFn(`SELECT ${catCols} FROM categorie_servizi ORDER BY ordine ASC, nome ASC`),
        queryFn(`SELECT ${subCols} FROM sottocategorie_servizi ORDER BY ordine ASC, nome ASC`),
        flags.hasAziende
          ? queryFn(
              `SELECT LOWER(BTRIM(item)) AS k, COUNT(*)::int AS c
               FROM aziende, unnest(COALESCE(categorie, ARRAY[]::text[])) AS item
               GROUP BY LOWER(BTRIM(item))`
            ).catch(() => ({ rows: [] }))
          : Promise.resolve({ rows: [] }),
        flags.hasAziende
          ? queryFn(
              `SELECT LOWER(BTRIM(item)) AS k, COUNT(*)::int AS c
               FROM aziende, unnest(COALESCE(sottocategorie, ARRAY[]::text[])) AS item
               GROUP BY LOWER(BTRIM(item))`
            ).catch(() => ({ rows: [] }))
          : Promise.resolve({ rows: [] }),
        flags.hasRichieste
          ? queryFn(
              `SELECT LOWER(BTRIM(COALESCE(categoria, ''))) AS k, COUNT(*)::int AS c
               FROM richieste
               WHERE BTRIM(COALESCE(categoria, '')) <> ''
               GROUP BY LOWER(BTRIM(COALESCE(categoria, '')))`
            ).catch(() => ({ rows: [] }))
          : Promise.resolve({ rows: [] }),
        flags.hasRichieste
          ? queryFn(
              `SELECT LOWER(BTRIM(COALESCE(sottocategoria, ''))) AS k, COUNT(*)::int AS c
               FROM richieste
               WHERE BTRIM(COALESCE(sottocategoria, '')) <> ''
               GROUP BY LOWER(BTRIM(COALESCE(sottocategoria, '')))`
            ).catch(() => ({ rows: [] }))
          : Promise.resolve({ rows: [] }),
      ]);

      const toCountMap = (rows: any[]) => {
        const m = new Map<string, number>();
        for (const r of rows || []) {
          const k = normKey(r?.k);
          if (k) m.set(k, Number(r?.c || 0));
        }
        return m;
      };
      const azCatMap = toCountMap(azCatCounts.rows);
      const azSubMap = toCountMap(azSubCounts.rows);
      const reqCatMap = toCountMap(reqCatCounts.rows);
      const reqSubMap = toCountMap(reqSubCounts.rows);

      const built = buildServiceCatalogFromRowsCore(catRes.rows || [], subRes.rows || [], {
        includeInactive: true,
      });

      const items = built.catalog.map((cat: any) => {
        const k = normKey(cat.nome);
        const subs = (cat.sottocategorie || []).map((sub: any) => {
          const sk = normKey(sub.nome);
          const aziende_count = azSubMap.get(sk) || 0;
          const richieste_count = reqSubMap.get(sk) || 0;
          return {
            ...sub,
            aziende_count,
            richieste_count,
            total_linked: aziende_count + richieste_count,
          };
        });
        const aziende_count = azCatMap.get(k) || 0;
        const richieste_count = reqCatMap.get(k) || 0;
        return {
          ...cat,
          sottocategorie: subs,
          subcategories: subs.map((s: any) => s.nome),
          children_count: subs.length,
          aziende_count,
          richieste_count,
          total_linked: subs.length + aziende_count + richieste_count,
        };
      });

      serviziPayload = {
        source: built.source,
        items,
        total_categories: items.length,
        total_subcategories: items.reduce((acc: number, c: any) => acc + c.children_count, 0),
      };
    }

    let prodottiPayload: any = null;
    if (scope === "all" || scope === "prodotti") {
      const cols = `id, parent_id, slug, nome, sort_order, depth, path, attiva${
        flags.prodottiHasTranslations ? ", translations" : ""
      }${flags.prodottiHasUpdatedAt ? ", updated_at" : ""}`;
      const [prodRes, mercById, mercBySlug, mercByCat, mercBySub, mpById, mpBySlug, mpByCat, mpBySub] =
        await Promise.all([
          queryFn(`SELECT ${cols} FROM categorie_prodotti ORDER BY depth ASC, sort_order ASC, id ASC`),
          flags.hasMercatino
            ? queryFn(
                `SELECT categoria_id AS k, COUNT(*)::int AS c FROM mercatino WHERE categoria_id IS NOT NULL GROUP BY categoria_id`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasMercatino
            ? queryFn(
                `SELECT LOWER(BTRIM(categoria_slug)) AS k, COUNT(*)::int AS c FROM mercatino WHERE BTRIM(COALESCE(categoria_slug, '')) <> '' GROUP BY LOWER(BTRIM(categoria_slug))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasMercatino
            ? queryFn(
                `SELECT LOWER(BTRIM(categoria)) AS k, COUNT(*)::int AS c FROM mercatino WHERE BTRIM(COALESCE(categoria, '')) <> '' GROUP BY LOWER(BTRIM(categoria))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasMercatino
            ? queryFn(
                `SELECT LOWER(BTRIM(sottocategoria)) AS k, COUNT(*)::int AS c FROM mercatino WHERE BTRIM(COALESCE(sottocategoria, '')) <> '' GROUP BY LOWER(BTRIM(sottocategoria))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasProdottiMarketplace
            ? queryFn(
                `SELECT categoria_id AS k, COUNT(*)::int AS c FROM prodotti_marketplace WHERE categoria_id IS NOT NULL GROUP BY categoria_id`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasProdottiMarketplace
            ? queryFn(
                `SELECT LOWER(BTRIM(categoria_slug)) AS k, COUNT(*)::int AS c FROM prodotti_marketplace WHERE BTRIM(COALESCE(categoria_slug, '')) <> '' GROUP BY LOWER(BTRIM(categoria_slug))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasProdottiMarketplace
            ? queryFn(
                `SELECT LOWER(BTRIM(categoria)) AS k, COUNT(*)::int AS c FROM prodotti_marketplace WHERE BTRIM(COALESCE(categoria, '')) <> '' GROUP BY LOWER(BTRIM(categoria))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
          flags.hasProdottiMarketplace
            ? queryFn(
                `SELECT LOWER(BTRIM(sottocategoria)) AS k, COUNT(*)::int AS c FROM prodotti_marketplace WHERE BTRIM(COALESCE(sottocategoria, '')) <> '' GROUP BY LOWER(BTRIM(sottocategoria))`
              ).catch(() => ({ rows: [] }))
            : Promise.resolve({ rows: [] }),
        ]);

      const toStrMap = (rows: any[]) => {
        const m = new Map<string, number>();
        for (const r of rows || []) {
          const k = String(r?.k ?? "").trim().toLowerCase();
          if (k) m.set(k, Number(r?.c || 0));
        }
        return m;
      };
      const mIdMap = toStrMap(mercById.rows);
      const mSlugMap = toStrMap(mercBySlug.rows);
      const mCatMap = toStrMap(mercByCat.rows);
      const mSubMap = toStrMap(mercBySub.rows);
      const pIdMap = toStrMap(mpById.rows);
      const pSlugMap = toStrMap(mpBySlug.rows);
      const pCatMap = toStrMap(mpByCat.rows);
      const pSubMap = toStrMap(mpBySub.rows);

      const dbRows = prodRes.rows || [];
      const tree = dbRows.length > 0 ? buildProductTreeFromRowsCore(dbRows, { includeInactive: true }) : [];

      const enrich = (node: any): any => {
        const isRoot = !node.parent_id;
        const idKey = String(node.id || "");
        const slugKey = String(node.slug || "").toLowerCase();
        const nameKey = normKey(node.nome);
        const children = (node.children || []).map(enrich);
        const mercatino_count = Math.max(
          mIdMap.get(idKey) || 0,
          mSlugMap.get(slugKey) || 0,
          isRoot ? mCatMap.get(nameKey) || 0 : mSubMap.get(nameKey) || 0
        );
        const prodotti_marketplace_count = Math.max(
          pIdMap.get(idKey) || 0,
          pSlugMap.get(slugKey) || 0,
          isRoot ? pCatMap.get(nameKey) || 0 : pSubMap.get(nameKey) || 0
        );
        return {
          ...node,
          children,
          children_count: children.length,
          mercatino_count,
          prodotti_marketplace_count,
          total_linked: children.length + mercatino_count + prodotti_marketplace_count,
        };
      };

      const enrichedTree = tree.map(enrich);
      const flatCount = dbRows.length;
      prodottiPayload = {
        source: dbRows.length > 0 ? "neon" : "static",
        items: enrichedTree,
        total_nodes: flatCount,
        total_categories: enrichedTree.length,
        total_subcategories: Math.max(0, flatCount - enrichedTree.length),
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        servizi: serviziPayload,
        prodotti: prodottiPayload,
        schema_capabilities: {
          servizi_translations: flags.serviziHasTranslations,
          sottocategorie_translations: flags.sottocategorieHasTranslations,
          prodotti_translations: flags.prodottiHasTranslations,
        },
      },
    };
  } catch (err: any) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la lettura delle categorie da Neon.") },
    };
  }
}

export async function handleAdminCreateCategory(
  queryFn: CategoryQueryFn,
  rawBody: any
): Promise<CategoryHttpResult> {
  try {
    const domain = String(rawBody?.domain || "servizi").trim().toLowerCase();
    const kind = String(rawBody?.kind || "category").trim().toLowerCase();
    const nome = String(rawBody?.nome ?? rawBody?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    const attiva = rawBody?.attiva !== undefined ? Boolean(rawBody.attiva) : true;
    const ordineRaw = Number(rawBody?.ordine ?? rawBody?.sort_order ?? 0);
    const ordine = Number.isFinite(ordineRaw) ? Math.max(0, Math.round(ordineRaw)) : 0;
    const translations = normalizeTranslationsJsonCore(rawBody?.translations);

    if (!VALID_DOMAINS.has(domain)) {
      return { status: 400, body: { detail: "Dominio categoria non valido (usa 'servizi' o 'prodotti')." } };
    }
    if (!VALID_KINDS.has(kind)) {
      return { status: 400, body: { detail: "Tipo voce non valido (usa 'category' o 'subcategory')." } };
    }
    if (nome.length < 2) {
      return { status: 400, body: { detail: "Inserisci un nome valido (almeno 2 caratteri)." } };
    }

    const flags = await getCategoryColumnFlags(queryFn);
    const customSlug = slugifyCategorySegmentCore(rawBody?.slug || nome);
    if (!customSlug) {
      return { status: 400, body: { detail: "Impossibile generare uno slug valido per questo nome." } };
    }

    if (domain === "servizi") {
      if (kind === "category") {
        const dup = await queryFn(
          `SELECT slug, nome FROM categorie_servizi WHERE slug = $1 OR LOWER(BTRIM(nome)) = LOWER(BTRIM($2)) LIMIT 1`,
          [customSlug, nome]
        );
        if (dup.rows[0]) {
          return {
            status: 409,
            body: { detail: `Esiste già una categoria servizi con lo stesso nome o slug ("${dup.rows[0].nome}").` },
          };
        }
        const nextOrd =
          ordine > 0
            ? ordine
            : Number((await queryFn(`SELECT COALESCE(MAX(ordine), 0)::int + 1 AS n FROM categorie_servizi`)).rows?.[0]?.n || 1);

        const inserted = flags.serviziHasTranslations
          ? await queryFn(
              `INSERT INTO categorie_servizi (slug, nome, ordine, attiva, translations${flags.serviziHasUpdatedAt ? ", updated_at" : ""})
               VALUES ($1, $2, $3, $4, $5::jsonb${flags.serviziHasUpdatedAt ? ", NOW()" : ""})
               RETURNING *`,
              [customSlug, nome, nextOrd, attiva, JSON.stringify(translations)]
            )
          : await queryFn(
              `INSERT INTO categorie_servizi (slug, nome, ordine, attiva)
               VALUES ($1, $2, $3, $4)
               RETURNING *`,
              [customSlug, nome, nextOrd, attiva]
            );
        return {
          status: 201,
          body: { ok: true, domain, kind, item: inserted.rows[0] },
        };
      } else {
        const parentSlug = String(rawBody?.parent_slug ?? rawBody?.categoria_slug ?? rawBody?.parent_key ?? "").trim();
        if (!parentSlug) {
          return { status: 400, body: { detail: "Seleziona la categoria padre per la nuova sottocategoria." } };
        }
        const parentRes = await queryFn(
          `SELECT slug, nome FROM categorie_servizi WHERE slug = $1 LIMIT 1`,
          [parentSlug]
        );
        if (!parentRes.rows[0]) {
          return { status: 404, body: { detail: "Categoria padre non trovata su Neon." } };
        }
        const fullSlugRaw = rawBody?.slug
          ? slugifyCategorySegmentCore(rawBody.slug)
          : `${parentSlug}-${customSlug}`;
        const dup = await queryFn(
          `SELECT slug, nome FROM sottocategorie_servizi
           WHERE slug = $1 OR (categoria_slug = $2 AND LOWER(BTRIM(nome)) = LOWER(BTRIM($3)))
           LIMIT 1`,
          [fullSlugRaw, parentSlug, nome]
        );
        if (dup.rows[0]) {
          return {
            status: 409,
            body: { detail: `Sottocategoria già presente in questa categoria ("${dup.rows[0].nome}").` },
          };
        }
        const nextOrd =
          ordine > 0
            ? ordine
            : Number(
                (
                  await queryFn(
                    `SELECT COALESCE(MAX(ordine), 0)::int + 1 AS n FROM sottocategorie_servizi WHERE categoria_slug = $1`,
                    [parentSlug]
                  )
                ).rows?.[0]?.n || 1
              );
        const inserted = flags.sottocategorieHasTranslations
          ? await queryFn(
              `INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva, translations${
                flags.sottocategorieHasUpdatedAt ? ", updated_at" : ""
              })
               VALUES ($1, $2, $3, $4, $5, $6::jsonb${flags.sottocategorieHasUpdatedAt ? ", NOW()" : ""})
               RETURNING *`,
              [fullSlugRaw, parentSlug, nome, nextOrd, attiva, JSON.stringify(translations)]
            )
          : await queryFn(
              `INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING *`,
              [fullSlugRaw, parentSlug, nome, nextOrd, attiva]
            );
        return {
          status: 201,
          body: { ok: true, domain, kind, item: inserted.rows[0] },
        };
      }
    }

    // domain === "prodotti"
    if (kind === "category") {
      const dup = await queryFn(
        `SELECT id, nome FROM categorie_prodotti
         WHERE slug = $1 OR (parent_id IS NULL AND LOWER(BTRIM(nome)) = LOWER(BTRIM($2)))
         LIMIT 1`,
        [customSlug, nome]
      );
      if (dup.rows[0]) {
        return {
          status: 409,
          body: { detail: `Esiste già una categoria marketplace con questo nome o slug ("${dup.rows[0].nome}").` },
        };
      }
      const nextSort =
        ordine > 0
          ? ordine
          : Number(
              (await queryFn(`SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM categorie_prodotti WHERE parent_id IS NULL`))
                .rows?.[0]?.n || 1
            );
      const inserted = flags.prodottiHasTranslations
        ? await queryFn(
            `INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva, translations${
              flags.prodottiHasUpdatedAt ? ", updated_at" : ""
            })
             VALUES (NULL, $1, $2, $3, 1, $4, $5, $6::jsonb${flags.prodottiHasUpdatedAt ? ", NOW()" : ""})
             RETURNING *`,
            [customSlug, nome, nextSort, nome, attiva, JSON.stringify(translations)]
          )
        : await queryFn(
            `INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
             VALUES (NULL, $1, $2, $3, 1, $4, $5)
             RETURNING *`,
            [customSlug, nome, nextSort, nome, attiva]
          );
      return {
        status: 201,
        body: { ok: true, domain, kind, item: inserted.rows[0] },
      };
    }

    const parentIdNum = Number(rawBody?.parent_id ?? rawBody?.parent_key);
    const parentSlug = String(rawBody?.parent_slug ?? "").trim();
    const parentRes = Number.isFinite(parentIdNum) && parentIdNum > 0
      ? await queryFn(`SELECT id, slug, nome, depth, path FROM categorie_prodotti WHERE id = $1 LIMIT 1`, [parentIdNum])
      : parentSlug
        ? await queryFn(`SELECT id, slug, nome, depth, path FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [parentSlug])
        : { rows: [] };
    const parent = parentRes.rows?.[0];
    if (!parent) {
      return { status: 404, body: { detail: "Categoria padre marketplace non trovata su Neon." } };
    }
    const cleanInputSlug = String(rawBody?.slug || "").trim().toLowerCase();
    const fullSlug = cleanInputSlug
      ? cleanInputSlug
          .split("/")
          .map((s) => slugifyCategorySegmentCore(s))
          .filter(Boolean)
          .join("/")
      : `${parent.slug}/${customSlug}`;
    const dup = await queryFn(
      `SELECT id, nome FROM categorie_prodotti
       WHERE slug = $1 OR (parent_id = $2 AND LOWER(BTRIM(nome)) = LOWER(BTRIM($3)))
       LIMIT 1`,
      [fullSlug, parent.id, nome]
    );
    if (dup.rows[0]) {
      return {
        status: 409,
        body: { detail: `Sottocategoria già presente sotto "${parent.nome}" ("${dup.rows[0].nome}").` },
      };
    }
    const nextSort =
      ordine > 0
        ? ordine
        : Number(
            (
              await queryFn(
                `SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM categorie_prodotti WHERE parent_id = $1`,
                [parent.id]
              )
            ).rows?.[0]?.n || 1
          );
    const nextDepth = (Number(parent.depth) || 1) + 1;
    const nextPath = `${parent.path || parent.nome} > ${nome}`;
    const inserted = flags.prodottiHasTranslations
      ? await queryFn(
          `INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva, translations${
            flags.prodottiHasUpdatedAt ? ", updated_at" : ""
          })
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb${flags.prodottiHasUpdatedAt ? ", NOW()" : ""})
           RETURNING *`,
          [parent.id, fullSlug, nome, nextSort, nextDepth, nextPath, attiva, JSON.stringify(translations)]
        )
      : await queryFn(
          `INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [parent.id, fullSlug, nome, nextSort, nextDepth, nextPath, attiva]
        );
    return {
      status: 201,
      body: { ok: true, domain, kind, item: inserted.rows[0] },
    };
  } catch (err: any) {
    if (String(err?.code || "") === "23505") {
      return { status: 409, body: { detail: "Voce duplicata: esiste già una categoria o slug identico." } };
    }
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la creazione della categoria su Neon.") },
    };
  }
}

async function rebuildProductDescendantPaths(
  queryFn: CategoryQueryFn,
  parentId: number,
  parentPath: string,
  parentDepth: number,
  hasUpdatedAt: boolean
) {
  const children = await queryFn(
    `SELECT id, nome FROM categorie_prodotti WHERE parent_id = $1`,
    [parentId]
  );
  for (const ch of children.rows || []) {
    const chPath = `${parentPath} > ${String(ch.nome || "").trim()}`;
    const chDepth = parentDepth + 1;
    await queryFn(
      hasUpdatedAt
        ? `UPDATE categorie_prodotti SET path = $1, depth = $2, updated_at = NOW() WHERE id = $3`
        : `UPDATE categorie_prodotti SET path = $1, depth = $2 WHERE id = $3`,
      [chPath, chDepth, Number(ch.id)]
    );
    await rebuildProductDescendantPaths(queryFn, Number(ch.id), chPath, chDepth, hasUpdatedAt);
  }
}

export async function handleAdminUpdateCategory(
  queryFn: CategoryQueryFn,
  domainRaw: string,
  kindRaw: string,
  idRaw: string,
  rawBody: any
): Promise<CategoryHttpResult> {
  try {
    const domain = String(domainRaw || "").trim().toLowerCase();
    const kind = String(kindRaw || "").trim().toLowerCase();
    const targetId = decodeURIComponent(String(idRaw || "")).trim();
    if (!VALID_DOMAINS.has(domain) || !VALID_KINDS.has(kind) || !targetId) {
      return { status: 400, body: { detail: "Parametri categoria non validi." } };
    }

    const flags = await getCategoryColumnFlags(queryFn);
    const syncRecords = Boolean(rawBody?.sync_records);

    if (domain === "servizi") {
      const table = kind === "category" ? "categorie_servizi" : "sottocategorie_servizi";
      const hasTrans = kind === "category" ? flags.serviziHasTranslations : flags.sottocategorieHasTranslations;
      const hasUpd = kind === "category" ? flags.serviziHasUpdatedAt : flags.sottocategorieHasUpdatedAt;

      const curRes = await queryFn(`SELECT * FROM ${table} WHERE slug = $1 LIMIT 1`, [targetId]);
      const cur = curRes.rows?.[0];
      if (!cur) {
        return { status: 404, body: { detail: "Voce non trovata su Neon." } };
      }

      const oldNome = String(cur.nome || "").trim();
      const nextNome =
        rawBody?.nome !== undefined || rawBody?.name !== undefined
          ? String(rawBody?.nome ?? rawBody?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120)
          : oldNome;
      if (nextNome.length < 2) {
        return { status: 400, body: { detail: "Il nome deve contenere almeno 2 caratteri." } };
      }

      const nextOrdine =
        rawBody?.ordine !== undefined || rawBody?.sort_order !== undefined
          ? Math.max(0, Math.round(Number(rawBody?.ordine ?? rawBody?.sort_order) || 0))
          : Number(cur.ordine || 0);
      const nextAttiva = rawBody?.attiva !== undefined ? Boolean(rawBody.attiva) : cur.attiva !== false;
      const nextTranslations =
        rawBody?.translations !== undefined
          ? normalizeTranslationsJsonCore(rawBody.translations)
          : normalizeTranslationsJsonCore(cur.translations);

      if (kind === "category") {
        const dup = await queryFn(
          `SELECT slug FROM categorie_servizi WHERE slug <> $1 AND LOWER(BTRIM(nome)) = LOWER(BTRIM($2)) LIMIT 1`,
          [targetId, nextNome]
        );
        if (dup.rows[0]) {
          return { status: 409, body: { detail: `Esiste già un'altra categoria chiamata "${nextNome}".` } };
        }
      } else {
        const dup = await queryFn(
          `SELECT slug FROM sottocategorie_servizi
           WHERE slug <> $1 AND categoria_slug = $2 AND LOWER(BTRIM(nome)) = LOWER(BTRIM($3)) LIMIT 1`,
          [targetId, cur.categoria_slug, nextNome]
        );
        if (dup.rows[0]) {
          return { status: 409, body: { detail: `Esiste già un'altra sottocategoria chiamata "${nextNome}".` } };
        }
      }

      const upd = hasTrans
        ? await queryFn(
            `UPDATE ${table}
             SET nome = $1, ordine = $2, attiva = $3, translations = $4::jsonb${hasUpd ? ", updated_at = NOW()" : ""}
             WHERE slug = $5
             RETURNING *`,
            [nextNome, nextOrdine, nextAttiva, JSON.stringify(nextTranslations), targetId]
          )
        : await queryFn(
            `UPDATE ${table}
             SET nome = $1, ordine = $2, attiva = $3${hasUpd ? ", updated_at = NOW()" : ""}
             WHERE slug = $4
             RETURNING *`,
            [nextNome, nextOrdine, nextAttiva, targetId]
          );

      if (syncRecords && oldNome && oldNome !== nextNome) {
        if (flags.hasAziende) {
          const arrCol = kind === "category" ? "categorie" : "sottocategorie";
          await queryFn(
            `UPDATE aziende
             SET ${arrCol} = array_replace(${arrCol}, $1, $2)
             WHERE $1 = ANY(COALESCE(${arrCol}, ARRAY[]::text[]))`,
            [oldNome, nextNome]
          ).catch(() => {});
        }
        if (flags.hasRichieste) {
          const rCol = kind === "category" ? "categoria" : "sottocategoria";
          await queryFn(
            `UPDATE richieste SET ${rCol} = $2 WHERE LOWER(BTRIM(COALESCE(${rCol}, ''))) = LOWER(BTRIM($1))`,
            [oldNome, nextNome]
          ).catch(() => {});
        }
      }

      return { status: 200, body: { ok: true, domain, kind, item: upd.rows[0] } };
    }

    // domain === "prodotti"
    const numId = Number(targetId);
    const curRes =
      Number.isFinite(numId) && numId > 0
        ? await queryFn(`SELECT * FROM categorie_prodotti WHERE id = $1 LIMIT 1`, [numId])
        : await queryFn(`SELECT * FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [targetId]);
    const cur = curRes.rows?.[0];
    if (!cur) {
      return { status: 404, body: { detail: "Categoria marketplace non trovata su Neon." } };
    }
    const id = Number(cur.id);
    const oldNome = String(cur.nome || "").trim();
    const oldPath = String(cur.path || oldNome).trim();
    const nextNome =
      rawBody?.nome !== undefined || rawBody?.name !== undefined
        ? String(rawBody?.nome ?? rawBody?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120)
        : oldNome;
    if (nextNome.length < 2) {
      return { status: 400, body: { detail: "Il nome deve contenere almeno 2 caratteri." } };
    }
    const nextSort =
      rawBody?.sort_order !== undefined || rawBody?.ordine !== undefined
        ? Math.max(0, Math.round(Number(rawBody?.sort_order ?? rawBody?.ordine) || 0))
        : Number(cur.sort_order || 0);
    const nextAttiva = rawBody?.attiva !== undefined ? Boolean(rawBody.attiva) : cur.attiva !== false;
    const nextTranslations =
      rawBody?.translations !== undefined
        ? normalizeTranslationsJsonCore(rawBody.translations)
        : normalizeTranslationsJsonCore(cur.translations);

    const dup = cur.parent_id
      ? await queryFn(
          `SELECT id FROM categorie_prodotti
           WHERE id <> $1 AND parent_id = $2 AND LOWER(BTRIM(nome)) = LOWER(BTRIM($3)) LIMIT 1`,
          [id, cur.parent_id, nextNome]
        )
      : await queryFn(
          `SELECT id FROM categorie_prodotti
           WHERE id <> $1 AND parent_id IS NULL AND LOWER(BTRIM(nome)) = LOWER(BTRIM($2)) LIMIT 1`,
          [id, nextNome]
        );
    if (dup.rows[0]) {
      return { status: 409, body: { detail: `Esiste già un'altra voce chiamata "${nextNome}" nello stesso livello.` } };
    }

    let nextPath = nextNome;
    let nextDepth = 1;
    if (cur.parent_id) {
      const pRes = await queryFn(`SELECT path, nome, depth FROM categorie_prodotti WHERE id = $1 LIMIT 1`, [
        cur.parent_id,
      ]);
      const p = pRes.rows?.[0];
      if (p) {
        nextDepth = (Number(p.depth) || 1) + 1;
        nextPath = `${String(p.path || p.nome).trim()} > ${nextNome}`;
      }
    }

    const upd = flags.prodottiHasTranslations
      ? await queryFn(
          `UPDATE categorie_prodotti
           SET nome = $1, sort_order = $2, attiva = $3, path = $4, depth = $5, translations = $6::jsonb${
             flags.prodottiHasUpdatedAt ? ", updated_at = NOW()" : ""
           }
           WHERE id = $7
           RETURNING *`,
          [nextNome, nextSort, nextAttiva, nextPath, nextDepth, JSON.stringify(nextTranslations), id]
        )
      : await queryFn(
          `UPDATE categorie_prodotti
           SET nome = $1, sort_order = $2, attiva = $3, path = $4, depth = $5${
             flags.prodottiHasUpdatedAt ? ", updated_at = NOW()" : ""
           }
           WHERE id = $6
           RETURNING *`,
          [nextNome, nextSort, nextAttiva, nextPath, nextDepth, id]
        );

    if (oldPath !== nextPath) {
      await rebuildProductDescendantPaths(queryFn, id, nextPath, nextDepth, flags.prodottiHasUpdatedAt);
    }

    if (syncRecords && oldNome && oldNome !== nextNome) {
      const isRoot = !cur.parent_id;
      if (flags.hasMercatino) {
        await queryFn(
          isRoot
            ? `UPDATE mercatino SET categoria = $2, categoria_path = CASE WHEN categoria_path IS NOT NULL THEN regexp_replace(categoria_path, '^' || $1, $2) ELSE categoria_path END WHERE categoria_id = $3 OR LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($1))`
            : `UPDATE mercatino SET sottocategoria = $2, categoria_path = $4 WHERE categoria_id = $3 OR LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($1))`,
          isRoot ? [oldNome, nextNome, id] : [oldNome, nextNome, id, nextPath]
        ).catch(() => {});
      }
      if (flags.hasProdottiMarketplace) {
        await queryFn(
          isRoot
            ? `UPDATE prodotti_marketplace SET categoria = $2 WHERE categoria_id = $3 OR LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($1))`
            : `UPDATE prodotti_marketplace SET sottocategoria = $2, categoria_path = $4 WHERE categoria_id = $3 OR LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($1))`,
          isRoot ? [oldNome, nextNome, id] : [oldNome, nextNome, id, nextPath]
        ).catch(() => {});
      }
    }

    return { status: 200, body: { ok: true, domain, kind, item: upd.rows[0] } };
  } catch (err: any) {
    if (String(err?.code || "") === "23505") {
      return { status: 409, body: { detail: "Esiste già una categoria con lo stesso nome." } };
    }
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante l'aggiornamento della categoria su Neon.") },
    };
  }
}

export async function handleAdminDeleteCategory(
  queryFn: CategoryQueryFn,
  domainRaw: string,
  kindRaw: string,
  idRaw: string,
  opts: { action?: string | null; reassign_to?: string | null } = {}
): Promise<CategoryHttpResult> {
  try {
    const domain = String(domainRaw || "").trim().toLowerCase();
    const kind = String(kindRaw || "").trim().toLowerCase();
    const targetId = decodeURIComponent(String(idRaw || "")).trim();
    const action = String(opts.action || "block").trim().toLowerCase();
    const reassignTo = String(opts.reassign_to || "").trim();

    if (!VALID_DOMAINS.has(domain) || !VALID_KINDS.has(kind) || !targetId) {
      return { status: 400, body: { detail: "Parametri categoria non validi." } };
    }

    const flags = await getCategoryColumnFlags(queryFn);

    if (domain === "servizi") {
      const table = kind === "category" ? "categorie_servizi" : "sottocategorie_servizi";
      const hasUpd = kind === "category" ? flags.serviziHasUpdatedAt : flags.sottocategorieHasUpdatedAt;
      const curRes = await queryFn(`SELECT * FROM ${table} WHERE slug = $1 LIMIT 1`, [targetId]);
      const cur = curRes.rows?.[0];
      if (!cur) return { status: 404, body: { detail: "Voce non trovata su Neon." } };

      const counts = await computeServiceCategoryUsage(
        queryFn,
        flags,
        kind as "category" | "subcategory",
        String(cur.slug),
        String(cur.nome)
      );

      if (action === "deactivate") {
        await queryFn(
          `UPDATE ${table} SET attiva = FALSE${hasUpd ? ", updated_at = NOW()" : ""} WHERE slug = $1`,
          [targetId]
        );
        if (kind === "category") {
          await queryFn(
            `UPDATE sottocategorie_servizi SET attiva = FALSE${
              flags.sottocategorieHasUpdatedAt ? ", updated_at = NOW()" : ""
            } WHERE categoria_slug = $1`,
            [targetId]
          );
        }
        return {
          status: 200,
          body: { ok: true, action: "deactivated", id: targetId, counts },
        };
      }

      if (counts.total_linked > 0 && action === "reassign") {
        if (!reassignTo || reassignTo === targetId) {
          return {
            status: 400,
            body: { detail: "Seleziona una categoria/sottocategoria di destinazione valida per la riassegnazione." },
          };
        }
        const dstRes = await queryFn(`SELECT * FROM ${table} WHERE slug = $1 LIMIT 1`, [reassignTo]);
        const dst = dstRes.rows?.[0];
        if (!dst) {
          return { status: 404, body: { detail: "Categoria di destinazione non trovata." } };
        }
        const oldName = String(cur.nome);
        const dstName = String(dst.nome);

        if (kind === "category") {
          await queryFn(
            `UPDATE sottocategorie_servizi SET categoria_slug = $1 WHERE categoria_slug = $2
             AND NOT EXISTS (
               SELECT 1 FROM sottocategorie_servizi ex
               WHERE ex.categoria_slug = $1 AND LOWER(BTRIM(ex.nome)) = LOWER(BTRIM(sottocategorie_servizi.nome))
             )`,
            [reassignTo, targetId]
          );
          // Rimuove solo eventuali duplicati già esistenti nella destinazione
          const rem = await queryFn(
            `SELECT COUNT(*)::int AS c FROM sottocategorie_servizi WHERE categoria_slug = $1`,
            [targetId]
          );
          if (Number(rem.rows?.[0]?.c || 0) > 0) {
            return {
              status: 409,
              body: {
                detail:
                  "Alcune sottocategorie hanno già lo stesso nome nella categoria di destinazione. Rinominale o disattiva la categoria prima di rimuoverla.",
                code: "SUBCATEGORY_NAME_CONFLICT",
                counts,
              },
            };
          }
        }

        if (flags.hasAziende) {
          const arrCol = kind === "category" ? "categorie" : "sottocategorie";
          await queryFn(
            `UPDATE aziende
             SET ${arrCol} = (
               SELECT ARRAY(
                 SELECT DISTINCT CASE WHEN LOWER(BTRIM(x)) = LOWER(BTRIM($1)) THEN $2 ELSE x END
                 FROM unnest(COALESCE(${arrCol}, ARRAY[]::text[])) AS x
               )
             )
             WHERE EXISTS (
               SELECT 1 FROM unnest(COALESCE(${arrCol}, ARRAY[]::text[])) AS item
               WHERE LOWER(BTRIM(item)) = LOWER(BTRIM($1))
             )`,
            [oldName, dstName]
          );
        }
        if (flags.hasRichieste) {
          const rCol = kind === "category" ? "categoria" : "sottocategoria";
          await queryFn(
            `UPDATE richieste SET ${rCol} = $2 WHERE LOWER(BTRIM(COALESCE(${rCol}, ''))) = LOWER(BTRIM($1))`,
            [oldName, dstName]
          );
        }

        await queryFn(`DELETE FROM ${table} WHERE slug = $1`, [targetId]);
        return {
          status: 200,
          body: { ok: true, action: "reassigned_and_deleted", id: targetId, reassigned_to: reassignTo, counts },
        };
      }

      if (counts.total_linked > 0) {
        return {
          status: 409,
          body: {
            detail: `Impossibile eliminare "${cur.nome}": è collegata a ${counts.children_count} sottocategorie, ${counts.aziende_count} aziende e ${counts.richieste_count} richieste. Disattivala o riassegna prima i record.`,
            code: "CATEGORY_IN_USE",
            can_deactivate: true,
            can_reassign: true,
            counts,
          },
        };
      }

      await queryFn(`DELETE FROM ${table} WHERE slug = $1`, [targetId]);
      return { status: 200, body: { ok: true, action: "deleted", id: targetId, counts } };
    }

    // domain === "prodotti"
    const numId = Number(targetId);
    const curRes =
      Number.isFinite(numId) && numId > 0
        ? await queryFn(`SELECT * FROM categorie_prodotti WHERE id = $1 LIMIT 1`, [numId])
        : await queryFn(`SELECT * FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [targetId]);
    const cur = curRes.rows?.[0];
    if (!cur) return { status: 404, body: { detail: "Categoria marketplace non trovata su Neon." } };

    const id = Number(cur.id);
    const isRoot = !cur.parent_id;
    const counts = await computeProductCategoryUsage(
      queryFn,
      flags,
      id,
      String(cur.slug),
      String(cur.nome),
      isRoot
    );

    if (action === "deactivate") {
      await queryFn(
        `UPDATE categorie_prodotti SET attiva = FALSE${flags.prodottiHasUpdatedAt ? ", updated_at = NOW()" : ""} WHERE id = $1`,
        [id]
      );
      if (isRoot) {
        await queryFn(
          `UPDATE categorie_prodotti SET attiva = FALSE${
            flags.prodottiHasUpdatedAt ? ", updated_at = NOW()" : ""
          } WHERE parent_id = $1`,
          [id]
        );
      }
      return { status: 200, body: { ok: true, action: "deactivated", id, counts } };
    }

    if (counts.total_linked > 0 && action === "reassign") {
      const dstNum = Number(reassignTo);
      const dstRes =
        Number.isFinite(dstNum) && dstNum > 0
          ? await queryFn(`SELECT * FROM categorie_prodotti WHERE id = $1 LIMIT 1`, [dstNum])
          : await queryFn(`SELECT * FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [reassignTo]);
      const dst = dstRes.rows?.[0];
      if (!dst || Number(dst.id) === id) {
        return {
          status: 400,
          body: { detail: "Seleziona una categoria marketplace di destinazione valida." },
        };
      }

      if (counts.children_count > 0) {
        await queryFn(
          `UPDATE categorie_prodotti SET parent_id = $1${flags.prodottiHasUpdatedAt ? ", updated_at = NOW()" : ""}
           WHERE parent_id = $2`,
          [Number(dst.id), id]
        );
        await rebuildProductDescendantPaths(
          queryFn,
          Number(dst.id),
          String(dst.path || dst.nome),
          Number(dst.depth) || 1,
          flags.prodottiHasUpdatedAt
        );
      }

      const dstIsRoot = !dst.parent_id;
      const dstRootName = String(dst.path || dst.nome).split(">")[0].trim() || String(dst.nome);
      const dstSubPath = dstIsRoot ? null : String(dst.path || dst.nome).split(">").slice(1).join(" > ").trim();

      if (flags.hasMercatino) {
        await queryFn(
          `UPDATE mercatino
           SET categoria_id = $1,
               categoria_slug = $2,
               categoria_path = $3,
               categoria = $4,
               sottocategoria = COALESCE($5, sottocategoria)
           WHERE categoria_id = $6
              OR LOWER(BTRIM(COALESCE(categoria_slug, ''))) = LOWER(BTRIM($7))
              OR (${isRoot ? "LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($8))" : "LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($8))"})`,
          [Number(dst.id), String(dst.slug), String(dst.path || dst.nome), dstRootName, dstSubPath, id, String(cur.slug), String(cur.nome)]
        );
      }
      if (flags.hasProdottiMarketplace) {
        await queryFn(
          `UPDATE prodotti_marketplace
           SET categoria_id = $1,
               categoria_slug = $2,
               categoria_path = $3,
               categoria = $4,
               sottocategoria = COALESCE($5, sottocategoria)
           WHERE categoria_id = $6
              OR LOWER(BTRIM(COALESCE(categoria_slug, ''))) = LOWER(BTRIM($7))
              OR (${isRoot ? "LOWER(BTRIM(COALESCE(categoria, ''))) = LOWER(BTRIM($8))" : "LOWER(BTRIM(COALESCE(sottocategoria, ''))) = LOWER(BTRIM($8))"})`,
          [Number(dst.id), String(dst.slug), String(dst.path || dst.nome), dstRootName, dstSubPath, id, String(cur.slug), String(cur.nome)]
        );
      }

      await queryFn(`DELETE FROM categorie_prodotti WHERE id = $1`, [id]);
      return {
        status: 200,
        body: { ok: true, action: "reassigned_and_deleted", id, reassigned_to: dst.id, counts },
      };
    }

    if (counts.total_linked > 0) {
      return {
        status: 409,
        body: {
          detail: `Impossibile eliminare "${cur.nome}": è collegata a ${counts.children_count} sottocategorie, ${counts.mercatino_count} annunci e ${counts.prodotti_marketplace_count} prodotti. Disattivala o riassegna prima i record.`,
          code: "CATEGORY_IN_USE",
          can_deactivate: true,
          can_reassign: true,
          counts,
        },
      };
    }

    await queryFn(`DELETE FROM categorie_prodotti WHERE id = $1`, [id]);
    return { status: 200, body: { ok: true, action: "deleted", id, counts } };
  } catch (err: any) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la rimozione della categoria su Neon.") },
    };
  }
}

export interface ServiceMacrocategorySeed {
  slug: string;
  nome: string;
  ordine: number;
  sottocategorie: string[];
}

export const MISSING_SERVICE_MACROCATEGORIES_SEED: ServiceMacrocategorySeed[] = [
  {
    slug: "progettazione-e-direzione-lavori",
    nome: "Progettazione e direzione lavori",
    ordine: 12,
    sottocategorie: [
      "Architetti",
      "Ingegneri civili e strutturali",
      "Ingegneri edili",
      "Geometri",
      "Periti edili",
      "Interior designer / Arredatori d'interni",
      "Progettisti del verde / Paesaggisti",
    ],
  },
  {
    slug: "catasto-rilievi-e-pratiche",
    nome: "Catasto, rilievi e pratiche",
    ordine: 13,
    sottocategorie: [
      "Pratiche edilizie e CILA / SCIA / Permessi",
      "Catasto e volture catastali",
      "Rilievi topografici e laser scanner",
      "Droni per ispezioni e rilievi",
      "Frazionamenti e riconfinazioni",
      "Stime immobiliari e perizie di parte",
      "Consulenze tecniche (CTP)",
      "Accatastamenti e planimetrie",
    ],
  },
  {
    slug: "impianti-energia-e-certificazioni",
    nome: "Impianti, energia e certificazioni",
    ordine: 14,
    sottocategorie: [
      "Certificazioni energetiche (APE)",
      "Termotecnici / Ingegneri energetici",
      "Diagnosi energetiche e riqualificazione",
      "Progettazione impianti elettrici",
      "Progettazione impianti idrici e termoidraulici",
      "Collaudi e verifiche impianti",
      "Consulenti fotovoltaico e comunità energetiche",
    ],
  },
  {
    slug: "sicurezza-acustica-e-norme",
    nome: "Sicurezza, acustica e norme",
    ordine: 15,
    sottocategorie: [
      "Coordinatori della sicurezza (CSP / CSE)",
      "Piani di sicurezza e cantieri (PSC / POS)",
      "Tecnici competenti in acustica",
      "Prevenzione incendi e pratiche VV.F.",
      "Geologi e indagini geognostiche",
      "Collaudatori statici e strutturali",
      "Direzione lavori e contabilità di cantiere",
    ],
  },
  {
    slug: "consulenza-operativa-e-bonus",
    nome: "Consulenza operativa e bonus",
    ordine: 16,
    sottocategorie: [
      "Pratiche detrazioni e bonus edilizi",
      "Computi metrici e capitolati",
      "Gestione appalti e verifica fornitori",
      "Due diligence tecnico-immobiliare",
    ],
  },
  {
    slug: "legale-e-avvocati",
    nome: "Legale e Avvocati",
    ordine: 17,
    sottocategorie: [
      "Avvocato civilista",
      "Avvocato penalista",
      "Avvocato del lavoro",
      "Avvocato amministrativista",
      "Avvocato tributarista / fiscale",
      "Diritto immobiliare e locazioni",
      "Diritto condominiale",
      "Recupero crediti e contrattualistica",
      "Risarcimento danni e infortunistica",
      "Consulenza legale per imprese e appalti",
    ],
  },
];

export async function handleAdminSyncServiceCategories(
  queryFn: CategoryQueryFn
): Promise<CategoryHttpResult> {
  try {
    // Non-destructive table safeguard matching 003_categories_management.sql
    await queryFn(`
      CREATE TABLE IF NOT EXISTS categorie_servizi (
        slug TEXT PRIMARY KEY,
        nome TEXT UNIQUE NOT NULL,
        ordine INTEGER NOT NULL DEFAULT 0,
        attiva BOOLEAN NOT NULL DEFAULT TRUE
      )
    `);
    await queryFn(`
      CREATE TABLE IF NOT EXISTS sottocategorie_servizi (
        slug TEXT PRIMARY KEY,
        categoria_slug TEXT NOT NULL REFERENCES categorie_servizi(slug) ON DELETE CASCADE,
        nome TEXT NOT NULL,
        ordine INTEGER NOT NULL DEFAULT 0,
        attiva BOOLEAN NOT NULL DEFAULT TRUE,
        UNIQUE (categoria_slug, nome)
      )
    `);

    let insertedCategories = 0;
    let skippedCategories = 0;
    let insertedSubcategories = 0;
    let skippedSubcategories = 0;
    const insertedCategoryNames: string[] = [];

    for (const macro of MISSING_SERVICE_MACROCATEGORIES_SEED) {
      const catInsert = await queryFn(
        `INSERT INTO categorie_servizi (slug, nome, ordine, attiva)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT DO NOTHING
         RETURNING slug, nome`,
        [macro.slug, macro.nome, macro.ordine]
      );
      if (catInsert.rows?.[0]) {
        insertedCategories += 1;
        insertedCategoryNames.push(String(catInsert.rows[0].nome));
      } else {
        skippedCategories += 1;
      }

      const parentLookup = await queryFn(
        `SELECT slug FROM categorie_servizi
         WHERE slug = $1 OR LOWER(BTRIM(nome)) = LOWER(BTRIM($2))
         LIMIT 1`,
        [macro.slug, macro.nome]
      );
      const effectiveParentSlug = String(parentLookup.rows?.[0]?.slug || "").trim();
      if (!effectiveParentSlug) continue;

      for (let idx = 0; idx < macro.sottocategorie.length; idx++) {
        const subName = macro.sottocategorie[idx];
        const subSlug = `${effectiveParentSlug}-${slugifyCategorySegmentCore(subName)}`.slice(0, 190);
        const subInsert = await queryFn(
          `INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva)
           VALUES ($1, $2, $3, $4, TRUE)
           ON CONFLICT DO NOTHING
           RETURNING slug`,
          [subSlug, effectiveParentSlug, subName, idx + 1]
        );
        if (subInsert.rows?.[0]) {
          insertedSubcategories += 1;
        } else {
          skippedSubcategories += 1;
        }
      }
    }

    const [totCatRes, totSubRes] = await Promise.all([
      queryFn(`SELECT COUNT(*)::int AS c FROM categorie_servizi`),
      queryFn(`SELECT COUNT(*)::int AS c FROM sottocategorie_servizi`),
    ]);

    return {
      status: 200,
      body: {
        ok: true,
        inserted_categories: insertedCategories,
        skipped_categories: skippedCategories,
        inserted_subcategories: insertedSubcategories,
        skipped_subcategories: skippedSubcategories,
        inserted_category_names: insertedCategoryNames,
        total_categories: Number(totCatRes.rows?.[0]?.c || 0),
        total_subcategories: Number(totSubRes.rows?.[0]?.c || 0),
        message:
          insertedCategories === 0 && insertedSubcategories === 0
            ? "Tutte le macrocategorie e sottocategorie sono già sincronizzate su Neon."
            : `Sincronizzazione completata: +${insertedCategories} macrocategorie e +${insertedSubcategories} sottocategorie aggiunte (nessun dato storico modificato).`,
      },
    };
  } catch (err: any) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la sincronizzazione delle categorie su Neon.") },
    };
  }
}

