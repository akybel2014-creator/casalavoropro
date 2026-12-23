const NOISE_LINE_RE =
    /^(?:mi\s+piace|condividi|segnala|altro|leggi\s+tutto|mostra\s+altro|condividi\s+recensione|segnala\s+recensione|nuovo|foto\s+del\s+profilo|avatar|risposta\s+del\s+proprietario.*|⋮|\.{3}|•)$/i;

const AUTHOR_META_RE =
    /(?:local\s+guide|contribut[oi]|\brecension[ei]\b|\bfot[oa]\b|\bvalutazion[ei]\b|\breviews?\b|\bphotos?\b)/i;

const PERIOD_RE =
    /\b(oggi|ieri|today|yesterday|(?:un|una|a|an)\s+(?:giorn[oa]|settiman[ae]|mes[ei]|ann[oi]|or[ae]|day|week|month|year|hour)\s+(?:fa|ago)|\d+\s+(?:second[oi]|minut[oi]|or[ae]|giorn[oi]|settiman[ae]|mes[ei]|ann[oi]|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+(?:fa|ago))\b/i;

const EXPLICIT_DATE_RE =
    /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}\s+(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\s+\d{2,4})\b/i;

const POSITIVA_LINE_RE = /^(?:positiv[ae]|aspett[oi]\s+positiv[oi]|punti\s+di\s+forza)\s*(?:[:\-–]\s*(.*))?$/i;
const SERVIZI_LINE_RE = /^(?:serviz[io]|categori[ae])\s*(?:[:\-–]\s*(.*))?$/i;
const LOCATION_LINE_RE = /^(?:citt[àa]|zona|localit[àa]|comune)\s*[:\-–]\s*(.+)$/i;
const AVATAR_LINE_RE = /^(?:avatar|foto(?:\s+profilo)?|immagine)\s*[:\-–]\s*(https?:\/\/\S+|data:image\/\S+)$/i;

const STAR_GLYPH_RE = /[★⭐🌟\ue838]/g;
const EMPTY_STAR_GLYPH_RE = /[☆\ue839]/g;
const NUMERIC_RATING_RE =
    /(?:^|[^\d.,])([1-5])(?:[.,]([0-9]))?\s*(?:\/\s*5|su\s*5|di\s*5|out\s+of\s+5|of\s+5|stell[ae](?:\s+su\s*5)?|stars?(?:\s+out\s+of\s*5)?|★)(?=$|\s|[.,;:!?)])/i;
const NUMERIC_RATING_GLOBAL_RE =
    /(?:^|[^\d.,])([1-5])(?:[.,]([0-9]))?\s*(?:\/\s*5|su\s*5|di\s*5|out\s+of\s+5|of\s+5|stell[ae](?:\s+su\s*5)?|stars?(?:\s+out\s+of\s*5)?|★)(?=$|\s|[.,;:!?)])/gi;
const LABELED_RATING_RE =
    /\b(?:valutazione|voto|stelle|rating|punteggio|score)\s*[:=\-–]?\s*([1-5])(?:[.,]([0-9]))?(?:\s*(?:\/\s*5|su\s*5|di\s*5))?\b/i;
const LABELED_RATING_GLOBAL_RE =
    /\b(?:valutazione|voto|stelle|rating|punteggio|score)\s*[:=\-–]?\s*([1-5])(?:[.,]([0-9]))?(?:\s*(?:\/\s*5|su\s*5|di\s*5))?\b/gi;
const SCORE_PREFIX_RE = /^\s*(?:[★⭐🌟\ue838]\s*)?([1-5])(?:[.,]([0-9]))?\s*(?:[·•|,\-–]|$)/;

const IT_MONTHS = {
    gen: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    mag: 4,
    giu: 5,
    lug: 6,
    ago: 7,
    set: 8,
    ott: 9,
    nov: 10,
    dic: 11,
};

