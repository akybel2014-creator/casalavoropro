import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
    Database,
    Lock,
    LogOut,
    RefreshCw,
    Upload,
    Eye,
    CheckCircle2,
    AlertTriangle,
    FileJson,
    FileSpreadsheet,
    ArrowLeft,
    Wrench,
    FileUp,
    Building2,
    ShoppingBag,
    Mail,
    Send,
    Copy,
    UserPlus,
    Users,
    Package,
    Plus,
    Star,
    Trash2,
    FolderTree,
    MessageCircle,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { extractRatingFromLine, parseBulkReviewsText } from "@/lib/reviewParser";
import { resolveProductCategoryNode } from "@/lib/serviceCategories";
import {
    createServiceCategory,
    notifyCategoriesUpdated,
    useServiceCategories,
} from "@/lib/useCategories";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AdminAziendePanel from "@/components/admin/AdminAziendePanel";
import AdminPrivatiPanel from "@/components/admin/AdminPrivatiPanel";
import AdminMercatinoPanel from "@/components/admin/AdminMercatinoPanel";
import AdminNuovoProdottoPanel from "@/components/admin/AdminNuovoProdottoPanel";
import AdminCategoriePanel from "@/components/admin/AdminCategoriePanel";
import AdminInvitaRecensisciPanel from "@/components/admin/AdminInvitaRecensisciPanel";
import AdminRecensioniPanel from "@/components/admin/AdminRecensioniPanel";

const ADMIN_SESSION_STORAGE_KEY = "clpro_admin_session_token";

function getStoredAdminToken() {
    try {
        return sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY) || "";
    } catch {
        return "";
    }
}

function setStoredAdminToken(token) {
    try {
        if (token) sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, token);
        else sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
        // Ignora errori sessionStorage in ambienti restrittivi
    }
}

function adminHeaders() {
    const tok = getStoredAdminToken();
    return tok ? { "X-Admin-Session": tok } : {};
}

const TABLE_LABELS = {
    aziende: "Aziende (directory)",
    mercatino: "Marketplace (nuovo, usato & noleggio)",
    profili: "Profili utenti",
    statistiche_sito: "Statistiche sito",
    recensioni: "Recensioni aziende",
    offerte_lavoro: "Offerte di lavoro",
};

const TABLE_HINTS = {
    aziende: "Converte categorie e zone in text[] (da JSON array, {a,b} o valori separati da virgola/pipe), foto/docs/location in jsonb e separa email ordinaria ed email PEC con auto-rilevamento modificabile in anteprima.",
    mercatino: "Supporta nuovo, usato e noleggio con le 8 macro-categorie ufficiali (Edilizia, Movimentazione, Giardinaggio, Climatizzazione ed eventi, Illuminazione e generatori, Pulizia, Autonoleggio, Vendita & Usato), modalità prezzo noleggio (giorno, ora, chiedi_info) e contatti WhatsApp/Email.",
    profili: "Importa utenti nella tabella profili. Se manca password_hash viene generato un hash sicuro casuale.",
    statistiche_sito: "Aggiorna contatori come homepage_visits convertendo count in bigint e metadata in jsonb.",
    recensioni: "Importa recensioni collegate ad azienda_id con voto numerico (1–5).",
    offerte_lavoro: "Importa annunci di lavoro aziendali con stato attivo e flag in_evidenza.",
};

const JSON_SAMPLES = {
    aziende: JSON.stringify(
        [
            {
                id: "az-demo-milano-1",
                nome: "Idraulica Milano Express Srl",
                categorie: ["Idraulica", "Termoidraulica"],
                zone: ["Milano", "Monza"],
                descrizione: "Interventi rapidi su caldaie, perdite e impianti termosanitari.",
                telefono: "+39 02 5550192",
                email: "info@idraulicamilano.example",
                pec: "idraulicamilano@pec.it",
                indirizzo: "Via Torino 45, Milano",
                emergenze: true,
                verificata: false,
                foto: [
                    { id: "f1", path: "https://images.unsplash.com/photo-1581578731548-c64645cc6952?w=800", filename: "cantiere.jpg" },
                ],
                location: { type: "Point", coordinates: [9.19, 45.4642] },
            },
        ],
        null,
        2
    ),
    mercatino: JSON.stringify(
        [
            {
                id: "merc-demo-1",
                tipo: "nuovo",
                condizione: "nuovo",
                titolo: "Betoniera silenziata 140L monofase",
                descrizione: "Betoniera professionale da cantiere nuova con motore protetto.",
                categoria: "Edilizia",
                sottocategoria: "Betoniere e impastatrici",
                categoria_slug: "edilizia/betoniere-e-impastatrici",
                comune: "Rossano Veneto",
                prezzo: 389,
                unita_misura: "fisso",
                modalita_prezzo: "fisso",
                chiedi_info: false,
                disponibile: true,
                azienda_nome: "Edilizia Nord S.r.l.",
                telefono_whatsapp: "+39 333 1234567",
                email_contatto: "info@edilizianord.example",
                foto: [{ id: "m1", path: "https://images.unsplash.com/photo-1581578731548-c64645cc6952?w=800", filename: "betoniera.jpg" }],
            },
            {
                id: "merc-demo-2",
                tipo: "noleggio",
                titolo: "Piattaforma aerea articolata 14m",
                descrizione: "Noleggio piattaforma con operatore su richiesta, pronta in cantiere.",
                categoria: "Movimentazione",
                sottocategoria: "Piattaforme aeree",
                categoria_slug: "movimentazione/piattaforme-aeree",
                comune: "Vicenza",
                prezzo: null,
                unita_misura: "giorno",
                modalita_prezzo: "chiedi_info",
                chiedi_info: true,
                disponibile: true,
                azienda_nome: "Noleggi Veneto S.r.l.",
                telefono_whatsapp: "+39 333 7654321",
                email_contatto: "noleggio@veneto.example",
                foto: [],
            },
        ],
        null,
        2
    ),
    profili: JSON.stringify(
        [
            {
                id: "prof-demo-1",
                email: "cliente.demo@example.it",
                nome: "Marco",
                cognome: "Rossi",
                role: "privato",
                telefono: "+39 333 1234567",
                citta: "Milano",
                provincia: "MI",
                cap: "20121",
                indirizzo: "Via Dante 14",
                verificato: false,
                attivo: true,
            },
        ],
        null,
        2
    ),
    statistiche_sito: JSON.stringify(
        [
            {
                id: "homepage_visits",
                count: 1420,
                metadata: { fonte: "importazione_neon", aggiornato: "2026-11-28" },
            },
        ],
        null,
        2
    ),
    recensioni: JSON.stringify(
        [
            {
                id: "rec-demo-1",
                azienda_id: "az-demo-milano-1",
                client_name: "Luca Bianchi",
                voto: 4,
                commento: "Intervento puntuale e preventivo rispettato.",
            },
            {
                id: "rec-demo-2",
                azienda_id: "az-demo-milano-1",
                client_name: "Sara Conti",
                voto: 3,
                commento: "Buon lavoro tecnico, tempi di consegna leggermente lunghi.",
            },
        ],
        null,
        2
    ),
    offerte_lavoro: JSON.stringify(
        [
            {
                id: "job-demo-1",
                azienda_id: "az-demo-milano-1",
                azienda_nome: "Idraulica Milano Express Srl",
                titolo: "Idraulico Esperto Impianti Civili",
                descrizione: "Cerchiamo tecnico qualificato per manutenzione caldaie e bagni.",
                zona: "Milano e provincia",
                tipo_contratto: "Tempo indeterminato",
                retribuzione: "1.900 - 2.300 EUR/mese",
                attivo: true,
            },
        ],
        null,
        2
    ),
};

const CSV_SAMPLES = {
    aziende: `id,nome,categorie,zone,telefono,email,pec,indirizzo,emergenze,verificata,foto
az-csv-1,"Termoidraulica Rossi Srl","Idraulica|Termoidraulica","Torino, Collegno","+39 011 987654","info@termorossi.it","termorossi@pec.it","Corso Francia 120, Torino",true,false,"[]"`,
    mercatino: `id,tipo,condizione,titolo,categoria,sottocategoria,categoria_slug,comune,prezzo,unita_misura,modalita_prezzo,chiedi_info,telefono_whatsapp,email_contatto,disponibile,foto
merc-csv-1,noleggio,,"Piattaforma aerea pantografo 10m",Movimentazione,"Piattaforme aeree",movimentazione/piattaforme-aeree,Vicenza,35,ora,ora,false,+39 333 1234567,noleggi@example.it,true,"[]"`,
    profili: `id,email,nome,cognome,role,telefono,citta,provincia,cap,indirizzo,verificato,attivo
prof-csv-1,mario.verdi@example.it,Mario,Verdi,privato,+39 340 0001112,Torino,TO,10121,"Via Roma 22",false,true`,
    statistiche_sito: `id,count,metadata
homepage_visits,1500,"{""source"":""csv""}"`,
    recensioni: `id,azienda_id,client_name,voto,commento
rec-csv-1,az-csv-1,Giulia Neri,4,"Lavoro pulito e rapido"
rec-csv-2,az-csv-1,Paolo Verdi,2,"Ritardo nell'appuntamento iniziale"`,
    offerte_lavoro: `id,azienda_id,azienda_nome,titolo,zona,tipo_contratto,attivo
job-csv-1,az-csv-1,"Termoidraulica Rossi Srl","Apprendista Elettricista",Torino,Apprendistato,true`,
};

