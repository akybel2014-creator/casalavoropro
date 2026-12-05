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
    Star,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AdminAziendePanel from "@/components/admin/AdminAziendePanel";
import AdminMercatinoPanel from "@/components/admin/AdminMercatinoPanel";
import AdminCompanyReviewsPanel from "@/components/admin/AdminCompanyReviewsPanel";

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
    mercatino: "Mercatino (noleggio & usato)",
    profili: "Profili utenti",
    statistiche_sito: "Statistiche sito",
    recensioni: "Recensioni aziende",
    offerte_lavoro: "Offerte di lavoro",
};

const TABLE_HINTS = {
    aziende: "Converte categorie e zone in text[] (da JSON array, {a,b} o valori separati da virgola/pipe) e foto/docs/location in jsonb.",
    mercatino: "Converte foto in jsonb, prezzi e cauzioni in numeric, e disponibile/attivo/venduto in boolean.",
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
                indirizzo: "Via Torino 45, Milano",
                emergenze: true,
                verificata: true,
                piano: "pro",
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
                tipo: "noleggio",
                titolo: "Martello Demolitore Bosch GSH 11 E",
                descrizione: "Potente demolitore SDS-max per lavori gravosi su muratura e cemento.",
                categoria: "Elettroutensili",
                comune: "Milano",
                prezzo: 35,
                unita_misura: "giorno",
                cauzione: 100,
                disponibile: true,
                azienda_nome: "EdilNoleggi Nord",
                foto: [{ id: "m1", path: "https://images.unsplash.com/photo-1504148455328-c376907d081c?w=800", filename: "demolitore.jpg" }],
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
                name: "Marco Rossi",
                role: "privato",
                telefono: "+39 333 1234567",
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
                voto: 5,
                commento: "Intervento puntuale e preventivo rispettato al centesimo.",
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
    aziende: `id,nome,categorie,zone,telefono,indirizzo,emergenze,verificata,foto
az-csv-1,"Termoidraulica Rossi Srl","Idraulica|Termoidraulica","Torino, Collegno","+39 011 987654","Corso Francia 120, Torino",true,true,"[]"`,
    mercatino: `id,tipo,titolo,categoria,comune,prezzo,unita_misura,disponibile,foto
merc-csv-1,usato,"Scala telescopica in alluminio 5m","Lavori in quota",Bologna,140,fisso,true,"[]"`,
    profili: `id,email,name,role,telefono
prof-csv-1,mario.verdi@example.it,Mario Verdi,privato,+39 340 0001112`,
    statistiche_sito: `id,count,metadata
homepage_visits,1500,"{""source"":""csv""}"`,
    recensioni: `id,azienda_id,client_name,voto,commento
rec-csv-1,az-csv-1,Giulia Neri,5,"Lavoro pulito e rapido"`,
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
            <code className="block max-w-xs truncate text-[11px] text-emerald-300 font-mono">
                {JSON.stringify(val)}
            </code>
        );
    }
    if (typeof val === "object") {
        return (
            <code className="block max-w-xs truncate text-[11px] text-cyan-300 font-mono">
                {JSON.stringify(val)}
            </code>
        );
    }
    if (typeof val === "boolean") {
        return (
            <span
                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    val ? "bg-emerald-500/15 text-emerald-400" : "bg-white/5 text-slate-400"
                }`}
            >
                {val ? "true" : "false"}
            </span>
        );
    }
    return <span className="text-slate-200 break-words max-w-xs block truncate">{String(val)}</span>;
}

export default function AdminImport() {
    const { user } = useAuth();
    const [status, setStatus] = useState(null);
    const [loadingStatus, setLoadingStatus] = useState(true);
    const [adminKey, setAdminKey] = useState("");
    const [authBusy, setAuthBusy] = useState(false);
    const [activeTab, setActiveTab] = useState("aziende");

    const [table, setTable] = useState("aziende");
    const [format, setFormat] = useState("auto");
    const [mode, setMode] = useState("upsert");
    const [rawData, setRawData] = useState("");

    const [preview, setPreview] = useState(null);
    const [previewBusy, setPreviewBusy] = useState(false);
    const [importBusy, setImportBusy] = useState(false);
    const [initBusy, setInitBusy] = useState(false);
    const [lastResult, setLastResult] = useState(null);
    const [uploadedFileName, setUploadedFileName] = useState("");
    const fileInputRef = useRef(null);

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
            await loadStatus();
        } catch (err) {
            toast.error(formatApiError(err));
            await handleUnauthorizedIfNeeded(err);
        } finally {
            setInitBusy(false);
        }
    };

    const handlePreview = async () => {
        if (!rawData.trim()) {
            toast.error("Incolla prima i dati JSON o CSV nell'area di testo.");
            return;
        }
        setPreviewBusy(true);
        setLastResult(null);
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
            const { data } = await api.post(
                "/admin/import",
                {
                    table,
                    format,
                    mode,
                    data: rawData,
                },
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

    const previewKeys =
        preview?.preview && preview.preview.length > 0 ? Object.keys(preview.preview[0]) : [];

    const aziendeTotalBadge = status?.counts?.aziende;
    const mercatinoTotalBadge = status?.counts?.mercatino;
    const companyReviewsTotalBadge = status?.company_reviews_total;

    return (
        <div className="min-h-screen bg-navy grid-pattern px-4 py-12 sm:py-16" data-testid="admin-import-page">
            <div className="max-w-7xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                    <div>
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-brand transition-colors"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Torna al sito
                        </Link>
                        <h1 className="mt-2 font-display font-black text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                            <Database className="h-7 w-7 text-brand" />
                            Hub Amministratore &amp; Gestione Neon
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Gestisci aziende, modera prodotti del marketplace ed esegui importazioni CSV/JSON su Neon PostgreSQL.
                        </p>
                    </div>
                    {status?.authorized && (
                        <div className="flex items-center gap-2">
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
                                data-testid="admin-tab-recensioni"
                                onClick={() => setActiveTab("recensioni")}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === "recensioni"
                                        ? "bg-brand text-white shadow-lg shadow-orange-500/20"
                                        : "bg-navy-700/60 text-slate-300 hover:text-white border border-white/10"
                                }`}
                            >
                                <Star className="h-4 w-4" />
                                Recensioni {companyReviewsTotalBadge !== undefined ? `(${companyReviewsTotalBadge})` : ""}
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
                        </div>

                        {activeTab === "aziende" && (
                            <AdminAziendePanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                            />
                        )}

                        {activeTab === "mercatino" && (
                            <AdminMercatinoPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
                            />
                        )}

                        {activeTab === "recensioni" && (
                            <AdminCompanyReviewsPanel
                                authorized={status.authorized}
                                adminHeaders={adminHeaders}
                                onUnauthorized={handleUnauthorizedIfNeeded}
                                onCountsChanged={loadStatus}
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
                                                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Esempio CSV
                                            </Button>
                                        </div>
                                    </div>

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
                                            onChange={(e) => setRawData(e.target.value)}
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
                                        className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-sm text-emerald-200 flex items-center justify-between gap-4"
                                        data-testid="admin-import-result"
                                    >
                                        <div className="flex items-center gap-3">
                                            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                                            <div>
                                                <p className="font-semibold text-white">
                                                    Importazione completata su <code className="text-emerald-300">{lastResult.table}</code>
                                                </p>
                                                <p className="text-xs text-emerald-200/80 mt-0.5">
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
                                                className="rounded-xl border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/20"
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
                                                className="rounded-xl border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/20"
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
                                                I badge arancioni indicano array <code className="text-slate-200">text[]</code>; il codice ciano/verde indica campi{" "}
                                                <code className="text-slate-200">jsonb</code>.
                                            </span>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead>
                                                    <tr className="border-b border-white/10 text-slate-400">
                                                        {previewKeys.map((k) => (
                                                            <th key={k} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                                                {k}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-white/5">
                                                    {preview.preview.map((row, rIdx) => (
                                                        <tr key={rIdx} className="hover:bg-white/[0.02]">
                                                            {previewKeys.map((k) => (
                                                                <td key={k} className="py-2.5 px-3 align-top">
                                                                    {renderPreviewValue(row[k])}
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
