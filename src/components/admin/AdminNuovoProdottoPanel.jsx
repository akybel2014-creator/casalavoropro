import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    ClipboardPaste,
    ExternalLink,
    FileSpreadsheet,
    FileUp,
    ImagePlus,
    Layers,
    MapPin,
    Package,
    Plus,
    Recycle,
    RefreshCw,
    Search,
    Tag,
    Truck,
    Upload,
    User,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { convertImageUrlToWebpFileOrPath, uploadMediaFileToApi } from "@/lib/media";
import { normalizeCatalogDuplicateKey } from "@/lib/smartCatalogParser";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { annuncioImg, prezzoLabel, resolveFotoPath } from "@/components/AnnuncioCard";
import SmartPageCatalogImporter from "@/components/admin/SmartPageCatalogImporter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    mergeAnnunciMeta,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const LEVEL_NONE_VALUE = "__none__";

function buildInitialNuovoForm(defaultCat = DEFAULT_ANNUNCI_META.categorie[0] || "Edilizia") {
    const rootNode = resolveProductCategoryNode(null, defaultCat);
    return {
        tipo: "nuovo",
        modalita_prezzo: "fisso",
        chiedi_info: false,
        titolo: "",
        prezzo: "",
        iva_inclusa: false,
        unita_misura: "fisso",
        stato: "Nuovo",
        cauzione: "",
        categoria: defaultCat,
        sottocategoria: "",
        categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
        comune: "",
        descrizione: "",
        immagine_url: "",
        foto: [],
        imageInputUrl: "",
        sellerMode: "azienda",
        azienda_id: "",
        azienda_nome: "",
        contatto_telefono: "",
        email_contatto: "",
        attivo: true,
        venduto: false,
    };
}

const QUICK_CSV_SAMPLE = `tipo,condizione,titolo,categoria,sottocategoria,categoria_slug,prezzo,unita_misura,modalita_prezzo,chiedi_info,disponibile,descrizione
nuovo,nuovo,"Betoniera silenziata 140L monofase",Edilizia,"Betoniere e impastatrici",edilizia/betoniere-e-impastatrici,389.00,fisso,fisso,false,true,"Motore elettrico protetto, telaio rinforzato per cantiere"
noleggio,,"Miniescavatore 18 q.li con benna",Movimentazione,"Movimento terra (miniescavatori, minipale, dumper)",movimentazione/movimento-terra-miniescavatori-minipale-dumper,,giorno,chiedi_info,true,true,"Disponibile per cantieri con ritiro o consegna in sede"`;

