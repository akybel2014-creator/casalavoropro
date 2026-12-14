import { resolveAnnuncioCategory, resolveProductCategoryNode } from "@/lib/serviceCategories";

export function parseCatalogCsvRows(text) {
    const cleaned = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!cleaned) return [];

    const firstNewline = cleaned.search(/\r?\n/);
    const headerLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semiCount = (headerLine.match(/;/g) || []).length;
    const tabCount = (headerLine.match(/\t/g) || []).length;
    const delimiter =
        tabCount > semiCount && tabCount > commaCount ? "\t" : semiCount > commaCount ? ";" : ",";

    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        const next = cleaned[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(field.trim());
            field = "";
        } else if (ch === "\r" && next === "\n") {
            row.push(field.trim());
            if (row.some((c) => c !== "")) rows.push(row);
            row = [];
            field = "";
            i++;
        } else if (ch === "\n" || ch === "\r") {
            row.push(field.trim());
            if (row.some((c) => c !== "")) rows.push(row);
            row = [];
            field = "";
        } else {
            field += ch;
        }
    }
    row.push(field.trim());
    if (row.some((c) => c !== "")) rows.push(row);

    if (rows.length < 2) {
        throw new Error("Il CSV deve contenere una riga di intestazione e almeno un prodotto.");
    }

    const headers = rows[0].map((h) => h.trim());
    return rows.slice(1).map((cells, idx) => {
        const obj = { __line: idx + 2 };
        headers.forEach((key, colIdx) => {
            if (key) obj[key] = cells[colIdx] ?? "";
        });
        return obj;
    });
}

export function normalizeCatalogPrice(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return null;
    if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : null;
    let cleaned = String(raw).replace(/[€$\s]/g, "").trim();
    if (cleaned.includes(",") && cleaned.includes(".")) {
        if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
            cleaned = cleaned.replace(/\./g, "").replace(",", ".");
        } else {
            cleaned = cleaned.replace(/,/g, "");
        }
    } else if (cleaned.includes(",")) {
        cleaned = cleaned.replace(",", ".");
    }
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function normalizeCatalogBool(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return true;
    if (typeof raw === "boolean") return raw;
    const s = String(raw).trim().toLowerCase();
    if (["false", "0", "no", "non disponibile", "esaurito"].includes(s)) return false;
    return true;
}

export function normalizeCatalogCondizione(raw, fallback = "nuovo") {
    const s = String(raw ?? "").trim().toLowerCase();
    if (!s) return fallback;
    if (s === "nuovo" || s === "new" || s.includes("nuov")) return "nuovo";
    if (s === "usato" || s === "used" || ["ottimo", "buono", "revisionato", "da sistemare"].includes(s) || s.includes("usat")) {
        return "usato";
    }
    return fallback;
}

export function parseCsvBulkCatalog(text, defaults = {}) {
    const rawRows = parseCatalogCsvRows(text);
    const defaultCat = resolveAnnuncioCategory(defaults.categoria) || "Vendita & Usato";
    const defaultSub = String(defaults.sottocategoria || "").trim() || "";
    const defaultSlug = String(defaults.categoria_slug || "").trim().toLowerCase() || "";
    const defaultCond = normalizeCatalogCondizione(defaults.condizione, "nuovo");
    const tree = defaults.albero_categorie_prodotti || null;

    const validProducts = [];
    const errors = [];

    for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        const line = row.__line || i + 2;
        const entries = {};
        for (const [k, v] of Object.entries(row)) {
            if (k !== "__line") entries[String(k).trim().toLowerCase()] = v;
        }

        const titolo = String(
            entries.titolo ?? entries.nome ?? entries.name ?? entries.title ?? entries.prodotto ?? entries.articolo ?? ""
        ).trim();
        if (!titolo) {
            errors.push({ line, message: "Titolo prodotto mancante" });
            continue;
        }

        const rawPrice = entries.prezzo ?? entries.price ?? entries.costo;
        const prezzo = normalizeCatalogPrice(rawPrice);
        if (prezzo === null || prezzo <= 0) {
            errors.push({ line, message: `Prezzo non valido o mancante per "${titolo}"` });
            continue;
        }

        const rawCategoria = String(entries.categoria ?? entries.category ?? entries.reparto ?? "").trim();
        const rawSub = String(
            entries.sottocategoria ?? entries.subcategory ?? entries.sottocategoria_prodotto ?? entries.reparto_dettaglio ?? ""
        ).trim();
        const rawSlug = String(entries.categoria_slug ?? entries.slug ?? "").trim().toLowerCase();

        const useDefaultSub = !rawSub && (!rawCategoria || resolveAnnuncioCategory(rawCategoria) === defaultCat);
        const effCatInput = rawCategoria || defaultCat;
        const effSubInput = rawSub || (useDefaultSub ? defaultSub : "");
        const effSlugInput = rawSlug || (!rawCategoria && !rawSub ? defaultSlug : "");

        const node = resolveProductCategoryNode(tree, effCatInput, effSubInput, effSlugInput);
        const categoria = node ? node.root_nome : (resolveAnnuncioCategory(effCatInput) || defaultCat);
        const sottocategoria = node ? (node.sub_path || effSubInput) : effSubInput;
        const categoria_slug = node ? node.slug : (effSlugInput || null);
        const categoria_path = node ? node.path : (sottocategoria ? `${categoria} > ${sottocategoria}` : categoria);

        const condizione = normalizeCatalogCondizione(
            entries.condizione ?? entries.stato_prodotto ?? entries.stato ?? entries.modalita,
            defaultCond
        );
        const descrizione = String(entries.descrizione ?? entries.description ?? entries.note ?? entries.dettagli ?? "").trim();
        const disponibilita = normalizeCatalogBool(
            entries.disponibilita ?? entries.disponibile ?? entries.in_stock ?? entries.attivo
        );
        const immagine_url = String(
            entries.immagine_url ?? entries.immagine ?? entries.image_url ?? entries.image ?? entries.foto ?? ""
        ).trim();

        validProducts.push({
            titolo,
            categoria,
            sottocategoria: sottocategoria || null,
            categoria_slug: categoria_slug || null,
            categoria_path: categoria_path || null,
            condizione,
            descrizione,
            prezzo,
            disponibilita,
            immagine_url,
        });
    }

    return {
        totalRows: rawRows.length,
        validProducts,
        errors,
    };
}

export function buildBulkCsvTemplate() {
    return [
        "titolo;categoria;sottocategoria;condizione;prezzo;descrizione;disponibilita;immagine_url",
        "Betoniera professionale 350L silenziata;Edilizia;Betoniere e impastatrici;nuovo;890.00;Betoniera da cantiere ad alta resa con motore protetto;true;",
        "Miniescavatore cingolato 18 q.li ex-noleggio;Vendita & Usato;Mezzi e macchinari ex-noleggio;usato;14500.00;Mezzo revisionato con 1200 ore certificate e benna inclusa;true;",
    ].join("\n");
}