export function computeApproxCreatedAtFromPeriod(periodText) {
    const raw = String(periodText || "").trim();
    if (!raw) return new Date().toISOString();

    const now = new Date();
    const low = raw.toLowerCase();

    if (/\b(oggi|today)\b/.test(low)) return now.toISOString();
    if (/\b(ieri|yesterday)\b/.test(low)) {
        return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    }

    const relMatch = low.match(
        /\b(un|una|a|an|\d+)\s+(second[oi]|minut[oi]|or[ae]|giorn[oi]|settiman[ae]|mes[ei]|ann[oi]|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+(?:fa|ago)\b/
    );
    if (relMatch) {
        const qtyRaw = relMatch[1];
        const qty = /^(un|una|a|an)$/.test(qtyRaw) ? 1 : Math.max(1, Number(qtyRaw) || 1);
        const unit = relMatch[2];
        let ms = 0;
        if (/^(second|minut|or|hour)/.test(unit)) {
            ms = qty * 60 * 60 * 1000;
        } else if (/^(giorn|day)/.test(unit)) {
            ms = qty * 24 * 60 * 60 * 1000;
        } else if (/^(settiman|week)/.test(unit)) {
            ms = qty * 7 * 24 * 60 * 60 * 1000;
        } else if (/^(mes|month)/.test(unit)) {
            ms = qty * 30 * 24 * 60 * 60 * 1000;
        } else if (/^(ann|year)/.test(unit)) {
            ms = qty * 365 * 24 * 60 * 60 * 1000;
        }
        if (ms > 0) {
            return new Date(now.getTime() - ms).toISOString();
        }
    }

    const isoMatch = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (isoMatch) {
        const d = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T12:00:00.000Z`);
        if (!Number.isNaN(d.getTime())) return d.toISOString();
    }

    const dmyMatch = raw.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);
    if (dmyMatch) {
        const day = Number(dmyMatch[1]);
        const month = Number(dmyMatch[2]) - 1;
        let year = Number(dmyMatch[3]);
        if (year < 100) year += 2000;
        const d = new Date(Date.UTC(year, month, day, 12, 0, 0));
        if (!Number.isNaN(d.getTime())) return d.toISOString();
    }

    const itDateMatch = low.match(/\b(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\s+(\d{2,4})\b/);
    if (itDateMatch) {
        const day = Number(itDateMatch[1]);
        const month = IT_MONTHS[itDateMatch[2]] ?? 0;
        let year = Number(itDateMatch[3]);
        if (year < 100) year += 2000;
        const d = new Date(Date.UTC(year, month, day, 12, 0, 0));
        if (!Number.isNaN(d.getTime())) return d.toISOString();
    }

    return now.toISOString();
}

export function extractRatingFromLine(rawLine) {
    const line = String(rawLine || "").replace(/\uFE0F/g, "").trim();
    if (!line) return null;

    // 1. Prima controlla forme numeriche esplicite ("4 stelle su 5", "3/5", "2 su 5", "4 stars", "Valutazione: 3")
    // per evitare che "⭐ 3/5" venga contato come 1 stella dal singolo simbolo emoji.
    const numMatch = line.match(NUMERIC_RATING_RE) || line.match(LABELED_RATING_RE);
    if (numMatch) {
        const val = Number(`${numMatch[1]}.${numMatch[2] || "0"}`);
        if (Number.isFinite(val) && val >= 1 && val <= 5) {
            return Math.min(5, Math.max(1, Math.round(val)));
        }
    }

    const withoutPeriods = line
        .replace(new RegExp(PERIOD_RE.source, "gi"), " ")
        .replace(new RegExp(EXPLICIT_DATE_RE.source, "gi"), " ")
        .trim();

    // 2. Punteggi tipo Google Maps "4,0 · 2 mesi fa" oppure "⭐ 3 · 1 mese fa" oppure "3,0"
    const filled = (line.match(STAR_GLYPH_RE) || []).length;
    const empty = (line.match(EMPTY_STAR_GLYPH_RE) || []).length;

    const prefixMatch = withoutPeriods.match(SCORE_PREFIX_RE);
    if (prefixMatch && (filled <= 1 && empty === 0)) {
        const val = Number(`${prefixMatch[1]}.${prefixMatch[2] || "0"}`);
        if (Number.isFinite(val) && val >= 1 && val <= 5) {
            return Math.min(5, Math.max(1, Math.round(val)));
        }
    }

    // 3. Simboli stella ripetuti (★ / ⭐ / ☆ / material icon)
    if (filled >= 1 && filled <= 5) {
        if (filled === 1 && empty === 0) {
            const bareAfterIcon = withoutPeriods.replace(/[★⭐🌟☆\ue838\ue839\s·•|/\\-]/g, "");
            if (/^[1-5](?:[.,][0-9])?$/.test(bareAfterIcon)) {
                return Math.min(5, Math.max(1, Math.round(Number(bareAfterIcon.replace(",", ".")))));
            }
        }
        const remainder = withoutPeriods.replace(/[★⭐🌟☆\ue838\ue839\s·•|/\\-]/g, "");
        if (filled >= 2 || empty >= 1 || remainder === "") {
            return filled;
        }
    }

    // 4. Numero isolato dopo la rimozione della data/periodo
    const bareMatch = withoutPeriods.match(/^\s*([1-5])(?:[.,]([0-9]))?\s*$/);
    if (bareMatch) {
        const val = Number(`${bareMatch[1]}.${bareMatch[2] || "0"}`);
        if (Number.isFinite(val) && val >= 1 && val <= 5) {
            return Math.min(5, Math.max(1, Math.round(val)));
        }
    }

    return null;
}

function stripRatingAndPeriodTokens(line) {
    let cleaned = String(line || "")
        .replace(/\uFE0F/g, "")
        .replace(STAR_GLYPH_RE, "")
        .replace(EMPTY_STAR_GLYPH_RE, "")
        .replace(NUMERIC_RATING_GLOBAL_RE, " ")
        .replace(LABELED_RATING_GLOBAL_RE, " ")
        .replace(new RegExp(PERIOD_RE.source, "gi"), " ")
        .replace(new RegExp(EXPLICIT_DATE_RE.source, "gi"), " ");
    cleaned = cleaned.replace(SCORE_PREFIX_RE, "");
    cleaned = cleaned.replace(/^\s*[1-5](?:[.,][0-9])?\s*$/, "");
    cleaned = cleaned.replace(/^[\s·•|,\-–/]+|[\s·•|,\-–/]+$/g, "").replace(/\s{2,}/g, " ").trim();
    return cleaned;
}

function looksLikeHeaderStart(lines, idx) {
    const line = lines[idx];
    if (!line || line.length > 64) return false;
    if (POSITIVA_LINE_RE.test(line) || SERVIZI_LINE_RE.test(line) || LOCATION_LINE_RE.test(line)) return false;
    if (PERIOD_RE.test(line) && stripRatingAndPeriodTokens(line) === "") return false;
    if (extractRatingFromLine(line) !== null && stripRatingAndPeriodTokens(line) === "") return false;
    if (AUTHOR_META_RE.test(line)) return false;

    const next1 = lines[idx + 1] || "";
    const next2 = lines[idx + 2] || "";
    if (AUTHOR_META_RE.test(next1)) return true;
    if (extractRatingFromLine(next1) !== null || PERIOD_RE.test(next1) || EXPLICIT_DATE_RE.test(next1)) return true;
    if (next1.length <= 3 && (AUTHOR_META_RE.test(next2) || PERIOD_RE.test(next2) || extractRatingFromLine(next2) !== null)) return true;
    return false;
}

function parseSingleReviewLines(rawLines, defaultAvatarUrl = null) {
    const lines = rawLines
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !NOISE_LINE_RE.test(l));

    if (lines.length === 0) return null;

    // Se la prima riga è solo l'iniziale dell'avatar copiata da Google Maps (es. "M") e la seconda è il nome autore
    if (lines.length >= 2 && lines[0].length <= 2 && /^[A-Za-zÀ-ÖØ-öø-ÿ]{1,2}$/.test(lines[0])) {
        lines.shift();
    }

    let authorName = "";
    let authorMeta = null;
    let avatarUrl = defaultAvatarUrl || null;
    let rating = null;
    let periodLabel = null;
    let positiva = null;
    let serviceCategory = null;
    let location = null;
    const commentLines = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const avatarMatch = line.match(AVATAR_LINE_RE);
        if (avatarMatch) {
            avatarUrl = avatarMatch[1].trim();
            continue;
        }
        if (/^(https?:\/\/\S+\.(?:png|jpe?g|webp|gif|avif)(?:\?\S*)?|data:image\/\S+)$/i.test(line)) {
            avatarUrl = line;
            continue;
        }

        const posMatch = line.match(POSITIVA_LINE_RE);
        if (posMatch) {
            const inlineVal = (posMatch[1] || "").trim();
            if (inlineVal) {
                positiva = inlineVal;
            } else if (i + 1 < lines.length && !SERVIZI_LINE_RE.test(lines[i + 1])) {
                positiva = lines[++i];
            }
            continue;
        }

        const servMatch = line.match(SERVIZI_LINE_RE);
        if (servMatch) {
            const inlineVal = (servMatch[1] || "").trim();
            if (inlineVal) {
                serviceCategory = inlineVal;
            } else if (i + 1 < lines.length && !POSITIVA_LINE_RE.test(lines[i + 1])) {
                serviceCategory = lines[++i];
            }
            continue;
        }

        const locMatch = line.match(LOCATION_LINE_RE);
        if (locMatch) {
            location = locMatch[1].trim();
            continue;
        }

        // Meta autore (es. "Local Guide · 40 recensioni · 17 foto")
        if (!authorMeta && AUTHOR_META_RE.test(line) && line.length <= 90) {
            const lgIdx = line.search(/\bLocal\s+Guide\b/i);
            if (!authorName && lgIdx > 2) {
                authorName = line.slice(0, lgIdx).replace(/[·•|\-–]+$/, "").trim();
                authorMeta = line.slice(lgIdx).trim();
            } else {
                authorMeta = line;
            }
            continue;
        }

        // Stelle / periodo (da soli o sulla stessa riga)
        const lineRating = extractRatingFromLine(line);
        const periodMatch = line.match(PERIOD_RE) || line.match(EXPLICIT_DATE_RE);
        if (lineRating !== null || periodMatch) {
            if (lineRating !== null && rating === null) rating = lineRating;
            if (periodMatch && !periodLabel) periodLabel = periodMatch[0].trim();

            const leftover = stripRatingAndPeriodTokens(line);
            if (!leftover) continue;
            if (!authorName && i <= 1 && leftover.length <= 60) {
                authorName = leftover;
                continue;
            }
            if (AUTHOR_META_RE.test(leftover) && !authorMeta) {
                authorMeta = leftover;
                continue;
            }
            commentLines.push(leftover);
            continue;
        }

        if (!authorName) {
            authorName = line.replace(/^[•·\-–\s]+/, "").trim();
            continue;
        }

        commentLines.push(line);
    }

    // Fallback se il testo è stato incollato senza separazione esplicita autore/testo
    if (commentLines.length === 0 && authorName.includes(" - ")) {
        const idx = authorName.indexOf(" - ");
        commentLines.push(authorName.slice(idx + 3).trim());
        authorName = authorName.slice(0, idx).trim();
    }

    const comment = commentLines.join("\n").trim();
    if (!authorName || authorName.length < 2 || comment.length < 3) {
        return null;
    }

    return {
        author_name: authorName,
        author_meta: authorMeta,
        avatar_url: null,
        rating,
        rating_detected: rating !== null,
        comment,
        positiva,
        location,
        service_category: serviceCategory,
        period_label: periodLabel,
        source: "google",
        is_active: true,
        created_at: computeApproxCreatedAtFromPeriod(periodLabel),
    };
}

export function parseBulkReviewsText(rawText, defaultAvatarUrl = null) {
    const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!normalized) return [];

    // 1. Se ci sono separatori espliciti --- o ===
    if (/^\s*(?:---+|===+)\s*$/m.test(normalized)) {
        const chunks = normalized.split(/^\s*(?:---+|===+)\s*$/m);
        return chunks
            .map((chunk, idx) =>
                parseSingleReviewLines(chunk.split("\n"), idx === 0 || chunks.length === 1 ? defaultAvatarUrl : null)
            )
            .filter(Boolean);
    }

    // 2. Raggruppa per righe vuote o nuove intestazioni Google Maps
    const rawLines = normalized.split("\n");
    const groups = [];
    let current = [];

    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i].trim();
        if (!line) {
            let nextIdx = i + 1;
            while (nextIdx < rawLines.length && !rawLines[nextIdx].trim()) nextIdx++;
            if (nextIdx >= rawLines.length) break;
            const nextNonEmpty = rawLines[nextIdx].trim();
            if (
                current.length > 0 &&
                !POSITIVA_LINE_RE.test(nextNonEmpty) &&
                !SERVIZI_LINE_RE.test(nextNonEmpty) &&
                !LOCATION_LINE_RE.test(nextNonEmpty) &&
                !NOISE_LINE_RE.test(nextNonEmpty) &&
                (looksLikeHeaderStart(
                    rawLines.slice(nextIdx).map((x) => x.trim()).filter((x) => x.length > 0 && !NOISE_LINE_RE.test(x)),
                    0
                ) ||
                    (current.filter((x) => !NOISE_LINE_RE.test(x)).length >= 2 &&
                        nextNonEmpty.length <= 60 &&
                        rawLines.slice(nextIdx + 1).some((x) => x.trim().length > 0)))
            ) {
                groups.push(current);
                current = [];
            }
            continue;
        }

        if (current.filter((x) => !NOISE_LINE_RE.test(x)).length >= 3) {
            const remainingClean = rawLines
                .slice(i)
                .map((x) => x.trim())
                .filter((x) => x.length > 0 && !NOISE_LINE_RE.test(x));
            if (remainingClean.length >= 2 && looksLikeHeaderStart(remainingClean, 0)) {
                const parsedSoFar = parseSingleReviewLines(current);
                if (parsedSoFar) {
                    groups.push(current);
                    current = [];
                }
            }
        }

        current.push(line);
    }
    if (current.length > 0) groups.push(current);

    const results = [];
    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const parsed = parseSingleReviewLines(
            groups[gIdx],
            groups.length === 1 || gIdx === 0 ? defaultAvatarUrl : null
        );
        if (parsed) results.push(parsed);
    }
    return results;
}