function renderPreviewValue(val) {
    if (val === null || val === undefined) {
        return <span className="text-slate-500 italic">null</span>;
    }
    if (Array.isArray(val)) {
        if (val.length === 0) return <span className="text-slate-500">[]</span>;
        const isPrimitiveList = val.every((x) => typeof x === "string" || typeof x === "number");
        if (isPrimitiveList) {
            return (
                <div className="flex flex-wrap gap-1">
                    {val.map((item, idx) => (
                        <span
                            key={idx}
                            className="inline-block rounded-full bg-brand/15 border border-brand/30 px-2 py-0.5 text-[11px] text-brand font-medium"
                        >
                            {String(item)}
                        </span>
                    ))}
                </div>
            );
        }
        return (
            <code className="block max-w-xs truncate text-[11px] text-slate-300 font-mono">
                {JSON.stringify(val)}
            </code>
        );
    }
    if (typeof val === "object") {
        return (
            <code className="block max-w-xs truncate text-[11px] text-slate-300 font-mono">
                {JSON.stringify(val)}
            </code>
        );
    }
    if (typeof val === "boolean") {
        return (
            <span
                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    val ? "bg-brand/15 text-brand" : "bg-white/5 text-slate-400"
                }`}
            >
                {val ? "true" : "false"}
            </span>
        );
    }
    return <span className="text-slate-200 break-words max-w-xs block truncate">{String(val)}</span>;
}

function parseCatalogCsvRows(text) {
    const cleaned = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!cleaned) return [];

    const firstNewline = cleaned.search(/\r?\n/);
    const headerLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semiCount = (headerLine.match(/;/g) || []).length;
    const tabCount = (headerLine.match(/\t/g) || []).length;
    const delimiter = tabCount > semiCount && tabCount > commaCount ? "\t" : semiCount > commaCount ? ";" : ",";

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
    return rows.slice(1).map((cells) => {
        const obj = {};
        headers.forEach((key, idx) => {
            if (key) obj[key] = cells[idx] ?? "";
        });
        return obj;
    });
}

function normalizeCatalogPrice(raw) {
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

function normalizeCatalogBool(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return true;
    if (typeof raw === "boolean") return raw;
    const s = String(raw).trim().toLowerCase();
    if (["false", "0", "no", "non disponibile", "esaurito"].includes(s)) return false;
    return true;
}

function parseProductsCatalogFile(text, fileName = "", remoteProductMeta = null) {
    const cleaned = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!cleaned) {
        throw new Error("Il file selezionato è vuoto.");
    }

    const lower = fileName.toLowerCase();
    let rawRows = [];

    if (lower.endsWith(".json") || lower.endsWith(".ndjson") || cleaned.startsWith("[") || cleaned.startsWith("{")) {
        try {
            const parsed = JSON.parse(cleaned);
            if (Array.isArray(parsed)) {
                rawRows = parsed;
            } else if (parsed && typeof parsed === "object") {
                const candidate = parsed.prodotti || parsed.products || parsed.catalogo || parsed.items || parsed.data;
                rawRows = Array.isArray(candidate) ? candidate : [parsed];
            }
        } catch {
            const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            if (lines.length > 0 && lines.every((l) => l.startsWith("{") && l.endsWith("}"))) {
                rawRows = lines.map((l) => JSON.parse(l));
            } else {
                throw new Error("File JSON non valido: controlla la sintassi.");
            }
        }
    } else {
        rawRows = parseCatalogCsvRows(cleaned);
    }

    let skipped = 0;
    const normalized = [];
    for (const row of rawRows) {
        if (!row || typeof row !== "object") {
            skipped++;
            continue;
        }
        const entries = {};
        for (const [k, v] of Object.entries(row)) {
            entries[String(k).trim().toLowerCase()] = v;
        }
        const titolo = String(
            entries.titolo ?? entries.nome ?? entries.name ?? entries.title ?? entries.prodotto ?? entries.articolo ?? ""
        ).trim();
        if (!titolo) {
            skipped++;
            continue;
        }
        const sku = String(entries.sku ?? entries.codice ?? entries.code ?? entries.id ?? "").trim();
        const rawCategoria = String(entries.categoria ?? entries.category ?? entries.reparto ?? "").trim() || "Vendita & Usato";
        const rawSottocategoria = String(
            entries.sottocategoria ?? entries.subcategory ?? entries.sottocategoria_prodotto ?? ""
        ).trim() || null;
        const rawSlug = String(entries.categoria_slug ?? entries.slug_categoria ?? "").trim() || null;
        const resolvedNode = resolveProductCategoryNode(remoteProductMeta, rawCategoria, rawSottocategoria || "", rawSlug || "");
        const categoria = resolvedNode?.root_nome || rawCategoria;
        const sottocategoria = resolvedNode?.sub_path || rawSottocategoria;
        const categoria_slug = resolvedNode?.slug || rawSlug;
        const categoria_path = resolvedNode?.path || (sottocategoria ? `${categoria} > ${sottocategoria}` : categoria);
        const rawCond = String(entries.condizione ?? entries.stato_prodotto ?? entries.stato ?? entries.modalita ?? "").trim().toLowerCase();
        const condizione = rawCond && (rawCond === "usato" || rawCond === "used" || rawCond.includes("usat")) ? "usato" : "nuovo";
        const descrizione = String(entries.descrizione ?? entries.description ?? entries.note ?? entries.dettagli ?? "").trim();
        const prezzo = normalizeCatalogPrice(entries.prezzo ?? entries.price ?? entries.costo);
        const disponibilita = normalizeCatalogBool(entries.disponibilita ?? entries.disponibile ?? entries.in_stock ?? entries.attivo);
        const immagine_url = String(
            entries.immagine_url ?? entries.immagine ?? entries.image_url ?? entries.image ?? entries.foto ?? ""
        ).trim();

        normalized.push({
            sku,
            titolo,
            categoria,
            sottocategoria,
            categoria_slug,
            categoria_path,
            condizione,
            descrizione,
            prezzo,
            disponibilita,
            immagine_url,
        });
    }

    if (normalized.length === 0) {
        throw new Error("Nessun prodotto valido trovato nel file (verifica la colonna titolo/nome).");
    }
    return { products: normalized, skipped };
}

export default function AdminImport() {
    const { user } = useAuth();
    const [status, setStatus] = useState(null);
    const [loadingStatus, setLoadingStatus] = useState(true);
    const [adminKey, setAdminKey] = useState("");
    const [authBusy, setAuthBusy] = useState(false);
    const [activeTab, setActiveTab] = useState(() => {
        try {
            const tab = new URLSearchParams(window.location.search).get("tab");
            if (["aziende", "privati", "mercatino", "nuovo", "categorie", "recensioni", "import", "artigiano-link", "invita-recensisci"].includes(tab || "")) {
                return tab;
            }
        } catch {
            // ignore
        }
        return "aziende";
    });
    const [categoriesVersion, setCategoriesVersion] = useState(0);
    const [liveServiceMeta, setLiveServiceMeta] = useState(null);
    const [liveProductMeta, setLiveProductMeta] = useState(null);
    const {
        categories: apiCategories,
        source: apiCategoriesSource,
        refreshCategories: refreshApiCategories,
    } = useServiceCategories({ version: categoriesVersion, enabled: Boolean(status?.authorized) });
    const [artisanNewCatOpen, setArtisanNewCatOpen] = useState(false);
    const [artisanNewCatName, setArtisanNewCatName] = useState("");
    const [artisanNewCatBusy, setArtisanNewCatBusy] = useState(false);

    const [table, setTable] = useState("aziende");
    const [format, setFormat] = useState("auto");
    const [mode, setMode] = useState("upsert");
    const [rawData, setRawData] = useState("");

    const [preview, setPreview] = useState(null);
    const [bulkRowOverrides, setBulkRowOverrides] = useState({});
    const [previewBusy, setPreviewBusy] = useState(false);
    const [importBusy, setImportBusy] = useState(false);
    const [initBusy, setInitBusy] = useState(false);
    const [lastResult, setLastResult] = useState(null);
    const [uploadedFileName, setUploadedFileName] = useState("");
    const fileInputRef = useRef(null);

    // Stato tab "Importa Artigiano (Link Attivazione)"
    const [artisanForm, setArtisanForm] = useState({
        nome_ditta: "",
        email: "",
        pec: "",
        categoria: "",
        citta: "",
        recensioniText: "",
    });
    const [artisanTestEmail, setArtisanTestEmail] = useState("");
    const [artisanTestBusy, setArtisanTestBusy] = useState(false);
    const [artisanTestResult, setArtisanTestResult] = useState(null);
    const [artisanImportBusy, setArtisanImportBusy] = useState(false);
    const [artisanImportResult, setArtisanImportResult] = useState(null);
    const [artisanProducts, setArtisanProducts] = useState([]);
    const [artisanProductsFileName, setArtisanProductsFileName] = useState("");
    const [artisanProductsSkipped, setArtisanProductsSkipped] = useState(0);
    const artisanProductsInputRef = useRef(null);
    const [artisanParsedReviews, setArtisanParsedReviews] = useState([]);
    const [artisanReviewsError, setArtisanReviewsError] = useState("");

    useEffect(() => {
        const rawRec = String(artisanForm.recensioniText || "").trim();
        if (!rawRec) {
            setArtisanParsedReviews([]);
            setArtisanReviewsError("");
            return;
        }

        let items = [];
        if (rawRec.startsWith("[") || rawRec.startsWith("{")) {
            try {
                const parsed = JSON.parse(rawRec);
                const list = Array.isArray(parsed) ? parsed : [parsed];
                items = list.map((item) => {
                    if (typeof item === "string") {
                        const detected = extractRatingFromLine(item);
                        return {
                            author_name: "Cliente",
                            author_meta: null,
                            avatar_url: null,
                            rating: detected,
                            rating_detected: detected !== null,
                            comment: item.trim(),
                            positiva: null,
                            location: null,
                            service_category: null,
                            period_label: null,
                            is_active: true,
                            created_at: new Date().toISOString(),
                        };
                    }
                    const obj = item && typeof item === "object" ? item : {};
                    const rawRating = obj.rating ?? obj.voto ?? obj.stelle ?? obj.punteggio ?? obj.stars;
                    let rating = null;
                    if (typeof rawRating === "number" && Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5) {
                        rating = Math.min(5, Math.max(1, Math.round(rawRating)));
                    } else if (typeof rawRating === "string" && rawRating.trim()) {
                        const n = Number(rawRating.trim().replace(",", "."));
                        if (Number.isFinite(n) && n >= 1 && n <= 5) {
                            rating = Math.min(5, Math.max(1, Math.round(n)));
                        } else {
                            rating = extractRatingFromLine(rawRating);
                        }
                    }
                    const comment = String(obj.comment ?? obj.commento ?? obj.testo ?? obj.text ?? "").trim();
                    if (rating === null && comment) {
                        rating = extractRatingFromLine(comment);
                    }
                    return {
                        author_name: String(obj.author_name ?? obj.client_name ?? obj.autore ?? obj.author ?? "Cliente").trim() || "Cliente",
                        author_meta: obj.author_meta ?? null,
                        avatar_url: obj.avatar_url ?? null,
                        rating,
                        rating_detected: rating !== null,
                        comment,
                        positiva: obj.positiva ?? null,
                        location: obj.location ?? obj.citta ?? null,
                        service_category: obj.service_category ?? obj.categoria ?? null,
                        period_label: obj.period_label ?? null,
                        is_active: obj.is_active !== false,
                        created_at: obj.created_at || new Date().toISOString(),
                    };
                });
                setArtisanReviewsError("");
            } catch {
                setArtisanParsedReviews([]);
                setArtisanReviewsError("JSON recensioni non valido: controlla la sintassi o incolla il testo semplice.");
                return;
            }
        } else {
            items = parseBulkReviewsText(rawRec);
            setArtisanReviewsError("");
        }

        setArtisanParsedReviews((prev) =>
            items.map((item, idx) => {
                const prevItem = prev[idx];
                const sameItem =
                    prevItem &&
                    prevItem.author_name === item.author_name &&
                    prevItem.comment === item.comment;
                if (sameItem && prevItem.rating_manual) {
                    return {
                        ...item,
                        rating: prevItem.rating,
                        rating_manual: true,
                    };
                }
                return {
                    ...item,
                    rating_manual: false,
                };
            })
        );
    }, [artisanForm.recensioniText]);

    const loadStatus = useCallback(async () => {
        setLoadingStatus(true);
        try {
            const { data } = await api.get("/admin/status", { headers: adminHeaders() });
            if (!data?.authorized) {
                setStoredAdminToken("");
            }
            setStatus(data);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setLoadingStatus(false);
        }
    }, []);

    useEffect(() => {
        loadStatus();
    }, [loadStatus]);

    const loadLiveCategoriesMeta = useCallback(async () => {
        try {
            const [serviceRes, productRes] = await Promise.all([
                api.get("/categorie/meta").catch(() => null),
                api.get("/annunci/meta").catch(() => null),
            ]);
            if (serviceRes?.data && typeof serviceRes.data === "object") {
                setLiveServiceMeta(serviceRes.data);
            }
            if (productRes?.data && typeof productRes.data === "object") {
                setLiveProductMeta(productRes.data);
            }
        } catch {
            // fallback silenzioso
        }
    }, []);

    useEffect(() => {
        if (status?.authorized) {
            loadLiveCategoriesMeta();
        }
    }, [status?.authorized, categoriesVersion, loadLiveCategoriesMeta]);

    const handleAuth = async (e) => {
        e.preventDefault();
        if (!adminKey.trim()) return;
        setAuthBusy(true);
        try {
            const { data } = await api.post("/admin/auth", { key: adminKey.trim() });
            if (data?.admin_token) {
                setStoredAdminToken(data.admin_token);
            }
            setAdminKey("");
            toast.success("Accesso amministratore attivato.");
            await loadStatus();
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setAuthBusy(false);
        }
    };

    const handleLogout = async () => {
        try {
            await api.post("/admin/logout", {}, { headers: adminHeaders() });
            setStoredAdminToken("");
            setPreview(null);
            setBulkRowOverrides({});
            setLastResult(null);
            setUploadedFileName("");
            await loadStatus();
            toast.success("Sessione amministratore chiusa.");
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const handleUnauthorizedIfNeeded = useCallback(
        async (err) => {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                setStoredAdminToken("");
                await loadStatus();
            }
        },
        [loadStatus]
    );

    const handleInitSchema = async () => {
        setInitBusy(true);
        try {
            const { data } = await api.post("/admin/init-schema", {}, { headers: adminHeaders() });
            toast.success(data?.message || "Schema Neon inizializzato.");
            setCategoriesVersion((v) => v + 1);
            await loadStatus();
        } catch (err) {
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setInitBusy(false);
        }
    };

    const handleBulkPreviewContactChange = (rowIdx, field, nextVal) => {
        setPreview((prev) => {
            if (!prev || !Array.isArray(prev.preview)) return prev;
            return {
                ...prev,
                preview: prev.preview.map((row, idx) => (idx === rowIdx ? { ...row, [field]: nextVal } : row)),
            };
        });
        setBulkRowOverrides((prev) => {
            const currentRow = preview?.preview?.[rowIdx] || {};
            const existingOverride = prev[rowIdx] || {};
            return {
                ...prev,
                [rowIdx]: {
                    email: field === "email" ? nextVal : (existingOverride.email ?? currentRow.email ?? ""),
                    pec: field === "pec" ? nextVal : (existingOverride.pec ?? currentRow.pec ?? ""),
                },
            };
        });
    };

    const handlePreview = async () => {
        if (!rawData.trim()) {
            toast.error("Incolla prima i dati JSON o CSV nell'area di testo.");
            return;
        }
        setPreviewBusy(true);
        setLastResult(null);
        setBulkRowOverrides({});
        try {
            const { data } = await api.post(
                "/admin/preview",
                {
                    table,
                    format,
                    data: rawData,
                },
                { headers: adminHeaders() }
            );
            setPreview(data);
            if (data.total_detected > 500) {
                toast.warning(
                    `Rilevate ${data.total_detected} righe: ogni invio accetta fino a 500 righe per volta.`
                );
            } else {
                toast.success(`Analizzate ${data.total_detected} righe pronte per l'importazione.`);
            }
        } catch (err) {
            setPreview(null);
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setPreviewBusy(false);
        }
    };

    const handleImport = async (e) => {
        e.preventDefault();
        if (!rawData.trim()) {
            toast.error("Incolla i dati JSON o CSV da importare.");
            return;
        }
        setImportBusy(true);
        setLastResult(null);
        try {
            const importPayload = {
                table,
                format,
                mode,
                data: rawData,
            };
            if (table === "aziende" && Object.keys(bulkRowOverrides).length > 0) {
                importPayload.row_overrides = bulkRowOverrides;
            }
            const { data } = await api.post(
                "/admin/import",
                importPayload,
                { headers: adminHeaders() }
            );
            setLastResult(data);
            toast.success(
                `Importazione completata in "${data.table}": ${data.imported} record salvati (${data.skipped} saltati).`
            );
            await loadStatus();
        } catch (err) {
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setImportBusy(false);
        }
    };

    const handleFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const lowerName = file.name.toLowerCase();
            if (lowerName.endsWith(".json") || lowerName.endsWith(".ndjson")) {
                setFormat("json");
            } else if (lowerName.endsWith(".csv")) {
                setFormat("csv");
            } else {
                setFormat("auto");
            }
            setRawData(text);
            setUploadedFileName(file.name);
            setPreview(null);
            setBulkRowOverrides({});
            setLastResult(null);
            toast.success(`File "${file.name}" caricato. Esegui l'anteprima prima di importare (max 500 righe per invio).`);
        } catch {
            toast.error("Impossibile leggere il file selezionato.");
        } finally {
            e.target.value = "";
        }
    };

    const loadSample = (kind) => {
        setPreview(null);
        setBulkRowOverrides({});
        setLastResult(null);
        setUploadedFileName("");
        if (kind === "json") {
            setFormat("json");
            setRawData(JSON_SAMPLES[table] || "[]");
        } else {
            setFormat("csv");
            setRawData(CSV_SAMPLES[table] || "");
        }
    };

    const handleArtisanTestEmail = async () => {
        const target = (artisanTestEmail || artisanForm.email || artisanForm.pec || "").trim().toLowerCase();
        if (!target || !target.includes("@")) {
            const msg = "Inserisci un indirizzo email valido per l'email di prova.";
            setArtisanTestResult({ ok: false, message: msg });
            toast.error(msg);
            return;
        }
        setArtisanTestBusy(true);
        setArtisanTestResult(null);
        try {
            const { data } = await api.post(
                "/admin/test-email",
                { to: target, company_name: artisanForm.nome_ditta.trim() },
                { headers: adminHeaders() }
            );
            const msg = data?.message || `Email di prova inviata da info@mail.casalavoropro.com a ${target}.`;
            setArtisanTestResult({ ok: true, message: msg });
            toast.success(msg);
        } catch (err) {
            const msg = formatApiError(err) || "Errore durante l'invio dell'email di prova.";
            setArtisanTestResult({ ok: false, message: msg });
            toast.error(msg);
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setArtisanTestBusy(false);
        }
    };

    const handleArtisanSubmit = async (e) => {
        e.preventDefault();
        if (!artisanForm.nome_ditta.trim()) {
            toast.error("Il nome della ditta è obbligatorio.");
            return;
        }
        const cleanEmail = artisanForm.email.trim().toLowerCase();
        const cleanPec = (artisanForm.pec || "").trim().toLowerCase();
        const basicEmailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (cleanEmail && !basicEmailRe.test(cleanEmail)) {
            toast.error("Formato Email ordinaria non valido.");
            return;
        }
        if (cleanPec && !basicEmailRe.test(cleanPec)) {
            toast.error("Formato Email PEC non valido.");
            return;
        }
        const activationTarget = cleanEmail || cleanPec;
        if (!activationTarget || !basicEmailRe.test(activationTarget)) {
            toast.error("Inserisci almeno un'Email ordinaria o Email PEC valida per l'artigiano.");
            return;
        }

        let parsedRecensioni = [];
        const rawRec = artisanForm.recensioniText.trim();
        if (rawRec) {
            if (artisanReviewsError) {
                toast.error(artisanReviewsError);
                return;
            }
            if (artisanParsedReviews.length === 0) {
                toast.error("Nessuna recensione valida riconosciuta nel testo inserito.");
                return;
            }
            const missingIdx = artisanParsedReviews.findIndex(
                (r) => !Number.isInteger(Number(r.rating)) || Number(r.rating) < 1 || Number(r.rating) > 5
            );
            if (missingIdx !== -1) {
                toast.error(
                    `Recensione #${missingIdx + 1} senza valutazione: seleziona manualmente da 1 a 5 stelle prima di salvare.`
                );
                return;
            }
            parsedRecensioni = artisanParsedReviews.map(
                ({ rating_detected: _detected, rating_manual: _manual, ...rest }) => rest
            );
        }

        setArtisanImportBusy(true);
        setArtisanImportResult(null);
        try {
            const payload = {
                nome_ditta: artisanForm.nome_ditta.trim(),
                email: cleanEmail,
                pec: cleanPec,
                categoria: artisanForm.categoria.trim(),
                citta: artisanForm.citta.trim(),
                recensioni: parsedRecensioni,
            };
            if (artisanProducts.length > 0) {
                payload.prodotti = artisanProducts;
            }
            const { data } = await api.post(
                "/admin/import",
                payload,
                { headers: adminHeaders() }
            );
            setArtisanImportResult(data);
            const importedProductsCount = Number(data?.prodotti_importati || 0);
            if (data?.email_sent) {
                toast.success(
                    importedProductsCount > 0
                        ? `Artigiano e ${importedProductsCount} prodotti salvati su Neon; link inviato a ${activationTarget}.`
                        : `Artigiano salvato su Neon e link attivazione inviato a ${activationTarget}.`
                );
            } else {
                toast.warning(data?.email_error || "Artigiano salvato su Neon, ma invio email Resend non riuscito.");
            }
            await loadStatus();
        } catch (err) {
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setArtisanImportBusy(false);
        }
    };

    const previewKeys =
        preview?.preview && preview.preview.length > 0 ? Object.keys(preview.preview[0]) : [];

    const aziendeTotalBadge = status?.counts?.aziende;
    const privatiTotalBadge = status?.counts?.privati;
    const mercatinoTotalBadge = status?.counts?.mercatino;
    const handleArtisanCreateCategory = async () => {
        const clean = String(artisanNewCatName || "").replace(/\s+/g, " ").trim();
        if (!clean || clean.length < 2) {
            toast.error("Inserisci un nome di categoria valido (almeno 2 caratteri).");
            return;
        }
        setArtisanNewCatBusy(true);
        try {
            const res = await createServiceCategory(clean, adminHeaders());
            const savedName = String(res?.item?.nome || res?.nome || clean).trim();
            setArtisanForm((prev) => ({ ...prev, categoria: savedName }));
            setArtisanNewCatName("");
            setArtisanNewCatOpen(false);
            setCategoriesVersion((v) => v + 1);
            await refreshApiCategories({ force: true });
            toast.success(
                res?.created === false
                    ? `Categoria "${savedName}" già presente e selezionata.`
                    : `Categoria "${savedName}" salvata su Neon e selezionata.`
            );
        } catch (err) {
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setArtisanNewCatBusy(false);
        }
    };

    const artisanCategorySuggestions = (() => {
        const seen = new Set();
        const out = [];
        const cats = [
            ...(Array.isArray(apiCategories) ? apiCategories : []),
            ...(Array.isArray(liveServiceMeta?.categorie) ? liveServiceMeta.categorie : []),
        ];
        const subMap = liveServiceMeta?.sottocategorie && typeof liveServiceMeta.sottocategorie === "object"
            ? liveServiceMeta.sottocategorie
            : {};
        for (const cat of cats) {
            const clean = String(cat || "").trim();
            if (!clean) continue;
            const key = clean.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                out.push(clean);
            }
            const subs = Array.isArray(subMap[clean]) ? subMap[clean] : [];
            for (const sub of subs) {
                const cleanSub = String(sub || "").trim();
                if (!cleanSub) continue;
                const subKey = cleanSub.toLowerCase();
                if (!seen.has(subKey)) {
                    seen.add(subKey);
                    out.push(cleanSub);
                }
            }
        }
        return out;
    })();

    return (
        <div className="min-h-screen bg-navy grid-pattern px-4 py-12 sm:py-16" data-testid="admin-import-page">
            <div className="max-w-7xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                    <div className="min-w-0 max-w-full">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-brand transition-colors"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Torna al sito
                        </Link>
                        <h1 className="mt-2 font-display font-black text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                            <Database className="h-7 w-7 text-brand shrink-0" />
                            <span>Hub Amministratore &amp; Gestione Neon</span>
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Gestisci aziende, modera prodotti del marketplace ed esegui importazioni CSV/JSON su Neon PostgreSQL.
                        </p>
                    </div>
                    {status?.authorized && (
                        <div className="flex flex-wrap items-center gap-2 max-w-full">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleInitSchema}
                                disabled={initBusy || !status.neon_configured}
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5"
                            >
                                <Wrench className={`h-4 w-4 ${initBusy ? "animate-spin" : ""}`} />
                                {initBusy ? "Verifica…" : "Inizializza Schema Neon"}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={handleLogout}
                                className="rounded-xl text-slate-300 hover:text-white hover:bg-white/5 gap-1.5"
                            >
                                <LogOut className="h-4 w-4" /> Esci
                            </Button>
                        </div>
                    )}
                </div>

                {loadingStatus && !status ? (
                    <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-8 text-slate-400 text-sm">
                        Verifica stato connessione Neon in corso…
                    </div>
                ) : status?.forbidden || (user && user.role !== "admin" && !status?.authorized) ? (
                    <div className="max-w-lg mx-auto rounded-3xl border border-red-500/30 bg-red-500/10 p-6 sm:p-8 shadow-xl text-center" data-testid="admin-forbidden-box">
                        <AlertTriangle className="h-10 w-10 text-red-400 mx-auto mb-3" />
                        <h2 className="font-display font-bold text-lg text-white">Accesso negato</h2>
                        <p className="mt-2 text-sm text-slate-300">
                            Quest'area e i controlli di gestione sono riservati esclusivamente all'account Amministratore.
                        </p>
                        <Link
                            to={dashboardPathFor(user?.role || "privato")}
                            className="mt-5 inline-flex items-center justify-center rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-5 py-2.5 text-sm"
                        >
                            Torna alla tua area
                        </Link>
                    </div>
                ) : !status?.authorized ? (
                    <div className="max-w-md mx-auto rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8 shadow-xl">
                        <div className="flex items-center gap-2.5 mb-4">
                            <div className="h-10 w-10 rounded-xl bg-brand/15 flex items-center justify-center">
                                <Lock className="h-5 w-5 text-brand" />
                            </div>
                            <div>
                                <h2 className="font-display font-bold text-lg text-white">Accesso Amministratore</h2>
                                <p className="text-xs text-slate-400">Inserisci la chiave ADMIN_IMPORT_KEY</p>
                            </div>
                        </div>

                        {!status?.admin_key_configured && (
                            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-start gap-2">
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                                <span>
                                    Variabile d'ambiente <code>ADMIN_IMPORT_KEY</code> non ancora configurata sul server. Impostala prima
                                    nelle variabili di ambiente insieme a <code>NEON_DATABASE_URL</code>.
                                </span>
                            </div>
                        )}

                        <form onSubmit={handleAuth} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="admin-key" className="text-slate-300">
                                    Chiave di sicurezza
                                </Label>
                                <Input
                                    id="admin-key"
                                    type="password"
                                    required
                                    value={adminKey}
                                    onChange={(e) => setAdminKey(e.target.value)}
                                    placeholder="Inserisci ADMIN_IMPORT_KEY…"
                                    data-testid="admin-key-input"
                                    className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={authBusy || !status?.admin_key_configured}
                                data-testid="admin-login-button"
                                className="w-full rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold"
                            >
                                {authBusy ? "Verifica…" : "Sblocca area admin"}
                            </Button>
                        </form>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Tab switcher area Admin */}
                        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3" data-testid="admin-tabs">
                            <button
                                type="button"
                                data-testid="admin-tab-aziende"
                                onClick={() => setActiveTab("aziende")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "aziende"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <Building2 className="h-4 w-4" />
                                Aziende {aziendeTotalBadge !== undefined ? `(${aziendeTotalBadge})` : ""}
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-privati"
                                onClick={() => setActiveTab("privati")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "privati"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <Users className="h-4 w-4" />
                                Privati {privatiTotalBadge !== undefined ? `(${privatiTotalBadge})` : ""}
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-mercatino"
                                onClick={() => setActiveTab("mercatino")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "mercatino"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <ShoppingBag className="h-4 w-4" />
                                Prodotti Marketplace {mercatinoTotalBadge !== undefined ? `(${mercatinoTotalBadge})` : ""}
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-nuovo"
                                onClick={() => setActiveTab("nuovo")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "nuovo"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-brand/40"
                                }`}
                            >
                                <Plus className="h-4 w-4" />
                                Nuovo
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-categorie"
                                onClick={() => setActiveTab("categorie")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "categorie"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <FolderTree className="h-4 w-4" />
                                Categorie
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-import"
                                onClick={() => setActiveTab("import")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "import"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <Upload className="h-4 w-4" />
                                Importazione CSV / JSON
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-artigiano-link"
                                onClick={() => setActiveTab("artigiano-link")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "artigiano-link"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <UserPlus className="h-4 w-4" />
                                Importa Artigiano (Link Attivazione)
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-recensioni"
                                onClick={() => setActiveTab("recensioni")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "recensioni"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <Star className="h-4 w-4" />
                                Recensioni
                            </button>
                            <button
                                type="button"
                                data-testid="admin-tab-invita-recensisci"
                                onClick={() => setActiveTab("invita-recensisci")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "invita-recensisci"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <MessageCircle className="h-4 w-4" />
                                Invita e Recensisci
                            </button>
                        </div>

                        {activeTab === "recensioni" && (
                            <AdminRecensioniPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                            />
                        )}

                        {activeTab === "invita-recensisci" && <AdminInvitaRecensisciPanel />}

                        {activeTab === "aziende" && (
                            <AdminAziendePanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                                categoriesVersion={categoriesVersion}
                            />
                        )}

                        {activeTab === "privati" && (
                            <AdminPrivatiPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                            />
                        )}

                        {activeTab === "nuovo" && (
                            <AdminNuovoProdottoPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                                onOpenMercatinoList={() => setActiveTab("mercatino")}
                                categoriesVersion={categoriesVersion}
                            />
                        )}

                        {activeTab === "categorie" && (
                            <AdminCategoriePanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCategoriesChanged={() => {
                                    setCategoriesVersion((v) => v + 1);
                                    notifyCategoriesUpdated();
                                }}
                            />
                        )}

                        {activeTab === "artigiano-link" && (
                            <div className="space-y-5" data-testid="admin-artisan-link-panel">
                                <form
                                    onSubmit={handleArtisanSubmit}
                                    className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 space-y-5"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
                                                <UserPlus className="h-5 w-5 text-brand" />
                                                Importa Artigiano &amp; Invia Link Attivazione (48h)
                                            </h2>
                                            <p className="text-xs text-slate-400 mt-0.5">
                                                Salva l&apos;artigiano su Neon (<code>deve_cambiare_password = true</code>) e invia via Resend da{" "}
                                                <strong className="text-slate-200">info@mail.casalavoropro.com</strong> il link diretto{" "}
                                                <code>/imposta-password?token=...</code>.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="art-nome-ditta" className="text-slate-300">Nome Ditta *</Label>
                                            <Input
                                                id="art-nome-ditta"
                                                required
                                                value={artisanForm.nome_ditta}
                                                onChange={(e) => setArtisanForm((p) => ({ ...p, nome_ditta: e.target.value }))}
                                                placeholder="Es. Termoidraulica Rossi Srl"
                                                data-testid="artisan-nome-ditta-input"
                                                className="bg-navy/80 border-white/10 text-white"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="art-email" className="text-slate-300">Email (ordinaria)</Label>
                                            <Input
                                                id="art-email"
                                                type="email"
                                                value={artisanForm.email}
                                                onChange={(e) => setArtisanForm((p) => ({ ...p, email: e.target.value }))}
                                                placeholder="info@ditta.it"
                                                data-testid="artisan-email-input"
                                                className="bg-navy/80 border-white/10 text-white"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="art-pec" className="text-slate-300 flex items-center gap-1.5">
                                                <span>Email PEC</span>
                                                <span className="rounded border border-brand/35 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand">
                                                    PEC
                                                </span>
                                            </Label>
                                            <Input
                                                id="art-pec"
                                                type="email"
                                                value={artisanForm.pec || ""}
                                                onChange={(e) => setArtisanForm((p) => ({ ...p, pec: e.target.value }))}
                                                placeholder="ditta@pec.it"
                                                data-testid="artisan-pec-input"
                                                className="bg-navy/80 border-white/10 text-white"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Label htmlFor="art-categoria" className="text-slate-300 flex items-center gap-2">
                                                    <span>Categoria</span>
                                                    {artisanCategorySuggestions.length > 0 && (
                                                        <span className="text-[10px] font-medium text-emerald-400">
                                                            {apiCategoriesSource === "neon" || liveServiceMeta?.source === "neon"
                                                                ? "Live Neon"
                                                                : "Catalogo"}{" "}
                                                            ({artisanCategorySuggestions.length})
                                                        </span>
                                                    )}
                                                </Label>
                                                <button
                                                    type="button"
                                                    onClick={() => setArtisanNewCatOpen((v) => !v)}
                                                    data-testid="artisan-toggle-new-category"
                                                    className="inline-flex items-center gap-1 rounded-lg border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand hover:bg-brand/20 transition-colors"
                                                >
                                                    <Plus className="h-3 w-3" />
                                                    Nuova categoria
                                                </button>
                                            </div>
                                            {artisanNewCatOpen && (
                                                <div
                                                    className="flex flex-wrap items-center gap-2 rounded-xl border border-brand/30 bg-brand/5 p-2"
                                                    data-testid="artisan-new-category-box"
                                                >
                                                    <Input
                                                        value={artisanNewCatName}
                                                        onChange={(e) => setArtisanNewCatName(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter") {
                                                                e.preventDefault();
                                                                handleArtisanCreateCategory();
                                                            } else if (e.key === "Escape") {
                                                                setArtisanNewCatOpen(false);
                                                            }
                                                        }}
                                                        placeholder="Es. Domotica Avanzata…"
                                                        data-testid="artisan-new-category-input"
                                                        disabled={artisanNewCatBusy}
                                                        className="flex-1 min-w-[140px] h-8 bg-navy/90 border-white/15 text-white text-xs"
                                                    />
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        disabled={artisanNewCatBusy || !artisanNewCatName.trim()}
                                                        onClick={handleArtisanCreateCategory}
                                                        data-testid="artisan-new-category-save"
                                                        className="h-8 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold px-3"
                                                    >
                                                        {artisanNewCatBusy ? "Salvo…" : "Salva"}
                                                    </Button>
                                                </div>
                                            )}
                                            <Input
                                                id="art-categoria"
                                                list="artisan-categories-datalist"
                                                value={artisanForm.categoria}
                                                onChange={(e) => setArtisanForm((p) => ({ ...p, categoria: e.target.value }))}
                                                placeholder="Es. Idraulico, Elettricista, Edilizia"
                                                data-testid="artisan-categoria-input"
                                                className="bg-navy/80 border-white/10 text-white"
                                            />
                                            <datalist id="artisan-categories-datalist">
                                                {artisanCategorySuggestions.map((cat) => (
                                                    <option key={cat} value={cat} />
                                                ))}
                                            </datalist>
                                        </div>
                                        <div className="space-y-1.5 sm:col-span-2">
                                            <Label htmlFor="art-citta" className="text-slate-300">Città</Label>
                                            <Input
                                                id="art-citta"
                                                value={artisanForm.citta}
                                                onChange={(e) => setArtisanForm((p) => ({ ...p, citta: e.target.value }))}
                                                placeholder="Es. Milano, Vicenza"
                                                data-testid="artisan-citta-input"
                                                className="bg-navy/80 border-white/10 text-white"
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[11px] text-slate-400">
                                        Indica almeno uno tra Email (ordinaria) ed Email PEC per inviare il link di attivazione.
                                    </p>

                                    <div className="space-y-2">
                                        <Label htmlFor="art-recensioni" className="text-slate-300">
                                            Recensioni (JSON array oppure testo copiato da Google Maps)
                                        </Label>
                                        <Textarea
                                            id="art-recensioni"
                                            rows={4}
                                            value={artisanForm.recensioniText}
                                            onChange={(e) => setArtisanForm((p) => ({ ...p, recensioniText: e.target.value }))}
                                            placeholder={`Incolla un array JSON oppure il testo delle recensioni:\nMario Rossi\n★★★☆☆ 2 mesi fa\nLavoro buono ma tempi migliorabili.\n---\nGiulia Bianchi\n4 stelle su 5\nPreventivo chiaro e veloce.`}
                                            data-testid="artisan-recensioni-input"
                                            className="bg-navy/80 border-white/10 text-white font-mono text-xs"
                                        />
                                        {artisanReviewsError && (
                                            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
                                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                                <span>{artisanReviewsError}</span>
                                            </div>
                                        )}
                                        {artisanParsedReviews.length > 0 && (
                                            <div
                                                className="rounded-2xl border border-white/10 bg-navy/60 p-3.5 space-y-2.5"
                                                data-testid="artisan-reviews-preview"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                                    <span className="font-semibold text-white">
                                                        Anteprima recensioni rilevate ({artisanParsedReviews.length})
                                                    </span>
                                                    {artisanParsedReviews.some((r) => r.rating === null || r.rating === undefined) ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                                                            <AlertTriangle className="h-3 w-3" />
                                                            Seleziona le stelle mancanti (1–5) prima di salvare
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] text-emerald-300 font-medium">
                                                            Tutte le recensioni hanno un voto valido (1–5 stelle)
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                                    {artisanParsedReviews.map((rev, idx) => {
                                                        const missingRating = rev.rating === null || rev.rating === undefined;
                                                        return (
                                                            <div
                                                                key={`${rev.author_name}-${idx}`}
                                                                className={`rounded-xl border p-2.5 text-xs space-y-1.5 ${
                                                                    missingRating
                                                                        ? "border-amber-500/40 bg-amber-500/10"
                                                                        : "border-white/10 bg-navy/80"
                                                                }`}
                                                            >
                                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <span className="font-semibold text-white truncate">
                                                                            {rev.author_name}
                                                                        </span>
                                                                        {rev.period_label && (
                                                                            <span className="text-[11px] text-slate-400">
                                                                                · {rev.period_label}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div
                                                                        className="flex items-center gap-1"
                                                                        data-testid={`artisan-preview-rating-picker-${idx}`}
                                                                    >
                                                                        {[1, 2, 3, 4, 5].map((starVal) => {
                                                                            const active = Number(rev.rating || 0) >= starVal;
                                                                            return (
                                                                                <button
                                                                                    key={starVal}
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setArtisanParsedReviews((prev) =>
                                                                                            prev.map((item, i) =>
                                                                                                i === idx
                                                                                                    ? {
                                                                                                          ...item,
                                                                                                          rating: starVal,
                                                                                                          rating_manual: true,
                                                                                                      }
                                                                                                    : item
                                                                                            )
                                                                                        )
                                                                                    }
                                                                                    data-testid={`artisan-review-${idx}-star-${starVal}`}
                                                                                    title={`Imposta ${starVal} ${starVal === 1 ? "stella" : "stelle"}`}
                                                                                    className="p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                                                                                >
                                                                                    <Star
                                                                                        className={`h-3.5 w-3.5 ${
                                                                                            active
                                                                                                ? "text-amber-400 fill-amber-400"
                                                                                                : "text-slate-500 hover:text-amber-300"
                                                                                        }`}
                                                                                    />
                                                                                </button>
                                                                            );
                                                                        })}
                                                                        <span
                                                                            className={`ml-1 text-[11px] font-bold ${
                                                                                missingRating ? "text-amber-300" : "text-white"
                                                                            }`}
                                                                        >
                                                                            {missingRating ? "N/D" : `${rev.rating}/5`}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                                {missingRating && (
                                                                    <p className="text-[11px] text-amber-200 flex items-center gap-1">
                                                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                                                        Stelle non rilevate nel testo: seleziona da 1 a 5 stelle qui sopra.
                                                                    </p>
                                                                )}
                                                                <p className="text-slate-300 line-clamp-2">{rev.comment}</p>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Sezione opzionale: Catalogo Prodotti Marketplace (CSV / JSON) */}
                                    <div
                                        className="rounded-2xl border border-white/10 bg-navy/50 p-4 sm:p-5 space-y-3"
                                        data-testid="artisan-products-section"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                                    <Package className="h-4 w-4 text-brand shrink-0" />
                                                    Importa Catalogo Prodotti per Marketplace
                                                    <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                                                        Opzionale
                                                    </span>
                                                </h3>
                                                <p className="text-xs text-slate-400 mt-1">
                                                    Carica un file CSV o JSON (colonne supportate: <code>sku/id</code>,{" "}
                                                    <code>titolo</code>, <code>prezzo</code>, <code>categoria</code>,{" "}
                                                    <code>descrizione</code>, <code>immagine_url</code>,{" "}
                                                    <code>disponibilita</code>) per pubblicare i prodotti su{" "}
                                                    <strong className="text-slate-200">/marketplace</strong> collegati a questa ditta.
                                                </p>
                                            </div>
                                            {artisanProducts.length > 0 && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        setArtisanProducts([]);
                                                        setArtisanProductsFileName("");
                                                        setArtisanProductsSkipped(0);
                                                    }}
                                                    data-testid="artisan-products-clear-button"
                                                    className="text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8 px-2.5 gap-1"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" /> Rimuovi catalogo
                                                </Button>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3">
                                            <input
                                                ref={artisanProductsInputRef}
                                                id="art-prodotti-file"
                                                type="file"
                                                accept=".csv,.json"
                                                onChange={async (e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;
                                                    try {
                                                        const text = await file.text();
                                                        const { products, skipped } = parseProductsCatalogFile(text, file.name, liveProductMeta);
                                                        if (products.length > 1000) {
                                                            toast.warning(`Rilevati ${products.length} prodotti: verranno importati i primi 1000.`);
                                                            setArtisanProducts(products.slice(0, 1000));
                                                        } else {
                                                            setArtisanProducts(products);
                                                        }
                                                        setArtisanProductsFileName(file.name);
                                                        setArtisanProductsSkipped(skipped);
                                                        toast.success(`Catalogo caricato: ${Math.min(products.length, 1000)} prodotti rilevati.`);
                                                    } catch (err) {
                                                        setArtisanProducts([]);
                                                        setArtisanProductsFileName("");
                                                        setArtisanProductsSkipped(0);
                                                        toast.error(err?.message || "Impossibile leggere il catalogo prodotti selezionato.");
                                                    } finally {
                                                        e.target.value = "";
                                                    }
                                                }}
                                                data-testid="artisan-products-file-input"
                                                className="block w-full max-w-md text-xs text-slate-300 file:mr-3 file:rounded-xl file:border file:border-brand/40 file:bg-brand/15 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-brand hover:file:bg-brand/25 cursor-pointer"
                                            />
                                        </div>

                                        {artisanProducts.length > 0 && (
                                            <div
                                                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2.5"
                                                data-testid="artisan-products-preview"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                                                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                                                        Rilevati {artisanProducts.length} {artisanProducts.length === 1 ? "prodotto" : "prodotti"} da{" "}
                                                        <span className="text-white">{artisanProductsFileName}</span>
                                                    </span>
                                                    {artisanProductsSkipped > 0 && (
                                                        <span className="text-amber-300">
                                                            ({artisanProductsSkipped} righe senza titolo ignorate)
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="overflow-x-auto rounded-lg border border-white/10 bg-navy/80">
                                                    <table className="w-full text-left text-xs">
                                                        <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                                                            <tr>
                                                                <th className="px-3 py-2">Titolo</th>
                                                                <th className="px-3 py-2">Categoria</th>
                                                                <th className="px-3 py-2">Prezzo</th>
                                                                <th className="px-3 py-2">Stato</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-white/5 text-slate-200">
                                                            {artisanProducts.slice(0, 5).map((prod, idx) => (
                                                                <tr key={`${prod.titolo}-${idx}`}>
                                                                    <td className="px-3 py-1.5 font-medium max-w-[240px] truncate">{prod.titolo}</td>
                                                                    <td className="px-3 py-1.5 text-slate-300">{prod.categoria}</td>
                                                                    <td className="px-3 py-1.5 whitespace-nowrap text-brand font-semibold">
                                                                        {prod.prezzo !== null
                                                                            ? `${prod.prezzo.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
                                                                            : "Da concordare"}
                                                                    </td>
                                                                    <td className="px-3 py-1.5">
                                                                        <span className={prod.disponibilita ? "text-emerald-400" : "text-slate-400"}>
                                                                            {prod.disponibilita ? "Disponibile" : "Non disp."}
                                                                        </span>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                                {artisanProducts.length > 5 && (
                                                    <p className="text-[11px] text-slate-400">
                                                        … e altri {artisanProducts.length - 5} prodotti pronti per il salvataggio.
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Test Email Resend */}
                                    <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-2.5">
                                        <div className="flex items-center gap-2 text-xs text-slate-300">
                                            <Mail className="h-4 w-4 text-brand shrink-0" />
                                            <span>
                                                Test rapido invio email tramite Resend da <strong className="text-white">info@mail.casalavoropro.com</strong>
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Input
                                                type="email"
                                                value={artisanTestEmail || artisanForm.email || artisanForm.pec || ""}
                                                onChange={(e) => setArtisanTestEmail(e.target.value)}
                                                placeholder="Email destinatario per test (es. tua@email.it)"
                                                data-testid="artisan-test-email-input"
                                                className="flex-1 min-w-[220px] h-9 bg-navy/80 border-white/10 text-white text-xs"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={artisanTestBusy}
                                                onClick={handleArtisanTestEmail}
                                                data-testid="artisan-test-email-button"
                                                className="rounded-xl border-brand/50 text-brand hover:bg-brand/15 h-9 text-xs font-semibold gap-1.5"
                                            >
                                                <Send className="h-3.5 w-3.5" />
                                                {artisanTestBusy ? "Invio…" : "Email di Prova"}
                                            </Button>
                                        </div>
                                        {artisanTestResult && (
                                            <p
                                                data-testid="artisan-test-email-result"
                                                className={`text-xs ${artisanTestResult.ok ? "text-emerald-400" : "text-red-400"}`}
                                            >
                                                {artisanTestResult.message}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                                        <Button
                                            type="submit"
                                            disabled={artisanImportBusy || !status.neon_configured}
                                            data-testid="artisan-submit-button"
                                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-2 shadow-lg shadow-orange-500/20 px-6"
                                        >
                                            <Send className="h-4 w-4" />
                                            {artisanImportBusy ? "Salvataggio e invio…" : "Salva Scheda, Catalogo e Invia Link"}
                                        </Button>
                                    </div>
                                </form>

                                {artisanImportResult && (
                                    <div
                                        className="rounded-3xl border border-brand/40 bg-navy-700/80 p-5 sm:p-6 space-y-3"
                                        data-testid="artisan-import-result"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            {artisanImportResult.email_sent ? (
                                                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                                            ) : (
                                                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                                            )}
                                            <div>
                                                <p className="text-sm font-bold text-white">
                                                    {artisanImportResult.email_sent
                                                        ? `Scheda salvata e link di attivazione inviato a ${artisanImportResult.artigiano?.email}`
                                                        : `Scheda salvata su Neon, ma invio email non riuscito: ${artisanImportResult.email_error || "verifica RESEND_API_KEY"}`}
                                                </p>
                                                <p className="text-xs text-slate-400">
                                                    Scadenza link: 48 ore ({new Date(artisanImportResult.reset_token_scadenza).toLocaleString("it-IT")})
                                                    {Number(artisanImportResult.prodotti_importati || 0) > 0 && (
                                                        <>
                                                            {" "}· Prodotti pubblicati nel Marketplace:{" "}
                                                            <strong className="text-emerald-400">{artisanImportResult.prodotti_importati}</strong>{" "}
                                                            (
                                                            <Link to="/marketplace" className="text-brand underline hover:text-brand-light">
                                                                Apri Marketplace
                                                            </Link>
                                                            )
                                                        </>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="rounded-xl border border-white/10 bg-navy/80 p-3 flex flex-wrap items-center justify-between gap-2">
                                            <code className="text-xs text-brand break-all select-all" data-testid="artisan-activation-url">
                                                {artisanImportResult.activation_url}
                                            </code>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(artisanImportResult.activation_url || "");
                                                    toast.success("Link di attivazione copiato negli appunti.");
                                                }}
                                                className="rounded-lg border-white/15 text-slate-200 hover:bg-white/10 h-7 px-2.5 text-xs gap-1 shrink-0"
                                            >
                                                <Copy className="h-3.5 w-3.5 text-brand" /> Copia link
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {activeTab === "mercatino" && (
                            <AdminMercatinoPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                                categoriesVersion={categoriesVersion}
                            />
                        )}

                        {activeTab === "import" && (
                            <>
                                {/* Stato connessione Neon + conteggio righe per tabella */}
                                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-6">
                                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                        <div className="flex items-center gap-2.5">
                                            {status.neon_connected ? (
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-400">
                                                    <CheckCircle2 className="h-3.5 w-3.5" /> Connesso a Neon PostgreSQL
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-semibold text-amber-300">
                                                    <AlertTriangle className="h-3.5 w-3.5" />{" "}
                                                    {status.neon_configured ? "Connessione Neon in errore" : "NEON_DATABASE_URL non configurata"}
                                                </span>
                                            )}
                                            {status.neon_error && <span className="text-xs text-red-400">{status.neon_error}</span>}
                                        </div>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={loadStatus}
                                            className="text-xs text-slate-300 hover:text-white gap-1.5"
                                        >
                                            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? "animate-spin" : ""}`} /> Aggiorna conteggi
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                                        {(status.tables || Object.keys(TABLE_LABELS)).map((tbl) => {
                                            const active = table === tbl;
                                            const count = status.counts?.[tbl];
                                            return (
                                                <button
                                                    key={tbl}
                                                    type="button"
                                                    onClick={() => {
                                                        setTable(tbl);
                                                        setPreview(null);
                                                        setBulkRowOverrides({});
                                                        setLastResult(null);
                                                    }}
                                                    className={`text-left rounded-2xl border p-3.5 transition-all ${
                                                        active
                                                            ? "border-brand bg-brand/10"
                                                            : "border-white/10 bg-navy/60 hover:border-white/25"
                                                    }`}
                                                >
                                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                                                        {tbl}
                                                    </p>
                                                    <p className="mt-1 font-display font-black text-xl text-white">
                                                        {count !== undefined ? count.toLocaleString("it-IT") : "—"}
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Form di importazione JSON / CSV */}
                                <form
                                    onSubmit={handleImport}
                                    className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 space-y-5"
                                >
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Tabella di destinazione</Label>
                                            <Select
                                                value={table}
                                                onValueChange={(v) => {
                                                    setTable(v);
                                                    setPreview(null);
                                                    setBulkRowOverrides({});
                                                    setLastResult(null);
                                                }}
                                            >
                                                <SelectTrigger
                                                    data-testid="admin-table-select"
                                                    className="bg-navy/80 border-white/10 text-white"
                                                >
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                    {(status.tables || Object.keys(TABLE_LABELS)).map((tbl) => (
                                                        <SelectItem key={tbl} value={tbl}>
                                                            {TABLE_LABELS[tbl] || tbl}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Formato input</Label>
                                            <Select value={format} onValueChange={setFormat}>
                                                <SelectTrigger className="bg-navy/80 border-white/10 text-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                    <SelectItem value="auto">Rilevamento automatico (JSON / CSV)</SelectItem>
                                                    <SelectItem value="json">JSON (Array, oggetto o NDJSON)</SelectItem>
                                                    <SelectItem value="csv">CSV (virgola o punto e virgola)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Gestione ID già esistenti</Label>
                                            <Select value={mode} onValueChange={setMode}>
                                                <SelectTrigger className="bg-navy/80 border-white/10 text-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                    <SelectItem value="upsert">Aggiorna esistenti (Upsert)</SelectItem>
                                                    <SelectItem value="skip">Salta esistenti (Solo nuovi)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div className="rounded-2xl border border-white/10 bg-navy/50 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-3">
                                        <span>{TABLE_HINTS[table]}</span>
                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept=".csv,.json,.ndjson,.txt,application/json,text/csv"
                                                onChange={handleFileSelect}
                                                data-testid="admin-file-input"
                                                className="hidden"
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => fileInputRef.current?.click()}
                                                data-testid="admin-upload-file-button"
                                                className="rounded-lg border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs gap-1.5"
                                            >
                                                <FileUp className="h-3.5 w-3.5 text-brand" /> Carica file .csv/.json
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => loadSample("json")}
                                                className="rounded-lg border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs gap-1.5"
                                            >
                                                <FileJson className="h-3.5 w-3.5 text-brand" /> Esempio JSON
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => loadSample("csv")}
                                                className="rounded-lg border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs gap-1.5"
                                            >
                                                <FileSpreadsheet className="h-3.5 w-3.5 text-brand" /> Esempio CSV
                                            </Button>
                                        </div>
                                    </div>

                                    {table === "mercatino" && (
                                        <div className="rounded-2xl border border-brand/30 bg-brand/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                            <div className="text-xs text-slate-200">
                                                <strong className="text-white">Hai copiato una pagina web o un listino testuale?</strong>{" "}
                                                Usa la modalità intelligente &ldquo;Incolla testo / pagina copiata&rdquo; per estrarre automaticamente titolo, categoria, prezzo e foto WebP.
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={() => setActiveTab("nuovo")}
                                                data-testid="admin-import-switch-smart-button"
                                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-xs shrink-0"
                                            >
                                                Apri Incolla testo / pagina
                                            </Button>
                                        </div>
                                    )}

                                    <div className="space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <Label htmlFor="import-payload" className="text-slate-300">
                                                Dati da importare (max 500 righe per invio)
                                            </Label>
                                            {uploadedFileName && (
                                                <span className="text-xs text-slate-400">
                                                    File caricato: <code className="text-slate-200">{uploadedFileName}</code>
                                                </span>
                                            )}
                                        </div>
                                        <Textarea
                                            id="import-payload"
                                            rows={12}
                                            value={rawData}
                                            onChange={(e) => {
                                                setRawData(e.target.value);
                                                if (preview) setPreview(null);
                                                if (Object.keys(bulkRowOverrides).length > 0) setBulkRowOverrides({});
                                            }}
                                            data-testid="admin-payload-textarea"
                                            placeholder="Incolla qui un array JSON [...], righe NDJSON oppure un CSV con intestazione, oppure carica un file…"
                                            className="bg-navy/80 border-white/10 text-slate-100 placeholder:text-slate-500 font-mono text-xs leading-relaxed"
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={handlePreview}
                                            disabled={previewBusy || !rawData.trim()}
                                            data-testid="admin-preview-button"
                                            className="rounded-xl border-white/20 text-white hover:bg-white/5 gap-2"
                                        >
                                            <Eye className="h-4 w-4 text-brand" />
                                            {previewBusy ? "Analisi…" : "Anteprima e Verifica Tipi"}
                                        </Button>

                                        <Button
                                            type="submit"
                                            disabled={importBusy || !rawData.trim() || !status.neon_configured}
                                            data-testid="admin-import-button"
                                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-2 shadow-lg shadow-orange-500/20"
                                        >
                                            <Upload className="h-4 w-4" />
                                            {importBusy ? "Importazione su Neon…" : `Importa in "${table}"`}
                                        </Button>
                                    </div>
                                </form>

                                {/* Risultato ultima importazione */}
                                {lastResult && (
                                    <div
                                        className="rounded-2xl border border-brand/30 bg-brand/10 p-5 text-sm text-slate-200 flex items-center justify-between gap-4"
                                        data-testid="admin-import-result"
                                    >
                                        <div className="flex items-center gap-3">
                                            <CheckCircle2 className="h-5 w-5 text-brand shrink-0" />
                                            <div>
                                                <p className="font-semibold text-white">
                                                    Importazione completata su <code className="text-brand">{lastResult.table}</code>
                                                </p>
                                                <p className="text-xs text-slate-300 mt-0.5">
                                                    Righe ricevute: {lastResult.total} · Salvate/Aggiornate: {lastResult.imported} · Saltate:{" "}
                                                    {lastResult.skipped}
                                                </p>
                                            </div>
                                        </div>
                                        {lastResult.table === "aziende" && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setActiveTab("aziende")}
                                                className="rounded-xl border-brand/40 text-brand hover:bg-brand/20"
                                            >
                                                Gestisci aziende →
                                            </Button>
                                        )}
                                        {lastResult.table === "mercatino" && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setActiveTab("mercatino")}
                                                className="rounded-xl border-brand/40 text-brand hover:bg-brand/20"
                                            >
                                                Gestisci prodotti →
                                            </Button>
                                        )}
                                    </div>
                                )}

                                {/* Anteprima normalizzata (verifica conversione array text[] e JSONB) */}
                                {preview?.preview?.length > 0 && (
                                    <div
                                        className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 overflow-hidden"
                                        data-testid="admin-preview-table"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                            <h2 className="font-display font-bold text-white text-lg">
                                                Anteprima conversione ({preview.preview.length} su {preview.total_detected} righe rilevate)
                                            </h2>
                                            <span className="text-xs text-slate-400">
                                                I badge arancioni indicano array <code className="text-slate-200">text[]</code>; i blocchi monospazio indicano campi{" "}
                                                <code className="text-slate-200">jsonb</code>.
                                            </span>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead>
                                                    <tr className="border-b border-white/10 text-slate-400">
                                                        {previewKeys.map((k) => (
                                                            <th key={k} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                                                {table === "aziende" && k === "email"
                                                                    ? "Email (ordinaria)"
                                                                    : table === "aziende" && k === "pec"
                                                                    ? "Email PEC"
                                                                    : k}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-white/5">
                                                    {preview.preview.map((row, rIdx) => (
                                                        <tr key={rIdx} className="hover:bg-white/[0.02]">
                                                            {previewKeys.map((k) => (
                                                                <td key={k} className="py-2.5 px-3 align-top">
                                                                    {table === "aziende" && (k === "email" || k === "pec") ? (
                                                                        <Input
                                                                            type="email"
                                                                            value={row[k] || ""}
                                                                            onChange={(e) =>
                                                                                handleBulkPreviewContactChange(rIdx, k, e.target.value)
                                                                            }
                                                                            placeholder={k === "pec" ? "azienda@pec.it" : "info@azienda.it"}
                                                                            data-testid={`preview-${k}-${rIdx}`}
                                                                            className="min-w-[190px] h-8 bg-navy/80 border-white/15 text-slate-100 text-xs"
                                                                        />
                                                                    ) : (
                                                                        renderPreviewValue(row[k])
                                                                    )}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
