export const ALIQUOTA_IVA_DEFAULT = 22;

export interface IvaCalcolo {
    imponibile: number;
    iva: number;
    totale: number;
    aliquota: number;
    ivaInclusa: boolean;
}

export interface PrezzoIvaBreakdown extends IvaCalcolo {
    imponibileLabel: string;
    ivaLabel: string;
    totaleLabel: string;
    shortLabel: string;
    summaryText: string;
    unitSuffix: string;
}

function round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function parsePrezzoNumero(raw: unknown): number | null {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "number") {
        return Number.isFinite(raw) && raw > 0 ? round2(raw) : null;
    }
    let cleaned = String(raw).replace(/[€$\s]/g, "").trim();
    if (!cleaned) return null;
    if (cleaned.includes(",") && cleaned.includes(".")) {
        if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
            cleaned = cleaned.replace(/\./g, "").replace(",", ".");
        } else {
            cleaned = cleaned.replace(/,/g, "");
        }
    } else if (cleaned.includes(",")) {
        const afterComma = cleaned.split(",")[1] || "";
        cleaned = afterComma.length <= 2 ? cleaned.replace(",", ".") : cleaned.replace(/,/g, "");
    } else if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
        cleaned = cleaned.replace(/\./g, "");
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return round2(parsed);
}

export function normalizeIvaInclusaFlag(value: unknown, fallback = false): boolean {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value === "string") {
        const s = value.trim().toLowerCase();
        if (["true", "1", "si", "sì", "inclusa", "iva_inclusa", "incl"].includes(s)) return true;
        if (["false", "0", "no", "esclusa", "iva_esclusa", "+iva", "escl"].includes(s)) return false;
    }
    return fallback;
}

export function formatEuroValue(value: number): string {
    const rounded = round2(value);
    const hasDecimals = Math.abs(rounded % 1) > 0.001;
    return `${rounded.toLocaleString("it-IT", {
        minimumFractionDigits: hasDecimals ? 2 : 0,
        maximumFractionDigits: 2,
    })} €`;
}

export function calcolaPrezzoConIva(
    prezzoInput: unknown,
    ivaInclusa = false,
    aliquota = ALIQUOTA_IVA_DEFAULT
): IvaCalcolo | null {
    const val = parsePrezzoNumero(prezzoInput);
    if (val === null) return null;
    const rate = Number.isFinite(Number(aliquota)) && Number(aliquota) >= 0 ? Number(aliquota) : ALIQUOTA_IVA_DEFAULT;

    if (ivaInclusa) {
        const totale = round2(val);
        const imponibile = round2(totale / (1 + rate / 100));
        const iva = round2(totale - imponibile);
        return { imponibile, iva, totale, aliquota: rate, ivaInclusa: true };
    }

    const imponibile = round2(val);
    const iva = round2(imponibile * (rate / 100));
    const totale = round2(imponibile + iva);
    return { imponibile, iva, totale, aliquota: rate, ivaInclusa: false };
}

export function calcolaPrezzoOpzioneIva(
    prezzoInput: unknown,
    applicaIva = true,
    aliquota = ALIQUOTA_IVA_DEFAULT
): IvaCalcolo | null {
    const val = parsePrezzoNumero(prezzoInput);
    if (val === null) return null;
    const rate = Number.isFinite(Number(aliquota)) && Number(aliquota) >= 0 ? Number(aliquota) : ALIQUOTA_IVA_DEFAULT;
    if (!applicaIva) {
        const base = round2(val);
        return { imponibile: base, iva: 0, totale: base, aliquota: rate, ivaInclusa: true };
    }
    const imponibile = round2(val);
    const iva = round2(imponibile * (rate / 100));
    const totale = round2(imponibile + iva);
    return { imponibile, iva, totale, aliquota: rate, ivaInclusa: false };
}

export function formatPrezzoIvaBreakdown(
    prezzoInput: unknown,
    ivaInclusa = false,
    unitSuffix = "",
    aliquota = ALIQUOTA_IVA_DEFAULT
): PrezzoIvaBreakdown | null {
    const calc = calcolaPrezzoOpzioneIva(prezzoInput, !ivaInclusa, aliquota);
    if (!calc) return null;

    const unit = unitSuffix ? ` ${unitSuffix.trim()}` : "";
    const imponibileLabel = formatEuroValue(calc.imponibile);
    const ivaLabel = formatEuroValue(calc.iva);
    const totaleLabel = formatEuroValue(calc.totale);

    if (calc.ivaInclusa) {
        return {
            ...calc,
            imponibileLabel,
            ivaLabel,
            totaleLabel,
            unitSuffix: unit,
            shortLabel: `${totaleLabel}${unit}`,
            summaryText: `${totaleLabel}${unit} (prezzo invariato, senza aggiunta + IVA)`,
        };
    }

    return {
        ...calc,
        imponibileLabel,
        ivaLabel,
        totaleLabel,
        unitSuffix: unit,
        shortLabel: `${imponibileLabel}${unit} + IVA`,
        summaryText: `${imponibileLabel} + IVA ${calc.aliquota}% (${ivaLabel}) = ${totaleLabel}${unit}`,
    };
}

