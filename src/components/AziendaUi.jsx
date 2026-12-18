import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export function parseAziendaDescrizione(raw) {
    const text = String(raw || "").replace(/\s+(?=(?:Tipo contatto|Sito web|WhatsApp):\s*)/gi, "\n");
    const lines = text.split(/\r?\n/);
    const cleanLines = [];
    let tipo_telefono = "";
    let sito = "";
    let whatsapp = "";

    for (const line of lines) {
        const trimmed = line.trim();
        if (/^Tipo contatto:\s*/i.test(trimmed)) {
            tipo_telefono = trimmed.replace(/^Tipo contatto:\s*/i, "").trim();
        } else if (/^Sito web:\s*/i.test(trimmed)) {
            sito = trimmed.replace(/^Sito web:\s*/i, "").trim();
        } else if (/^WhatsApp:\s*/i.test(trimmed)) {
            whatsapp = trimmed.replace(/^WhatsApp:\s*/i, "").trim();
        } else {
            cleanLines.push(line);
        }
    }

    return {
        descrizione: cleanLines.join("\n").trim(),
        tipo_telefono,
        sito,
        whatsapp,
    };
}

const AVATAR_GRADIENTS = [
    "from-orange-500 to-amber-400",
    "from-blue-500 to-cyan-400",
    "from-violet-500 to-fuchsia-400",
    "from-emerald-500 to-teal-400",
    "from-rose-500 to-orange-400",
];

const FILES_BASE = "/api/files/";

function aziendaLogoUrl(logo, foto) {
    if (logo) {
        if (logo.startsWith("http") || logo.startsWith("/") || logo.startsWith("data:")) return logo;
        return `${FILES_BASE}${logo}`;
    }
    const f = foto?.[0];
    if (f?.path) {
        if (f.path.startsWith("http") || f.path.startsWith("/") || f.path.startsWith("data:")) return f.path;
        return `${FILES_BASE}${f.path}`;
    }
    return null;
}

export function AziendaAvatar({ nome, logo, foto, verified = false, size = "h-14 w-14 text-lg" }) {
    const [err, setErr] = useState(false);
    const { t } = useLanguage();
    const url = aziendaLogoUrl(logo, foto);
    const inner = url && !err ? (
        <img
            src={url}
            alt={nome}
            title={nome}
            onError={() => setErr(true)}
            loading="lazy"
            className={`inline-flex ${size} shrink-0 rounded-2xl object-cover bg-navy border border-white/10`}
        />
    ) : (() => {
        const initials = (nome || "?").split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        const idx = (nome || "").length % AVATAR_GRADIENTS.length;
        return (
            <span className={`inline-flex ${size} shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${AVATAR_GRADIENTS[idx]} font-display font-black text-navy`}>
                {initials}
            </span>
        );
    })();

    if (!verified) return inner;
    return (
        <span className="relative inline-flex shrink-0" data-testid="avatar-verified">
            {inner}
            <span
                title={t.common.verifiedCompanyTitle}
                className="absolute -bottom-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 border-2 border-navy-700 shadow-md"
            >
                <ShieldCheck className="h-3 w-3 text-white" />
            </span>
        </span>
    );
}

export function VerifiedBadge({ verified }) {
    const { t } = useLanguage();
    if (!verified) return null;
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" /> {t.common.verifiedBadge}
        </span>
    );
}