export default function AdminNuovoProdottoPanel({
    authorized,
    adminHeaders,
    onUnauthorized,
    onCountsChanged,
    onOpenMercatinoList,
    categoriesVersion = 0,
}) {
    const [meta, setMeta] = useState(DEFAULT_ANNUNCI_META);
    const [companies, setCompanies] = useState([]);
    const [companyFilter, setCompanyFilter] = useState("");
    const [form, setForm] = useState(() => buildInitialNuovoForm(DEFAULT_ANNUNCI_META.categorie[0] || "Edilizia"));
    const [saving, setSaving] = useState(false);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [lastSaved, setLastSaved] = useState(null);
    const photoInputRef = useRef(null);

    // Recent products preview state
    const [recentItems, setRecentItems] = useState([]);
    const [recentTotal, setRecentTotal] = useState(0);
    const [recentLoading, setRecentLoading] = useState(false);
    const [recentTipoFilter, setRecentTipoFilter] = useState("all");
    const [companyExistingTitleKeys, setCompanyExistingTitleKeys] = useState(() => new Set());

    // Quick CSV/JSON bulk import & smart paste mode inside Nuovo tab
    const [entryMode, setEntryMode] = useState("manual");
    const [showQuickImport, setShowQuickImport] = useState(false);
    const [quickRaw, setQuickRaw] = useState("");
    const [quickFormat, setQuickFormat] = useState("auto");
    const [quickBusy, setQuickBusy] = useState(false);
    const [quickResult, setQuickResult] = useState(null);
    const quickFileRef = useRef(null);

    const loadMetaAndCompanies = useCallback(async () => {
        try {
            const [metaRes, azRes] = await Promise.all([
                api.get("/annunci/meta").catch(() => null),
                authorized
                    ? api.get("/admin/aziende?scope=all&limit=250", { headers: adminHeaders() }).catch(() => null)
                    : Promise.resolve(null),
            ]);
            if (metaRes?.data && typeof metaRes.data === "object") {
                setMeta(mergeAnnunciMeta(metaRes.data));
            }
            if (Array.isArray(azRes?.data?.items)) {
                setCompanies(azRes.data.items);
            }
        } catch {
            // fallback silenzioso ai default locali
        }
    }, [authorized, adminHeaders]);

    const loadRecentProducts = useCallback(
        async (tipoVal = recentTipoFilter) => {
            if (!authorized) return;
            setRecentLoading(true);
            try {
                const params = new URLSearchParams();
                params.set("tipo", tipoVal);
                params.set("status", "all");
                params.set("limit", "15");
                const { data } = await api.get(`/admin/mercatino?${params.toString()}`, {
                    headers: adminHeaders(),
                });
                setRecentItems(Array.isArray(data?.items) ? data.items : []);
                setRecentTotal(Number(data?.total ?? data?.all_total ?? 0));
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                }
            } finally {
                setRecentLoading(false);
            }
        },
        [authorized, adminHeaders, onUnauthorized, recentTipoFilter]
    );

    useEffect(() => {
        if (authorized) {
            loadMetaAndCompanies();
            loadRecentProducts(recentTipoFilter);
        }
    }, [authorized, recentTipoFilter, categoriesVersion, loadMetaAndCompanies, loadRecentProducts]);

    useEffect(() => {
        let cancelled = false;
        const azId = String(form.azienda_id || "").trim();
        if (!authorized || form.sellerMode !== "azienda" || !azId) {
            setCompanyExistingTitleKeys(new Set());
            return;
        }
        api.get(`/admin/mercatino?azienda_id=${encodeURIComponent(azId)}&limit=200`, {
            headers: adminHeaders(),
        })
            .then(({ data }) => {
                if (cancelled) return;
                const keys = new Set(
                    (Array.isArray(data?.items) ? data.items : [])
                        .map((it) => normalizeCatalogDuplicateKey(it?.titolo))
                        .filter(Boolean)
                );
                setCompanyExistingTitleKeys(keys);
            })
            .catch(() => {
                if (!cancelled) setCompanyExistingTitleKeys(new Set());
            });
        return () => {
            cancelled = true;
        };
    }, [authorized, form.azienda_id, form.sellerMode, adminHeaders]);

    const isDuplicateTitle = useMemo(() => {
        const key = normalizeCatalogDuplicateKey(form.titolo);
        return Boolean(key && form.sellerMode === "azienda" && companyExistingTitleKeys.has(key));
    }, [form.titolo, form.sellerMode, companyExistingTitleKeys]);

    const filteredCompanies = useMemo(() => {
        const q = companyFilter.trim().toLowerCase();
        if (!q) return companies;
        return companies.filter((c) => {
            const name = String(c.nome || "").toLowerCase();
            const zone = Array.isArray(c.zone) ? c.zone.join(" ").toLowerCase() : "";
            const id = String(c.id || "").toLowerCase();
            return name.includes(q) || zone.includes(q) || id.includes(q);
        });
    }, [companies, companyFilter]);

    const subcatsForSelected = useMemo(
        () => getAnnunciSubcategoriesFor(form.categoria, meta.sottocategorie),
        [form.categoria, meta.sottocategorie]
    );
    const cascade = useMemo(
        () => getCascadeLevelsForCategory(meta, form.categoria, form.sottocategoria, form.categoria_slug),
        [meta, form.categoria, form.sottocategoria, form.categoria_slug]
    );
    const resolvedCategoryNode = useMemo(
        () => resolveProductCategoryNode(meta, form.categoria, form.sottocategoria, form.categoria_slug),
        [meta, form.categoria, form.sottocategoria, form.categoria_slug]
    );

    const handleSelectCompany = (aziendaId) => {
        const comp = companies.find((c) => String(c.id) === String(aziendaId));
        setForm((prev) => ({
            ...prev,
            azienda_id: aziendaId,
            azienda_nome: comp?.nome || (aziendaId ? prev.azienda_nome : ""),
            contatto_telefono: comp?.whatsapp || comp?.telefono || prev.contatto_telefono || "",
            email_contatto: comp?.email || prev.email_contatto || "",
            comune: (Array.isArray(comp?.zone) && comp.zone[0]) || prev.comune || "",
        }));
    };

    const handleCategoryChange = (v) => {
        const rootNode = resolveProductCategoryNode(meta, v);
        setForm((p) => ({
            ...p,
            categoria: v,
            sottocategoria: "",
            categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
        }));
    };

    const handleCascadeLevelSelect = (levelIdx, val) => {
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            setForm((p) => ({
                ...p,
                sottocategoria: parentNode?.sub_path || "",
                categoria_slug: parentNode?.slug || "",
            }));
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setForm((p) => ({
            ...p,
            sottocategoria: chosen.sub_path || chosen.nome,
            categoria_slug: chosen.slug,
        }));
    };

    const getUploadEndpoint = () =>
        form.sellerMode === "azienda" && form.azienda_id
            ? `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(form.azienda_id)}`
            : "/admin/mercatino/upload-foto";

    const handleAddImageUrl = async () => {
        const url = form.imageInputUrl.trim();
        if (!url) return;
        setPhotoBusy(true);
        try {
            const converted = await convertImageUrlToWebpFileOrPath(url, {
                kind: "photo",
                apiClient: api,
                uploadEndpoint: getUploadEndpoint(),
                headers: adminHeaders(),
            });
            const resolvedPath = converted.path || url;
            const entry = {
                id: `img-${Date.now()}`,
                path: resolvedPath,
                filename: converted.filename || "immagine.webp",
            };
            setForm((prev) => ({
                ...prev,
                foto: [...prev.foto, entry],
                immagine_url: prev.immagine_url || resolvedPath,
                imageInputUrl: "",
            }));
            if (converted.converted) {
                toast.success("Immagine da URL convertita automaticamente in WebP.");
            }
        } catch (err) {
            toast.error(err?.message || "Impossibile convertire l'URL immagine.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleUploadPhotos = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        setPhotoBusy(true);
        try {
            const uploadEndpoint = getUploadEndpoint();
            const uploaded = [];
            for (const f of files.slice(0, 6)) {
                const res = await uploadMediaFileToApi(api, f, {
                    endpoint: uploadEndpoint,
                    kind: "photo",
                    headers: adminHeaders(),
                });
                uploaded.push({
                    id: res.id || `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    path: res.path,
                    filename: res.filename,
                });
            }
            setForm((prev) => ({
                ...prev,
                foto: [...prev.foto, ...uploaded],
                immagine_url: prev.immagine_url || uploaded[0]?.path || "",
            }));
            toast.success(`${uploaded.length} ${uploaded.length === 1 ? "foto WebP caricata" : "foto WebP caricate"}.`);
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento della foto.");
        } finally {
            setPhotoBusy(false);
            e.target.value = "";
        }
    };

    const removePhotoAt = (idx) => {
        setForm((prev) => {
            const nextFoto = prev.foto.filter((_, i) => i !== idx);
            const removed = prev.foto[idx];
            const nextMain = prev.immagine_url === removed?.path ? nextFoto[0]?.path || "" : prev.immagine_url;
            return { ...prev, foto: nextFoto, immagine_url: nextMain };
        });
    };

    const handleCreateProduct = async (e) => {
        e.preventDefault();
        if (!form.titolo.trim()) {
            toast.error("Il titolo del prodotto è obbligatorio.");
            return;
        }
        if (isDuplicateTitle) {
            toast.error("Esiste già un articolo con questo titolo per l'azienda selezionata.");
            return;
        }
        const isNoleggio = form.tipo === "noleggio";
        const modalita = isNoleggio
            ? form.modalita_prezzo || "giorno"
            : form.modalita_prezzo === "chiedi_info" || Boolean(form.chiedi_info)
              ? "chiedi_info"
              : "fisso";
        const isChiediInfo = modalita === "chiedi_info" || Boolean(form.chiedi_info);
        const numPrezzo = form.prezzo !== "" && form.prezzo !== null ? Number(form.prezzo) : NaN;
        if (!isChiediInfo && (form.prezzo === "" || !Number.isFinite(numPrezzo) || numPrezzo < 0)) {
            toast.error("Inserisci un prezzo valido oppure seleziona Chiedi info.");
            return;
        }
        if (form.sellerMode === "azienda" && !form.azienda_id && !form.azienda_nome.trim()) {
            toast.error("Seleziona un'azienda esistente oppure scegli Venditore Privato.");
            return;
        }

        setSaving(true);
        try {
            const isPrivato = form.sellerMode === "privato";
            const finalFoto = [...form.foto];
            if (form.imageInputUrl.trim()) {
                const converted = await convertImageUrlToWebpFileOrPath(form.imageInputUrl.trim(), {
                    kind: "photo",
                    apiClient: api,
                    uploadEndpoint: getUploadEndpoint(),
                    headers: adminHeaders(),
                });
                finalFoto.push({
                    id: `img-${Date.now()}`,
                    path: converted.path || form.imageInputUrl.trim(),
                    filename: converted.filename || "immagine.webp",
                });
            }
            const mainImg = form.immagine_url.trim() || finalFoto[0]?.path || null;
            const phoneClean = form.contatto_telefono.trim();
            const emailClean = form.email_contatto.trim();

            const payload = {
                tipo: form.tipo,
                condizione:
                    form.tipo === "nuovo" ? "nuovo" : form.tipo === "usato" ? "usato" : null,
                titolo: form.titolo.trim(),
                modalita_prezzo: modalita,
                chiedi_info: isChiediInfo,
                prezzo: isChiediInfo ? null : numPrezzo,
                iva_inclusa: Boolean(form.iva_inclusa),
                unita_misura: isNoleggio ? (modalita === "ora" ? "ora" : "giorno") : "fisso",
                stato:
                    form.tipo === "nuovo"
                        ? "Nuovo"
                        : form.tipo === "usato"
                          ? form.stato || "Buono"
                          : null,
                cauzione:
                    isNoleggio && form.cauzione !== "" ? Number(form.cauzione) : null,
                categoria: form.categoria || "Edilizia",
                sottocategoria: form.sottocategoria || null,
                categoria_id: resolvedCategoryNode?.id ?? null,
                categoria_slug: String(form.categoria_slug || resolvedCategoryNode?.slug || "").trim() || null,
                categoria_path: resolvedCategoryNode?.path || null,
                comune: form.comune.trim(),
                zona: form.comune.trim(),
                descrizione: form.descrizione.trim(),
                immagine_url: mainImg,
                foto: finalFoto,
                venditore_privato: isPrivato,
                azienda_id: isPrivato ? "" : form.azienda_id,
                azienda_nome: form.azienda_nome.trim(),
                telefono_whatsapp: phoneClean,
                contatto_telefono: phoneClean,
                email_contatto: emailClean,
                attivo: Boolean(form.attivo),
                disponibile: Boolean(form.attivo),
                venduto: Boolean(form.venduto),
            };

            const { data } = await api.post("/admin/mercatino", payload, { headers: adminHeaders() });
            const created = data?.item || null;
            setLastSaved(created);
            toast.success("Nuovo prodotto salvato nel Marketplace.");

            const savedKey = normalizeCatalogDuplicateKey(form.titolo);
            if (savedKey) {
                setCompanyExistingTitleKeys((prev) => new Set([...prev, savedKey]));
            }

            // Mantiene l'azienda e la categoria selezionate per velocizzare inserimenti consecutivi
            setForm((prev) => ({
                ...prev,
                titolo: "",
                prezzo: "",
                iva_inclusa: false,
                cauzione: "",
                descrizione: "",
                immagine_url: "",
                foto: [],
                imageInputUrl: "",
                venduto: false,
            }));

            await Promise.all([loadRecentProducts(recentTipoFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSaving(false);
        }
    };

    const handleQuickFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const lower = file.name.toLowerCase();
            if (lower.endsWith(".json") || lower.endsWith(".ndjson")) setQuickFormat("json");
            else if (lower.endsWith(".csv")) setQuickFormat("csv");
            else setQuickFormat("auto");
            setQuickRaw(text);
            setQuickResult(null);
            toast.success(`File "${file.name}" pronto per l'importazione rapida.`);
        } catch {
            toast.error("Impossibile leggere il file selezionato.");
        } finally {
            e.target.value = "";
        }
    };

    const handleQuickImportSubmit = async (e) => {
        e.preventDefault();
        if (!quickRaw.trim()) {
            toast.error("Incolla i dati CSV/JSON o carica un file prima di importare.");
            return;
        }
        setQuickBusy(true);
        setQuickResult(null);
        try {
            let payloadToSend = quickRaw;
            let formatToSend = quickFormat;
            const trimmed = quickRaw.trim();
            if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
                try {
                    const parsed = JSON.parse(trimmed);
                    const arr = Array.isArray(parsed) ? parsed : [parsed];
                    const enriched = arr.map((row) => ({
                        tipo: row.tipo || form.tipo || "nuovo",
                        condizione: row.condizione || (form.tipo === "usato" ? "usato" : "nuovo"),
                        ...row,
                        categoria: row.categoria || form.categoria,
                        sottocategoria: row.sottocategoria ?? (form.sottocategoria || null),
                        categoria_id: row.categoria_id ?? resolvedCategoryNode?.id ?? null,
                        categoria_slug: row.categoria_slug ?? (form.categoria_slug || resolvedCategoryNode?.slug || null),
                        categoria_path: row.categoria_path ?? (resolvedCategoryNode?.path || null),
                        azienda_id:
                            row.azienda_id !== undefined
                                ? row.azienda_id
                                : form.sellerMode === "azienda"
                                  ? form.azienda_id || ""
                                  : "",
                        azienda_nome: row.azienda_nome || form.azienda_nome || "",
                        comune: row.comune || row.zona || form.comune || "",
                    }));
                    payloadToSend = JSON.stringify(enriched);
                    formatToSend = "json";
                } catch {
                    // lascia la validazione JSON all'endpoint
                }
            } else {
                // CSV/auto: esegui preview per normalizzare e arricchisci solo se l'utente ha scelto un'azienda/categoria
                const { data: prevData } = await api.post(
                    "/admin/preview",
                    { table: "mercatino", format: quickFormat, data: quickRaw },
                    { headers: adminHeaders() }
                );
                if (Array.isArray(prevData?.preview) && prevData.preview.length > 0 && prevData.total_detected <= 500) {
                    const enrichedRows = prevData.preview.map((row) => ({
                        ...row,
                        tipo: row.tipo || form.tipo || "nuovo",
                        condizione:
                            row.condizione ||
                            (row.tipo === "noleggio" ? null : row.tipo === "usato" ? "usato" : "nuovo"),
                        categoria: row.categoria || form.categoria,
                        sottocategoria: row.sottocategoria ?? (form.sottocategoria || null),
                        categoria_id: row.categoria_id ?? resolvedCategoryNode?.id ?? null,
                        categoria_slug: row.categoria_slug ?? (form.categoria_slug || resolvedCategoryNode?.slug || null),
                        categoria_path: row.categoria_path ?? (resolvedCategoryNode?.path || null),
                        azienda_id:
                            row.azienda_id ||
                            (form.sellerMode === "azienda" ? form.azienda_id || "" : ""),
                        azienda_nome: row.azienda_nome || form.azienda_nome || "",
                        comune: row.comune || row.zona || form.comune || "",
                    }));
                    payloadToSend = JSON.stringify(enrichedRows);
                    formatToSend = "json";
                }
            }

            const { data } = await api.post(
                "/admin/import",
                {
                    table: "mercatino",
                    format: formatToSend,
                    mode: "upsert",
                    data: payloadToSend,
                },
                { headers: adminHeaders() }
            );
            setQuickResult(data);
            toast.success(
                `Import rapido completato: ${data?.imported || 0} prodotti salvati (${data?.skipped || 0} saltati).`
            );
            await Promise.all([loadRecentProducts(recentTipoFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setQuickBusy(false);
        }
    };

    const resolvedDisplayPath =
        resolvedCategoryNode?.path ||
        (form.sottocategoria ? `${form.categoria} > ${form.sottocategoria}` : form.categoria);
    const resolvedDisplaySlug = String(form.categoria_slug || resolvedCategoryNode?.slug || "").trim();

    return (
        <div className="space-y-6" data-testid="admin-nuovo-panel">
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="font-display font-bold text-lg sm:text-xl text-white flex items-center gap-2">
                            <Plus className="h-5 w-5 text-brand" />
                            Nuovo Prodotto Marketplace &amp; Noleggio
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Inserisci manualmente o incolla una pagina/listino copiato da un sito web per estrarre titolo, 8 categorie, tariffa o Chiedi info e foto WebP.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl border border-white/10 bg-navy/70 p-1">
                            <button
                                type="button"
                                onClick={() => setEntryMode("manual")}
                                data-testid="admin-nuovo-mode-manual"
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    entryMode === "manual"
                                        ? "bg-brand text-white shadow"
                                        : "text-slate-300 hover:text-white"
                                }`}
                            >
                                Inserimento manuale
                            </button>
                            <button
                                type="button"
                                onClick={() => setEntryMode("smart")}
                                data-testid="admin-nuovo-mode-smart"
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    entryMode === "smart"
                                        ? "bg-brand text-white shadow"
                                        : "text-slate-300 hover:text-white"
                                }`}
                            >
                                <ClipboardPaste className="h-3.5 w-3.5" />
                                Incolla testo / pagina copiata
                            </button>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowQuickImport((v) => !v)}
                            data-testid="admin-nuovo-toggle-quick-import"
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs gap-1.5"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-brand" />
                            Import CSV / JSON
                            {showQuickImport ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </Button>
                    </div>
                </div>

                {/* Collegamento Azienda o Venditore Privato */}
                <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-slate-200 font-semibold flex items-center gap-1.5">
                            <Building2 className="h-4 w-4 text-brand" />
                            Azienda collegata (es. Rebellato Vasco S.r.l.)
                        </Label>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setForm((p) => ({ ...p, sellerMode: "azienda" }))}
                                className={`rounded-lg px-3 py-1 text-xs font-semibold border transition-colors ${
                                    form.sellerMode === "azienda"
                                        ? "bg-brand/20 border-brand text-brand"
                                        : "border-white/10 text-slate-400 hover:text-white"
                                }`}
                            >
                                Azienda esistente
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    setForm((p) => ({
                                        ...p,
                                        sellerMode: "privato",
                                        azienda_id: "",
                                    }))
                                }
                                className={`rounded-lg px-3 py-1 text-xs font-semibold border transition-colors ${
                                    form.sellerMode === "privato"
                                        ? "bg-brand/20 border-brand text-brand"
                                        : "border-white/10 text-slate-400 hover:text-white"
                                }`}
                            >
                                Venditore Privato
                            </button>
                        </div>
                    </div>

                    {form.sellerMode === "azienda" ? (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-slate-400 text-xs">Filtra aziende</Label>
                                <div className="relative">
                                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        value={companyFilter}
                                        onChange={(e) => setCompanyFilter(e.target.value)}
                                        placeholder="Cerca Rebellato…"
                                        data-testid="admin-nuovo-company-filter"
                                        className="pl-8 bg-navy/80 border-white/10 text-white text-xs"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-slate-400 text-xs">Seleziona azienda *</Label>
                                <Select
                                    value={form.azienda_id || "__none__"}
                                    onValueChange={(v) => handleSelectCompany(v === "__none__" ? "" : v)}
                                >
                                    <SelectTrigger
                                        data-testid="admin-nuovo-company-select"
                                        className="bg-navy/80 border-white/10 text-white text-xs"
                                    >
                                        <SelectValue placeholder="Seleziona un'azienda…" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                        <SelectItem value="__none__">— Nessuna / nome manuale —</SelectItem>
                                        {filteredCompanies.map((c) => (
                                            <SelectItem key={c.id} value={String(c.id)}>
                                                {c.nome} {c.zone?.[0] ? `(${c.zone[0]})` : ""}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-slate-400 text-xs">Nome azienda visualizzato</Label>
                                <Input
                                    value={form.azienda_nome}
                                    onChange={(e) => setForm((p) => ({ ...p, azienda_nome: e.target.value }))}
                                    placeholder="Es. Rebellato Vasco S.r.l."
                                    data-testid="admin-nuovo-company-name"
                                    className="bg-navy/80 border-white/10 text-white text-xs"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <Label className="text-slate-400 text-xs">Nome venditore privato</Label>
                            <Input
                                value={form.azienda_nome}
                                onChange={(e) => setForm((p) => ({ ...p, azienda_nome: e.target.value }))}
                                placeholder="Es. Marco Bianchi"
                                className="bg-navy/80 border-white/10 text-white text-xs"
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div className="space-y-1.5">
                            <Label className="text-slate-400 text-xs">Cellulare / WhatsApp contatti</Label>
                            <Input
                                value={form.contatto_telefono}
                                onChange={(e) => setForm((p) => ({ ...p, contatto_telefono: e.target.value }))}
                                placeholder="+39 333 1234567"
                                data-testid="admin-nuovo-input-whatsapp"
                                className="bg-navy/80 border-white/10 text-white text-xs"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-400 text-xs">Email contatti</Label>
                            <Input
                                type="email"
                                value={form.email_contatto}
                                onChange={(e) => setForm((p) => ({ ...p, email_contatto: e.target.value }))}
                                placeholder="info@azienda.it"
                                data-testid="admin-nuovo-input-email"
                                className="bg-navy/80 border-white/10 text-white text-xs"
                            />
                        </div>
                        {form.sellerMode === "azienda" && form.azienda_id && (
                            <div className="sm:col-span-2 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2 text-[11px] text-slate-200 flex items-center justify-between gap-2">
                                <span className="truncate">
                                    Collegato ad <strong className="text-white">{form.azienda_nome || "Azienda"}</strong>
                                </span>
                                <code className="text-brand font-mono shrink-0">
                                    azienda_id: {form.azienda_id}
                                </code>
                            </div>
                        )}
                    </div>
                </div>

                {entryMode === "smart" ? (
                    <SmartPageCatalogImporter
                        meta={meta}
                        adminHeaders={adminHeaders}
                        onUnauthorized={onUnauthorized}
                        sellerContext={{
                            sellerMode: form.sellerMode,
                            azienda_id: form.azienda_id,
                            azienda_nome: form.azienda_nome,
                            contatto_telefono: form.contatto_telefono,
                            email_contatto: form.email_contatto,
                            comune: form.comune,
                        }}
                        onSavedItems={async (items) => {
                            if (Array.isArray(items) && items[0]) setLastSaved(items[0]);
                            await Promise.all([loadRecentProducts(recentTipoFilter), onCountsChanged?.()]);
                        }}
                        onApplyToManualForm={(extracted) => {
                            setForm((prev) => ({
                                ...prev,
                                tipo: extracted.tipo || prev.tipo,
                                titolo: extracted.titolo || "",
                                descrizione: extracted.descrizione || "",
                                categoria: extracted.categoria || prev.categoria,
                                sottocategoria: extracted.sottocategoria || "",
                                categoria_slug: extracted.categoria_slug || "",
                                modalita_prezzo: extracted.modalita_prezzo || "giorno",
                                chiedi_info: Boolean(extracted.chiedi_info),
                                prezzo:
                                    extracted.prezzo !== null && extracted.prezzo !== undefined
                                        ? String(extracted.prezzo)
                                        : "",
                                iva_inclusa: Boolean(extracted.iva_inclusa),
                                unita_misura: extracted.unita_misura || "giorno",
                                stato: extracted.stato || prev.stato,
                                cauzione:
                                    extracted.cauzione !== null && extracted.cauzione !== undefined
                                        ? String(extracted.cauzione)
                                        : "",
                                comune: extracted.comune || prev.comune,
                                contatto_telefono: extracted.telefono_whatsapp || prev.contatto_telefono,
                                email_contatto: extracted.email_contatto || prev.email_contatto,
                                foto: Array.isArray(extracted.foto) ? extracted.foto : prev.foto,
                                immagine_url:
                                    extracted.immagine_url || extracted.foto?.[0]?.path || prev.immagine_url,
                            }));
                            setEntryMode("manual");
                            toast.success("Campi compilati nel modulo manuale: controlla e pubblica.");
                        }}
                    />
                ) : (
                    <form
                        onSubmit={handleCreateProduct}
                        className="space-y-5"
                        data-testid="admin-nuovo-product-form"
                    >
                        {/* Modalità prodotto */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 rounded-2xl bg-navy/70 border border-white/10">
                            {[
                                { key: "nuovo", label: "Marketplace Nuovo", icon: Package },
                                { key: "usato", label: "Vendita Usato", icon: Recycle },
                                { key: "noleggio", label: "Noleggio Mezzo / Attrezzo", icon: Truck },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    data-testid={`admin-nuovo-tipo-${opt.key}`}
                                    onClick={() =>
                                        setForm((p) => ({
                                            ...p,
                                            tipo: opt.key,
                                            modalita_prezzo: opt.key === "noleggio" ? "giorno" : "fisso",
                                            chiedi_info: false,
                                            unita_misura: opt.key === "noleggio" ? "giorno" : "fisso",
                                            stato:
                                                opt.key === "nuovo"
                                                    ? "Nuovo"
                                                    : opt.key === "usato"
                                                      ? p.stato === "Nuovo"
                                                          ? "Buono"
                                                          : p.stato || "Buono"
                                                      : p.stato,
                                        }))
                                    }
                                    className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs font-semibold transition-colors ${
                                        form.tipo === opt.key
                                            ? "bg-brand text-white shadow"
                                            : "text-slate-400 hover:text-white"
                                    }`}
                                >
                                    <opt.icon className="h-4 w-4" />
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                {/* Dati Prodotto + Cascata Categorie */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 md:col-span-2">
                        <Label className="text-slate-300">Titolo prodotto *</Label>
                        <Input
                            required
                            value={form.titolo}
                            onChange={(e) => setForm((p) => ({ ...p, titolo: e.target.value }))}
                            placeholder="Es. Betoniera silenziata / Miniescavatore 18 q.li"
                            data-testid="admin-nuovo-input-titolo"
                            className="bg-navy/80 border-white/10 text-white"
                        />
                        {isDuplicateTitle && (
                            <p className="mt-1 rounded-xl border border-brand/50 bg-brand/15 px-3 py-1.5 text-xs text-slate-100 flex items-center gap-2">
                                <AlertTriangle className="h-3.5 w-3.5 text-brand shrink-0" />
                                Articolo duplicato: esiste già un prodotto con questo titolo per l&apos;azienda selezionata.
                            </p>
                        )}
                    </div>

                    {form.tipo === "noleggio" ? (
                        <>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300">Modalità prezzo noleggio *</Label>
                                <Select
                                    value={form.modalita_prezzo || "giorno"}
                                    onValueChange={(v) =>
                                        setForm((p) => ({
                                            ...p,
                                            modalita_prezzo: v,
                                            chiedi_info: v === "chiedi_info",
                                            unita_misura: v === "ora" ? "ora" : "giorno",
                                        }))
                                    }
                                >
                                    <SelectTrigger data-testid="admin-nuovo-modalita-prezzo" className="bg-navy/80 border-white/10 text-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white">
                                        <SelectItem value="giorno">Prezzo al giorno</SelectItem>
                                        <SelectItem value="ora">Prezzo all&apos;ora</SelectItem>
                                        <SelectItem value="chiedi_info">Chiedi info (prezzo facoltativo)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300">
                                    {form.modalita_prezzo === "chiedi_info"
                                        ? "Prezzo (€ opzionale)"
                                        : form.modalita_prezzo === "ora"
                                          ? "Prezzo (€ / ora) *"
                                          : "Prezzo (€ / giorno) *"}
                                </Label>
                                <Input
                                    required={form.modalita_prezzo !== "chiedi_info"}
                                    disabled={form.modalita_prezzo === "chiedi_info"}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.modalita_prezzo === "chiedi_info" ? "" : form.prezzo}
                                    onChange={(e) => setForm((p) => ({ ...p, prezzo: e.target.value }))}
                                    placeholder={form.modalita_prezzo === "chiedi_info" ? "Chiedi info via WhatsApp / Email" : "Es. 120.00"}
                                    data-testid="admin-nuovo-input-prezzo"
                                    className="bg-navy/80 border-white/10 text-white disabled:opacity-60"
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300">Modalità prezzo *</Label>
                                <Select
                                    value={form.modalita_prezzo === "chiedi_info" || form.chiedi_info ? "chiedi_info" : "fisso"}
                                    onValueChange={(v) =>
                                        setForm((p) => ({
                                            ...p,
                                            modalita_prezzo: v,
                                            chiedi_info: v === "chiedi_info",
                                            unita_misura: "fisso",
                                        }))
                                    }
                                >
                                    <SelectTrigger data-testid="admin-nuovo-modalita-prezzo" className="bg-navy/80 border-white/10 text-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white">
                                        <SelectItem value="fisso">Prezzo fisso (€)</SelectItem>
                                        <SelectItem value="chiedi_info">Trattativa / Chiedi info (prezzo facoltativo)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-slate-300">
                                    {form.modalita_prezzo === "chiedi_info" || form.chiedi_info
                                        ? "Prezzo (€ opzionale)"
                                        : "Prezzo (€) *"}
                                </Label>
                                <Input
                                    required={form.modalita_prezzo !== "chiedi_info" && !form.chiedi_info}
                                    disabled={form.modalita_prezzo === "chiedi_info" || Boolean(form.chiedi_info)}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.modalita_prezzo === "chiedi_info" || form.chiedi_info ? "" : form.prezzo}
                                    onChange={(e) => setForm((p) => ({ ...p, prezzo: e.target.value }))}
                                    placeholder={
                                        form.modalita_prezzo === "chiedi_info" || form.chiedi_info
                                            ? "Trattativa / Chiedi info"
                                            : "Es. 249.00"
                                    }
                                    data-testid="admin-nuovo-input-prezzo"
                                    className="bg-navy/80 border-white/10 text-white disabled:opacity-60"
                                />
                            </div>
                        </>
                    )}

                    <div className="md:col-span-2">
                        <PrezzoIva
                            prezzo={form.prezzo}
                            ivaInclusa={Boolean(form.iva_inclusa)}
                            chiediInfo={form.modalita_prezzo === "chiedi_info" || Boolean(form.chiedi_info)}
                            onChangeIvaInclusa={(val) => setForm((p) => ({ ...p, iva_inclusa: val }))}
                            unitLabel={
                                form.tipo === "noleggio"
                                    ? form.modalita_prezzo === "ora"
                                        ? "ora"
                                        : "giorno"
                                    : ""
                            }
                            testIdPrefix="admin-nuovo-prezzo-iva"
                        />
                    </div>

                    {/* Categoria principale + livelli a cascata */}
                    <div className="space-y-1.5">
                        <Label className="text-slate-300">Categoria principale *</Label>
                        <Select value={form.categoria} onValueChange={handleCategoryChange}>
                            <SelectTrigger
                                data-testid="admin-nuovo-categoria"
                                className="bg-navy/80 border-white/10 text-white"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                {meta.categorie.map((c) => (
                                    <SelectItem key={c} value={c}>
                                        {c}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {cascade.isTreeRoot && cascade.levels[0] ? (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300">Sottocategoria</Label>
                            <Select
                                value={cascade.levels[0]?.selectedNode?.slug || LEVEL_NONE_VALUE}
                                onValueChange={(v) => handleCascadeLevelSelect(0, v)}
                            >
                                <SelectTrigger
                                    data-testid="admin-nuovo-sottocategoria"
                                    className="bg-navy/80 border-white/10 text-white"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                    <SelectItem value={LEVEL_NONE_VALUE}>Nessuna (solo {form.categoria})</SelectItem>
                                    {cascade.levels[0].options.map((opt) => (
                                        <SelectItem key={opt.slug} value={opt.slug}>
                                            {opt.nome}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ) : subcatsForSelected.length > 0 ? (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300">Sottocategoria</Label>
                            <Select
                                value={form.sottocategoria || LEVEL_NONE_VALUE}
                                onValueChange={(v) => {
                                    const nextSub = v === LEVEL_NONE_VALUE ? "" : v;
                                    const node = resolveProductCategoryNode(meta, form.categoria, nextSub);
                                    setForm((p) => ({
                                        ...p,
                                        sottocategoria: nextSub,
                                        categoria_slug: node?.slug || "",
                                    }));
                                }}
                            >
                                <SelectTrigger
                                    data-testid="admin-nuovo-sottocategoria"
                                    className="bg-navy/80 border-white/10 text-white"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                    <SelectItem value={LEVEL_NONE_VALUE}>Nessuna</SelectItem>
                                    {subcatsForSelected.map((sc) => (
                                        <SelectItem key={sc} value={sc}>
                                            {sc}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ) : null}

                    {cascade.isTreeRoot &&
                        cascade.levels.slice(1).map((lvl, sliceIdx) => {
                            const levelIdx = sliceIdx + 1;
                            const parentName = cascade.selectedNodes[levelIdx - 1]?.nome || form.categoria;
                            const labelText = lvl.depth === 3 ? "Tipologia prodotto" : "Dettaglio prodotto";
                            return (
                                <div key={lvl.depth} className="space-y-1.5">
                                    <Label className="text-slate-300">{labelText}</Label>
                                    <Select
                                        value={lvl.selectedNode?.slug || LEVEL_NONE_VALUE}
                                        onValueChange={(v) => handleCascadeLevelSelect(levelIdx, v)}
                                    >
                                        <SelectTrigger
                                            data-testid={`admin-nuovo-sottocategoria-level-${lvl.depth}`}
                                            className="bg-navy/80 border-white/10 text-white"
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                            <SelectItem value={LEVEL_NONE_VALUE}>Tutto in {parentName}</SelectItem>
                                            {lvl.options.map((opt) => (
                                                <SelectItem key={opt.slug} value={opt.slug}>
                                                    {opt.nome}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            );
                        })}

                    {/* Riepilogo metadati gerarchia salvati su Neon */}
                    <div
                        className="md:col-span-2 rounded-xl border border-white/10 bg-navy/60 px-3.5 py-2.5 text-xs flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-300"
                        data-testid="admin-nuovo-cascade-summary"
                    >
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                            <Layers className="h-3.5 w-3.5 text-brand" />
                            Percorso: <span className="text-brand">{resolvedDisplayPath}</span>
                        </span>
                        {resolvedDisplaySlug && (
                            <span>
                                categoria_slug: <code className="text-slate-200">{resolvedDisplaySlug}</code>
                            </span>
                        )}
                        {resolvedCategoryNode?.id !== undefined && resolvedCategoryNode?.id !== null && (
                            <span>
                                categoria_id: <code className="text-brand">{String(resolvedCategoryNode.id)}</code>
                            </span>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-slate-300">Comune / Città ritiro</Label>
                        <Input
                            value={form.comune}
                            onChange={(e) => setForm((p) => ({ ...p, comune: e.target.value }))}
                            placeholder="Es. Rossano Veneto / Milano"
                            className="bg-navy/80 border-white/10 text-white"
                        />
                    </div>

                    {form.tipo === "nuovo" ? (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300">Condizione prodotto</Label>
                            <div className="h-10 rounded-md border border-white/15 bg-white/5 px-3 flex items-center text-xs font-semibold text-slate-200">
                                Nuovo (Marketplace Nuovo)
                            </div>
                        </div>
                    ) : form.tipo === "usato" ? (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300">Condizioni usato</Label>
                            <Select value={form.stato || "Buono"} onValueChange={(v) => setForm((p) => ({ ...p, stato: v }))}>
                                <SelectTrigger className="bg-navy/80 border-white/10 text-white">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {meta.stati_usato
                                        .filter((st) => st !== "Nuovo")
                                        .map((st) => (
                                            <SelectItem key={st} value={st}>
                                                {st}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300">Cauzione richiesta (€)</Label>
                            <Input
                                type="number"
                                min="0"
                                step="1"
                                value={form.cauzione}
                                onChange={(e) => setForm((p) => ({ ...p, cauzione: e.target.value }))}
                                placeholder="Opzionale, es. 150"
                                className="bg-navy/80 border-white/10 text-white"
                            />
                        </div>
                    )}
                </div>

                {/* Foto Prodotto */}
                <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3">
                    <Label className="text-slate-200 font-semibold">Foto prodotto</Label>
                    <div className="flex flex-wrap items-center gap-2">
                        <Input
                            value={form.imageInputUrl}
                            onChange={(e) => setForm((p) => ({ ...p, imageInputUrl: e.target.value }))}
                            placeholder="Incolla URL immagine (https://…) e premi Aggiungi"
                            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] bg-navy/80 border-white/10 text-white text-xs"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleAddImageUrl}
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs"
                        >
                            Aggiungi URL
                        </Button>
                        <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleUploadPhotos}
                            className="hidden"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={photoBusy}
                            onClick={() => photoInputRef.current?.click()}
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 text-xs"
                        >
                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                            {photoBusy ? "Compressione…" : "Carica foto"}
                        </Button>
                    </div>

                    {form.foto.length > 0 && (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                            {form.foto.map((f, idx) => (
                                <div
                                    key={f.id || idx}
                                    className="relative group rounded-xl overflow-hidden border border-white/15 bg-navy-900/95 aspect-square p-1.5 flex items-center justify-center"
                                >
                                    <img src={resolveFotoPath(f.path)} alt="" className="max-h-full max-w-full object-contain" />
                                    <button
                                        type="button"
                                        onClick={() => removePhotoAt(idx)}
                                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-brand transition-colors"
                                        aria-label="Rimuovi foto"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label className="text-slate-300">Descrizione</Label>
                    <Textarea
                        rows={3}
                        value={form.descrizione}
                        onChange={(e) => setForm((p) => ({ ...p, descrizione: e.target.value }))}
                        placeholder="Caratteristiche tecniche, materiali, finiture, disponibilità ritiro o spedizione…"
                        className="bg-navy/80 border-white/10 text-white"
                    />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <div className="flex flex-wrap items-center gap-5">
                        <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.attivo}
                                onChange={(e) => setForm((p) => ({ ...p, attivo: e.target.checked }))}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            Attivo e visibile nel marketplace
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.venduto}
                                onChange={(e) => setForm((p) => ({ ...p, venduto: e.target.checked }))}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            Segna come venduto
                        </label>
                    </div>

                    <Button
                        type="submit"
                        disabled={saving || isDuplicateTitle}
                        data-testid="admin-nuovo-submit-button"
                        className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-2 shadow-lg shadow-orange-500/20 px-6 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? "Salvataggio…" : "Pubblica Nuovo Prodotto"}
                    </Button>
                </div>
                    </form>
                )}
            </div>

            {lastSaved && (
                <div
                    className="rounded-2xl border border-brand/30 bg-brand/10 p-4 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-3"
                    data-testid="admin-nuovo-last-saved"
                >
                    <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-white text-sm">
                                Prodotto &ldquo;{lastSaved.titolo}&rdquo; salvato con successo
                            </p>
                            <p className="mt-0.5 text-slate-300">
                                Percorso: {lastSaved.categoria_path || lastSaved.categoria} ·{" "}
                                {lastSaved.categoria_slug ? `slug: ${lastSaved.categoria_slug} · ` : ""}
                                {lastSaved.azienda_id
                                    ? `azienda_id: ${lastSaved.azienda_id} (${lastSaved.azienda_nome})`
                                    : lastSaved.azienda_nome || "Venditore privato"}
                            </p>
                        </div>
                    </div>
                    {onOpenMercatinoList && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onOpenMercatinoList}
                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/20 gap-1.5 text-xs"
                        >
                            Gestisci tutti i prodotti <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                    )}
                </div>
            )}

            {/* Import rapido CSV / JSON collegato ai selettori correnti */}
            {showQuickImport && (
                <form
                    onSubmit={handleQuickImportSubmit}
                    className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 space-y-4"
                    data-testid="admin-nuovo-quick-import-form"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
                                <FileSpreadsheet className="h-4 w-4 text-brand" />
                                Import rapido CSV / JSON (tabella mercatino)
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Le righe prive di <code>azienda_id</code> o <code>categoria_slug</code> ereditano automaticamente l&apos;azienda e la categoria selezionate sopra.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                ref={quickFileRef}
                                type="file"
                                accept=".csv,.json,.ndjson,.txt"
                                onChange={handleQuickFileSelect}
                                className="hidden"
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => quickFileRef.current?.click()}
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs gap-1.5"
                            >
                                <FileUp className="h-3.5 w-3.5 text-brand" /> Carica CSV/JSON
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setQuickFormat("csv");
                                    setQuickRaw(QUICK_CSV_SAMPLE);
                                    setQuickResult(null);
                                }}
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs gap-1.5"
                            >
                                <FileSpreadsheet className="h-3.5 w-3.5 text-brand" /> Esempio CSV (Edilizia / Noleggio)
                            </Button>
                        </div>
                    </div>

                    <Textarea
                        rows={6}
                        value={quickRaw}
                        onChange={(e) => setQuickRaw(e.target.value)}
                        placeholder="Incolla righe CSV o un array JSON di prodotti da inserire…"
                        data-testid="admin-nuovo-quick-import-textarea"
                        className="bg-navy/80 border-white/10 text-slate-100 font-mono text-xs"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">
                            Destinazione:{" "}
                            <strong className="text-white">
                                {form.sellerMode === "azienda" && form.azienda_id
                                    ? `${form.azienda_nome} (${form.azienda_id})`
                                    : "Come specificato nelle righe"}
                            </strong>
                        </span>
                        <Button
                            type="submit"
                            disabled={quickBusy || !quickRaw.trim()}
                            data-testid="admin-nuovo-quick-import-submit"
                            className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold gap-2 text-xs px-5"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {quickBusy ? "Importazione…" : "Importa Prodotti in Marketplace"}
                        </Button>
                    </div>

                    {quickResult && (
                        <div className="rounded-xl border border-brand/30 bg-brand/10 p-3 text-xs text-slate-200">
                            Importati <strong className="text-white">{quickResult.imported}</strong> prodotti su{" "}
                            <strong className="text-white">{quickResult.total}</strong> ({quickResult.skipped} saltati).
                        </div>
                    )}
                </form>
            )}

            {/* Elenco rapido ultimi prodotti pubblicati */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 overflow-hidden" data-testid="admin-nuovo-recent-list">
                <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="font-display font-bold text-base text-white">
                            Elenco rapido prodotti Marketplace ({recentTotal})
                        </h3>
                        <p className="text-xs text-slate-400">
                            Verifica immediata dei prodotti salvati su Neon con categoria gerarchica e azienda collegata.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={recentTipoFilter} onValueChange={setRecentTipoFilter}>
                            <SelectTrigger className="w-40 h-8 bg-navy/80 border-white/10 text-white text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutti i tipi</SelectItem>
                                <SelectItem value="nuovo">Solo Nuovo</SelectItem>
                                <SelectItem value="usato">Solo Usato</SelectItem>
                                <SelectItem value="noleggio">Solo Noleggio</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => loadRecentProducts(recentTipoFilter)}
                            className="text-xs text-slate-300 hover:text-white gap-1.5 h-8"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${recentLoading ? "animate-spin" : ""}`} /> Aggiorna
                        </Button>
                        {onOpenMercatinoList && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onOpenMercatinoList}
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs h-8 gap-1.5"
                            >
                                Apri gestione completa <ExternalLink className="h-3.5 w-3.5 text-brand" />
                            </Button>
                        )}
                    </div>
                </div>

                {recentLoading && recentItems.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">Caricamento elenco prodotti…</div>
                ) : recentItems.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                        Nessun prodotto presente per il filtro selezionato.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-white/10 bg-navy/40 text-[11px] uppercase tracking-wider text-slate-400">
                                    <th className="py-2.5 px-4 font-semibold">Prodotto</th>
                                    <th className="py-2.5 px-4 font-semibold">Categoria / Slug</th>
                                    <th className="py-2.5 px-4 font-semibold">Azienda</th>
                                    <th className="py-2.5 px-4 font-semibold">Prezzo</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {recentItems.map((item) => {
                                    const isNoleggio = item.tipo === "noleggio";
                                    const isNuovo =
                                        !isNoleggio &&
                                        (item.tipo === "nuovo" ||
                                            String(item.condizione || "").toLowerCase() === "nuovo" ||
                                            String(item.stato || "").toLowerCase() === "nuovo");
                                    const isPrivato = Boolean(item.venditore_privato) || !item.azienda_id;
                                    const comune = item.comune || item.zona;
                                    return (
                                        <tr key={item.id} className="hover:bg-white/[0.02]">
                                            <td className="py-3 px-4 min-w-[220px]">
                                                <div className="flex items-center gap-2.5">
                                                    <img
                                                        src={annuncioImg(item)}
                                                        alt={item.titolo}
                                                        loading="lazy"
                                                        className="h-10 w-12 shrink-0 rounded-lg object-contain bg-navy-900 p-0.5 border border-white/10"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-white truncate max-w-[240px]">
                                                            {item.titolo}
                                                        </p>
                                                        <div className="mt-0.5 flex items-center gap-1.5">
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                                    isNoleggio
                                                                        ? "bg-brand/20 text-brand"
                                                                        : "bg-white/10 text-slate-200"
                                                                }`}
                                                            >
                                                                {isNuovo ? "Nuovo" : !isNoleggio ? "Usato" : "Noleggio"}
                                                            </span>
                                                            {comune && (
                                                                <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400">
                                                                    <MapPin className="h-3 w-3 text-brand" /> {comune}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="text-slate-200 flex items-center gap-1">
                                                    <Tag className="h-3 w-3 text-brand shrink-0" />
                                                    <span>
                                                        {item.categoria_path ||
                                                            (item.sottocategoria
                                                                ? `${item.categoria} > ${item.sottocategoria}`
                                                                : item.categoria || "—")}
                                                    </span>
                                                </div>
                                                {item.categoria_slug && (
                                                    <code className="text-[10px] text-slate-400 block mt-0.5">
                                                        {item.categoria_slug}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                                                    {isPrivato ? (
                                                        <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                    ) : (
                                                        <Building2 className="h-3.5 w-3.5 text-brand shrink-0" />
                                                    )}
                                                    <span>{item.azienda_nome || (isPrivato ? "Privato" : "Azienda")}</span>
                                                </div>
                                                {item.azienda_id && (
                                                    <code className="text-[10px] text-slate-400 block mt-0.5">
                                                        ID: {item.azienda_id}
                                                    </code>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span className="font-display font-bold text-brand text-sm block">
                                                    {prezzoLabel(item)}
                                                </span>
                                                <PrezzoIvaLine
                                                    prezzo={item.prezzo}
                                                    ivaInclusa={Boolean(item.iva_inclusa)}
                                                    chiediInfo={Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info"}
                                                    unitLabel={item.tipo === "noleggio" ? (item.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
