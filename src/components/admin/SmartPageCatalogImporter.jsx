import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    CheckCircle2,
    ClipboardPaste,
    FileText,
    ImagePlus,
    Layers,
    Package,
    Plus,
    Recycle,
    Save,
    Sparkles,
    Trash2,
    Truck,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { convertImageUrlToWebpFileOrPath, uploadMediaFileToApi } from "@/lib/media";
import { PrezzoIva } from "@/components/PrezzoIva";
import { resolveFotoPath } from "@/components/AnnuncioCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    DEFAULT_ANNUNCI_META,
    getCascadeLevelsForCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";
import {
    normalizeCatalogDuplicateKey,
    parseCopiedCatalogText,
    SMART_PAGE_SAMPLE_TEXT,
} from "@/lib/smartCatalogParser";

const LEVEL_NONE_VALUE = "__none__";

function SmartExtractedCard({
    item,
    index,
    meta,
    aziendaId,
    adminHeaders,
    isDuplicateTitle,
    onChange,
    onRemove,
    onSaveSingle,
    onApplyToManualForm,
}) {
    const fileInputRef = useRef(null);
    const [urlInput, setUrlInput] = useState("");
    const [photoBusy, setPhotoBusy] = useState(false);

    const cascade = useMemo(
        () => getCascadeLevelsForCategory(meta, item.categoria, item.sottocategoria, item.categoria_slug),
        [meta, item.categoria, item.sottocategoria, item.categoria_slug]
    );
    const resolvedNode = useMemo(
        () => resolveProductCategoryNode(meta, item.categoria, item.sottocategoria, item.categoria_slug),
        [meta, item.categoria, item.sottocategoria, item.categoria_slug]
    );

    const isNoleggio = item.tipo === "noleggio";
    const isChiediInfo = Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info";
    const fotoList = Array.isArray(item.foto) ? item.foto : [];

    const handleTipoChange = (nextTipo) => {
        const nextIsNol = nextTipo === "noleggio";
        onChange(item.draftId, {
            tipo: nextTipo,
            condizione: nextTipo === "nuovo" ? "nuovo" : nextTipo === "usato" ? "usato" : null,
            stato: nextTipo === "nuovo" ? "Nuovo" : nextTipo === "usato" ? "Buono" : null,
            modalita_prezzo: isChiediInfo
                ? "chiedi_info"
                : nextIsNol
                  ? item.modalita_prezzo === "ora"
                      ? "ora"
                      : "giorno"
                  : "fisso",
            unita_misura: nextIsNol ? (item.modalita_prezzo === "ora" ? "ora" : "giorno") : "fisso",
            error: "",
        });
    };

    const handleRootCatChange = (nextCat) => {
        const rootNode = resolveProductCategoryNode(meta, nextCat);
        onChange(item.draftId, {
            categoria: nextCat,
            sottocategoria: "",
            categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
            categoria_path: rootNode?.path || nextCat,
            error: "",
        });
    };

    const handleCascadeSelect = (levelIdx, val) => {
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            onChange(item.draftId, {
                sottocategoria: parentNode?.sub_path || "",
                categoria_slug: parentNode?.slug || "",
                categoria_path: parentNode?.path || item.categoria,
            });
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        onChange(item.draftId, {
            sottocategoria: chosen.sub_path || chosen.nome,
            categoria_slug: chosen.slug,
            categoria_path: chosen.path,
        });
    };

    const handleFilesSelected = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (!files.length) return;
        const remaining = Math.max(0, 6 - fotoList.length);
        if (remaining <= 0) {
            toast.error("Massimo 6 foto per singolo articolo.");
            return;
        }
        setPhotoBusy(true);
        try {
            const uploadEndpoint = aziendaId
                ? `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(aziendaId)}`
                : "/admin/mercatino/upload-foto";
            const added = [];
            for (const f of files.slice(0, remaining)) {
                const uploaded = await uploadMediaFileToApi(api, f, {
                    endpoint: uploadEndpoint,
                    kind: "photo",
                    headers: adminHeaders?.(),
                });
                added.push({
                    id: uploaded.id || `webp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    path: uploaded.path,
                    filename: uploaded.filename,
                });
            }
            const nextFoto = [...fotoList, ...added];
            onChange(item.draftId, {
                foto: nextFoto,
                immagine_url: item.immagine_url || added[0]?.path || "",
                error: "",
            });
            toast.success(`${added.length} ${added.length === 1 ? "immagine WebP caricata" : "immagini WebP caricate"}.`);
        } catch (err) {
            toast.error(err?.message || "Errore nella conversione WebP dell'immagine.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleAddImageUrl = async () => {
        const clean = urlInput.trim();
        if (!clean) return;
        if (fotoList.length >= 6) {
            toast.error("Massimo 6 foto per singolo articolo.");
            return;
        }
        setPhotoBusy(true);
        try {
            const uploadEndpoint = aziendaId
                ? `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(aziendaId)}`
                : "/admin/mercatino/upload-foto";
            const conv = await convertImageUrlToWebpFileOrPath(clean, {
                kind: "photo",
                apiClient: api,
                uploadEndpoint,
                headers: adminHeaders?.(),
            });
            const entry = {
                id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                path: conv.path,
                filename: conv.filename,
            };
            const nextFoto = [...fotoList, entry];
            onChange(item.draftId, {
                foto: nextFoto,
                immagine_url: item.immagine_url || entry.path,
            });
            setUrlInput("");
            if (conv.converted) {
                toast.success("Immagine da URL convertita in WebP e salvata.");
            }
        } catch {
            toast.error("Impossibile aggiungere l'URL immagine.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const removePhotoAt = (picIdx) => {
        const removed = fotoList[picIdx];
        const nextFoto = fotoList.filter((_, i) => i !== picIdx);
        onChange(item.draftId, {
            foto: nextFoto,
            immagine_url: item.immagine_url === removed?.path ? nextFoto[0]?.path || "" : item.immagine_url,
        });
    };

    return (
        <div
            data-testid={`smart-import-card-${index}`}
            className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
                item.saved
                    ? "border-brand/50 bg-brand/10"
                    : item.error
                      ? "border-brand bg-navy-800/90"
                      : "border-white/10 bg-navy-800/80"
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-brand/20 border border-brand/40 px-2.5 py-0.5 text-[11px] font-bold text-brand">
                        Voce #{index + 1}
                    </span>
                    {item.saved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <CheckCircle2 className="h-3 w-3" /> Pubblicato
                        </span>
                    )}
                    <span className="text-xs font-semibold text-white truncate max-w-[260px]">
                        {item.titolo || "Senza titolo"}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {onApplyToManualForm && !item.saved && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onApplyToManualForm(item)}
                            data-testid={`smart-import-apply-form-${index}`}
                            className="h-8 rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs px-3"
                        >
                            Compila nel form
                        </Button>
                    )}
                    {!item.saved && (
                        <Button
                            type="button"
                            size="sm"
                            disabled={item.saving || isDuplicateTitle}
                            onClick={() => onSaveSingle(item)}
                            data-testid={`smart-import-save-item-${index}`}
                            className="h-8 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold gap-1.5 px-3 disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {item.saving ? "Salvataggio…" : "Salva / Pubblica"}
                        </Button>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onRemove(item.draftId)}
                        data-testid={`smart-import-remove-item-${index}`}
                        className="h-8 px-2.5 rounded-xl text-xs text-slate-300 hover:text-white hover:bg-white/10 gap-1"
                    >
                        <Trash2 className="h-3.5 w-3.5" /> Rimuovi
                    </Button>
                </div>
            </div>

            {isDuplicateTitle && !item.saved && (
                <div className="rounded-xl border border-brand/50 bg-brand/15 px-3 py-2 text-xs text-slate-100 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-brand shrink-0" />
                    <span>Titolo duplicato: esiste già un articolo uguale per questa azienda o nella lista. Modifica o rimuovi questa scheda.</span>
                </div>
            )}

            {item.error && (
                <div className="rounded-xl border border-brand/50 bg-brand/15 px-3 py-2 text-xs text-slate-100 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-brand shrink-0" />
                    <span>{item.error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4 space-y-1.5">
                    <Label className="text-xs text-slate-300">Tipo annuncio *</Label>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-navy/80 border border-white/10">
                        {[
                            { key: "noleggio", label: "Noleggio", icon: Truck },
                            { key: "nuovo", label: "Nuovo", icon: Package },
                            { key: "usato", label: "Usato", icon: Recycle },
                        ].map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                disabled={item.saved}
                                onClick={() => handleTipoChange(opt.key)}
                                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-1.5 text-[11px] font-semibold transition-colors ${
                                    item.tipo === opt.key
                                        ? "bg-brand text-white"
                                        : "text-slate-400 hover:text-white"
                                }`}
                            >
                                <opt.icon className="h-3 w-3" />
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="md:col-span-8 space-y-1.5">
                    <Label className="text-xs text-slate-300">Titolo / Nome mezzo o prodotto *</Label>
                    <Input
                        disabled={item.saved}
                        value={item.titolo}
                        onChange={(e) => onChange(item.draftId, { titolo: e.target.value, error: "" })}
                        data-testid={`smart-import-titolo-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">Modalità tariffa / prezzo</Label>
                    <Select
                        disabled={item.saved}
                        value={isChiediInfo ? "chiedi_info" : isNoleggio ? item.modalita_prezzo || "giorno" : "fisso"}
                        onValueChange={(v) =>
                            onChange(item.draftId, {
                                modalita_prezzo: v,
                                chiedi_info: v === "chiedi_info",
                                unita_misura: isNoleggio ? (v === "ora" ? "ora" : "giorno") : "fisso",
                                prezzo: v === "chiedi_info" ? "" : item.prezzo,
                                error: "",
                            })
                        }
                    >
                        <SelectTrigger data-testid={`smart-import-modalita-${index}`} className="bg-navy/80 border-white/10 text-white h-9 text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            {isNoleggio ? (
                                <>
                                    <SelectItem value="giorno">Prezzo al giorno</SelectItem>
                                    <SelectItem value="ora">Prezzo all&apos;ora</SelectItem>
                                    <SelectItem value="chiedi_info">Chiedi info (prezzo facoltativo)</SelectItem>
                                </>
                            ) : (
                                <>
                                    <SelectItem value="fisso">Prezzo fisso (€)</SelectItem>
                                    <SelectItem value="chiedi_info">Chiedi info / Trattativa</SelectItem>
                                </>
                            )}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                        {isChiediInfo
                            ? "Prezzo (Chiedi info attivo)"
                            : isNoleggio && item.modalita_prezzo === "ora"
                              ? "Prezzo (€ / ora)"
                              : isNoleggio
                                ? "Prezzo (€ / giorno)"
                                : "Prezzo (€)"}
                    </Label>
                    <Input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={item.saved || isChiediInfo}
                        value={isChiediInfo ? "" : item.prezzo}
                        onChange={(e) => onChange(item.draftId, { prezzo: e.target.value, error: "" })}
                        placeholder={isChiediInfo ? "Chiedi info via WhatsApp / Email" : "es. 120"}
                        data-testid={`smart-import-prezzo-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs disabled:opacity-60"
                    />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">Comune / Zona</Label>
                    <Input
                        disabled={item.saved}
                        value={item.comune || ""}
                        onChange={(e) => onChange(item.draftId, { comune: e.target.value })}
                        placeholder="es. Vicenza, Padova"
                        data-testid={`smart-import-comune-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            {!isChiediInfo && (
                <PrezzoIva
                    prezzo={item.prezzo}
                    ivaInclusa={Boolean(item.iva_inclusa)}
                    onChangeIvaInclusa={(val) => onChange(item.draftId, { iva_inclusa: val })}
                    unitLabel={isNoleggio ? (item.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                    disabled={item.saved}
                    compact
                />
            )}

            <div className="rounded-xl border border-white/10 bg-navy/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-brand" />
                        Macro-categoria &amp; Sottocategoria (8 ufficiali)
                    </Label>
                    {resolvedNode && (
                        <span className="text-[11px] text-brand font-mono truncate max-w-full">
                            {resolvedNode.path}
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                        <Label className="text-[11px] text-slate-400">Macro-categoria</Label>
                        <Select disabled={item.saved} value={item.categoria} onValueChange={handleRootCatChange}>
                            <SelectTrigger data-testid={`smart-import-cat-${index}`} className="bg-navy/80 border-white/10 text-white h-9 text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                {(meta?.categorie || DEFAULT_ANNUNCI_META.categorie).map((c) => (
                                    <SelectItem key={c} value={c}>
                                        {c}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {cascade.levels.map((level) => (
                        <div key={`smart-lvl-${item.draftId}-${level.levelIndex}`} className="space-y-1">
                            <Label className="text-[11px] text-slate-400">
                                {level.levelIndex === 0 ? "Sottocategoria" : `Livello ${level.depth}`}
                            </Label>
                            <Select
                                disabled={item.saved}
                                value={level.selectedNode?.slug || LEVEL_NONE_VALUE}
                                onValueChange={(v) => handleCascadeSelect(level.levelIndex, v)}
                            >
                                <SelectTrigger data-testid={`smart-import-sub-${index}-${level.levelIndex}`} className="bg-navy/80 border-white/10 text-white h-9 text-xs">
                                    <SelectValue placeholder="Seleziona…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                    <SelectItem value={LEVEL_NONE_VALUE}>Tutte / Generico</SelectItem>
                                    {level.options.map((opt) => (
                                        <SelectItem key={opt.slug} value={opt.slug}>
                                            {opt.nome}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">Cellulare / WhatsApp</Label>
                    <Input
                        disabled={item.saved}
                        value={item.telefono_whatsapp || ""}
                        onChange={(e) => onChange(item.draftId, { telefono_whatsapp: e.target.value })}
                        placeholder="Ereditato dall'azienda se omesso"
                        data-testid={`smart-import-whatsapp-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
                <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">Email contatti</Label>
                    <Input
                        type="email"
                        disabled={item.saved}
                        value={item.email_contatto || ""}
                        onChange={(e) => onChange(item.draftId, { email_contatto: e.target.value })}
                        placeholder="Ereditata dall'azienda se omessa"
                        data-testid={`smart-import-email-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <Label className="text-xs text-slate-300">Descrizione ripulita</Label>
                <Textarea
                    rows={3}
                    disabled={item.saved}
                    value={item.descrizione || ""}
                    onChange={(e) => onChange(item.draftId, { descrizione: e.target.value })}
                    data-testid={`smart-import-descrizione-${index}`}
                    className="bg-navy/80 border-white/10 text-white text-xs"
                />
            </div>

            {/* Immagini convertite automaticamente in WebP */}
            <div className="rounded-xl border border-white/10 bg-navy/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <ImagePlus className="h-3.5 w-3.5 text-brand" />
                        Immagini ottimizzate WebP ({fotoList.length}/6)
                    </Label>
                    <span className="text-[11px] text-slate-400">
                        Conversione automatica WebP per desktop, tablet e mobile
                    </span>
                </div>

                {!item.saved && (
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            multiple
                            onChange={handleFilesSelected}
                            className="hidden"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={photoBusy || fotoList.length >= 6}
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5"
                        >
                            <ImagePlus className="h-3.5 w-3.5" />
                            {photoBusy ? "Conversione WebP…" : "Carica foto (auto WebP)"}
                        </Button>
                        <div className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[190px] flex items-center gap-1.5">
                            <Input
                                value={urlInput}
                                onChange={(e) => setUrlInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleAddImageUrl();
                                    }
                                }}
                                placeholder="Oppure incolla URL immagine (https://…)"
                                className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={photoBusy || !urlInput.trim() || fotoList.length >= 6}
                                onClick={handleAddImageUrl}
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs shrink-0"
                            >
                                + URL
                            </Button>
                        </div>
                    </div>
                )}

                {fotoList.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {fotoList.map((f, picIdx) => (
                            <div
                                key={f.id || picIdx}
                                className="relative rounded-xl overflow-hidden border border-white/10 bg-navy-900/90 h-24 p-1.5 flex items-center justify-center"
                            >
                                <img
                                    src={resolveFotoPath(f.path)}
                                    alt={f.filename || `Foto ${picIdx + 1}`}
                                    className="max-h-full max-w-full object-contain"
                                />
                                {picIdx === 0 && (
                                    <span className="absolute top-1 left-1 rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">
                                        Principale
                                    </span>
                                )}
                                {!item.saved && (
                                    <button
                                        type="button"
                                        onClick={() => removePhotoAt(picIdx)}
                                        aria-label="Rimuovi foto"
                                        className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/75 hover:bg-brand text-white flex items-center justify-center"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function SmartPageCatalogImporter({
    meta = DEFAULT_ANNUNCI_META,
    adminHeaders,
    onUnauthorized,
    onSavedItems,
    onApplyToManualForm,
    sellerContext = {
        sellerMode: "azienda",
        azienda_id: "",
        azienda_nome: "",
        contatto_telefono: "",
        email_contatto: "",
        comune: "",
    },
}) {
    const [rawText, setRawText] = useState("");
    const [defaultTipo, setDefaultTipo] = useState("auto");
    const [extractedItems, setExtractedItems] = useState([]);
    const [parseStats, setParseStats] = useState(null);
    const [savingAll, setSavingAll] = useState(false);
    const [existingTitleKeys, setExistingTitleKeys] = useState(() => new Set());
    const [existingTitlesList, setExistingTitlesList] = useState([]);

    useEffect(() => {
        let cancelled = false;
        const azId = String(sellerContext?.azienda_id || "").trim();
        if (!azId || sellerContext?.sellerMode === "privato") {
            setExistingTitleKeys(new Set());
            setExistingTitlesList([]);
            return;
        }
        api.get(`/admin/mercatino?azienda_id=${encodeURIComponent(azId)}&limit=200`, {
            headers: adminHeaders?.(),
        })
            .then(({ data }) => {
                if (cancelled) return;
                const titles = Array.isArray(data?.items)
                    ? data.items.map((it) => String(it?.titolo || "").trim()).filter(Boolean)
                    : [];
                setExistingTitlesList(titles);
                setExistingTitleKeys(new Set(titles.map((t) => normalizeCatalogDuplicateKey(t)).filter(Boolean)));
            })
            .catch(() => {
                if (!cancelled) {
                    setExistingTitleKeys(new Set());
                    setExistingTitlesList([]);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [sellerContext?.azienda_id, sellerContext?.sellerMode, adminHeaders]);

    const duplicateDraftIdSet = useMemo(() => {
        const dupIds = new Set();
        const seenDraftKeys = new Set();
        for (const it of extractedItems) {
            if (it.saved) continue;
            const k = normalizeCatalogDuplicateKey(it.titolo);
            if (!k) continue;
            if (existingTitleKeys.has(k) || seenDraftKeys.has(k)) {
                dupIds.add(it.draftId);
            } else {
                seenDraftKeys.add(k);
            }
        }
        return dupIds;
    }, [extractedItems, existingTitleKeys]);

    const handleAnalyze = () => {
        if (!rawText.trim()) {
            toast.error("Incolla il testo o una pagina copiata prima di analizzare.");
            return;
        }
        const result = parseCopiedCatalogText(rawText, {
            defaultTipo,
            defaultZone: sellerContext?.comune || "",
            defaultWhatsapp: sellerContext?.contatto_telefono || "",
            defaultEmail: sellerContext?.email_contatto || "",
            existingTitles: existingTitlesList,
        });
        const dupCount = (result.duplicatesRemovedCount || 0) + (result.existingDuplicatesCount || 0);
        if (!result.items.length) {
            if (dupCount > 0) {
                toast.error(`Tutte le ${dupCount} voci trovate sono già presenti per questa azienda.`);
            } else {
                toast.error("Nessuna voce riconoscibile trovata nel testo incollato.");
            }
            return;
        }
        setExtractedItems(result.items);
        setParseStats({
            total: result.items.length,
            noiseRemovedCount: result.noiseRemovedCount,
            duplicateBlockedCount: dupCount,
        });
        toast.success(
            result.items.length === 1
                ? "1 scheda estratta e pronta in anteprima modificabile."
                : `${result.items.length} voci estratte in anteprima modificabile.`
        );
    };

    const handleItemChange = (draftId, patch) => {
        setExtractedItems((prev) =>
            prev.map((it) => (it.draftId === draftId ? { ...it, ...patch } : it))
        );
    };

    const handleRemoveItem = (draftId) => {
        setExtractedItems((prev) => prev.filter((it) => it.draftId !== draftId));
    };

    const buildPayloadForItem = (item) => {
        const isPrivato = sellerContext?.sellerMode === "privato";
        const isNoleggio = item.tipo === "noleggio";
        const isChiediInfo = Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info";
        const hasNumericPrice = item.prezzo !== "" && item.prezzo !== null && item.prezzo !== undefined;
        const numPrezzo = hasNumericPrice ? Number(item.prezzo) : NaN;

        if (!String(item.titolo || "").trim()) {
            return { error: "Il titolo del prodotto è obbligatorio." };
        }
        if (duplicateDraftIdSet.has(item.draftId)) {
            return { error: "Articolo duplicato: esiste già per questa azienda o nella lista di importazione." };
        }
        if (!isChiediInfo && (!hasNumericPrice || !Number.isFinite(numPrezzo) || numPrezzo < 0)) {
            return { error: "Inserisci un prezzo valido oppure seleziona Chiedi info." };
        }
        if (!isPrivato && !sellerContext?.azienda_id && !String(sellerContext?.azienda_nome || "").trim()) {
            return { error: "Seleziona prima un'azienda collegata sopra oppure imposta Venditore privato." };
        }

        const resolvedNode = resolveProductCategoryNode(
            meta,
            item.categoria || (isNoleggio ? "Edilizia" : "Vendita & Usato"),
            item.sottocategoria || "",
            item.categoria_slug || ""
        );
        const fotoList = Array.isArray(item.foto) ? item.foto : [];
        const mainImg = String(item.immagine_url || "").trim() || fotoList[0]?.path || null;
        const phoneClean = String(item.telefono_whatsapp || sellerContext?.contatto_telefono || "").trim();
        const emailClean = String(item.email_contatto || sellerContext?.email_contatto || "").trim().toLowerCase();
        const comuneClean = String(item.comune || sellerContext?.comune || "").trim();

        return {
            payload: {
                tipo: item.tipo,
                condizione: item.tipo === "nuovo" ? "nuovo" : item.tipo === "usato" ? "usato" : null,
                titolo: String(item.titolo).trim(),
                modalita_prezzo: isChiediInfo
                    ? "chiedi_info"
                    : isNoleggio
                      ? item.modalita_prezzo === "ora"
                          ? "ora"
                          : "giorno"
                      : "fisso",
                chiedi_info: isChiediInfo,
                prezzo: isChiediInfo ? null : numPrezzo,
                iva_inclusa: Boolean(item.iva_inclusa),
                unita_misura: isNoleggio ? (item.modalita_prezzo === "ora" ? "ora" : "giorno") : "fisso",
                stato: item.tipo === "nuovo" ? "Nuovo" : item.tipo === "usato" ? item.stato || "Buono" : null,
                cauzione: isNoleggio && item.cauzione !== "" ? Number(item.cauzione) : null,
                categoria: resolvedNode?.root_nome || item.categoria || "Edilizia",
                sottocategoria: resolvedNode?.sub_path || item.sottocategoria || null,
                categoria_id: resolvedNode?.id ?? null,
                categoria_slug: String(item.categoria_slug || resolvedNode?.slug || "").trim() || null,
                categoria_path: resolvedNode?.path || item.categoria_path || null,
                comune: comuneClean,
                zona: comuneClean,
                descrizione: String(item.descrizione || "").trim(),
                immagine_url: mainImg,
                foto: fotoList,
                venditore_privato: isPrivato,
                azienda_id: isPrivato ? "" : sellerContext?.azienda_id || "",
                azienda_nome: String(sellerContext?.azienda_nome || "").trim(),
                telefono_whatsapp: phoneClean,
                contatto_telefono: phoneClean,
                email_contatto: emailClean,
                attivo: true,
                disponibile: true,
                venduto: false,
            },
        };
    };

    const handleSaveSingle = async (item) => {
        const built = buildPayloadForItem(item);
        if (built.error) {
            handleItemChange(item.draftId, { error: built.error });
            toast.error(built.error);
            return;
        }
        handleItemChange(item.draftId, { saving: true, error: "" });
        try {
            const { data } = await api.post("/admin/mercatino", built.payload, { headers: adminHeaders() });
            handleItemChange(item.draftId, { saving: false, saved: true, error: "" });
            toast.success(`"${item.titolo}" pubblicato su Neon.`);
            await onSavedItems?.(data?.item ? [data.item] : []);
        } catch (err) {
            const msg = formatApiError(err);
            handleItemChange(item.draftId, { saving: false, error: msg });
            toast.error(msg);
            await onUnauthorized?.(err);
        }
    };

    const unsavedItems = extractedItems.filter((it) => !it.saved);

    const handleSaveAll = async () => {
        if (unsavedItems.length === 0) return;
        const prepared = [];
        let hasError = false;
        for (const item of unsavedItems) {
            const built = buildPayloadForItem(item);
            if (built.error) {
                handleItemChange(item.draftId, { error: built.error });
                hasError = true;
            } else {
                prepared.push({ item, payload: built.payload });
            }
        }
        if (hasError) {
            toast.error("Controlla i campi evidenziati prima di salvare tutte le voci.");
            return;
        }

        setSavingAll(true);
        const savedRecords = [];
        let failedCount = 0;
        for (const entry of prepared) {
            handleItemChange(entry.item.draftId, { saving: true, error: "" });
            try {
                const { data } = await api.post("/admin/mercatino", entry.payload, { headers: adminHeaders() });
                handleItemChange(entry.item.draftId, { saving: false, saved: true, error: "" });
                if (data?.item) savedRecords.push(data.item);
            } catch (err) {
                failedCount++;
                const msg = formatApiError(err);
                handleItemChange(entry.item.draftId, { saving: false, error: msg });
                await onUnauthorized?.(err);
            }
        }
        setSavingAll(false);
        if (savedRecords.length > 0) {
            toast.success(
                `${savedRecords.length} ${savedRecords.length === 1 ? "voce pubblicata" : "voci pubblicate"} su Neon.`
            );
            await onSavedItems?.(savedRecords);
        }
        if (failedCount > 0) {
            toast.error(`${failedCount} ${failedCount === 1 ? "voce non salvata" : "voci non salvate"}: controlla gli avvisi.`);
        }
    };

    return (
        <div
            className="rounded-3xl border border-brand/30 bg-navy-700/70 p-6 sm:p-8 space-y-5"
            data-testid="smart-page-importer"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="font-display font-bold text-lg sm:text-xl text-white flex items-center gap-2">
                        <ClipboardPaste className="h-5 w-5 text-brand" />
                        Incolla testo / pagina copiata
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                        Copia il testo da una scheda prodotto o da un listino/catalogo web: estrazione automatica di titolo, descrizione, 8 macro-categorie, tariffa giorno/ora o Chiedi info e contatti aziendali.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={defaultTipo} onValueChange={setDefaultTipo}>
                        <SelectTrigger data-testid="smart-import-default-tipo" className="w-44 h-9 bg-navy/80 border-white/10 text-white text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            <SelectItem value="auto">Tipo: Auto-rileva</SelectItem>
                            <SelectItem value="noleggio">Predefinito: Noleggio</SelectItem>
                            <SelectItem value="nuovo">Predefinito: Nuovo</SelectItem>
                            <SelectItem value="usato">Predefinito: Usato</SelectItem>
                        </SelectContent>
                    </Select>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                            setRawText(SMART_PAGE_SAMPLE_TEXT);
                            setExtractedItems([]);
                            setParseStats(null);
                        }}
                        data-testid="smart-import-sample-button"
                        className="h-9 rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs gap-1.5"
                    >
                        <FileText className="h-3.5 w-3.5 text-brand" /> Esempio catalogo
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="smart-page-textarea" className="text-xs text-slate-300">
                    Testo copiato da pagina prodotto o catalogo (separa più schede con riga vuota o ---)
                </Label>
                <Textarea
                    id="smart-page-textarea"
                    rows={8}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Incolla qui l'intera pagina copiata da un sito/listino (titolo, caratteristiche, prezzo €/giorno o €/ora, contatti)…"
                    data-testid="smart-import-textarea"
                    className="bg-navy/80 border-white/10 text-slate-100 text-xs leading-relaxed"
                />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                    {sellerContext?.sellerMode === "privato" ? (
                        <span>Destinazione: <strong className="text-white">Venditore privato</strong></span>
                    ) : sellerContext?.azienda_id || sellerContext?.azienda_nome ? (
                        <span>
                            Azienda collegata: <strong className="text-white">{sellerContext.azienda_nome || sellerContext.azienda_id}</strong>
                        </span>
                    ) : (
                        <span className="text-brand">Seleziona un&apos;azienda sopra per ereditare automaticamente contatti e zona.</span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {rawText && (
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setRawText("");
                                setExtractedItems([]);
                                setParseStats(null);
                            }}
                            className="h-9 rounded-xl text-slate-300 hover:text-white text-xs"
                        >
                            Pulisci
                        </Button>
                    )}
                    <Button
                        type="button"
                        onClick={handleAnalyze}
                        disabled={!rawText.trim()}
                        data-testid="smart-import-analyze-button"
                        className="h-9 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-xs gap-1.5 px-4 shadow-lg shadow-brand/20"
                    >
                        <Sparkles className="h-3.5 w-3.5" /> Analizza e compila campi
                    </Button>
                </div>
            </div>

            {extractedItems.length > 0 && (
                <div className="pt-4 border-t border-white/10 space-y-4" data-testid="smart-import-preview-list">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="font-display font-bold text-base text-white">
                                Anteprima modificabile ({extractedItems.length}{" "}
                                {extractedItems.length === 1 ? "voce estratta" : "voci estratte"})
                            </h3>
                            {(parseStats?.noiseRemovedCount > 0 || parseStats?.duplicateBlockedCount > 0) && (
                                <p className="text-[11px] text-slate-400">
                                    {parseStats.noiseRemovedCount > 0
                                        ? `Rimosse automaticamente ${parseStats.noiseRemovedCount} righe superflue (contatori, numeri isolati, menu o footer). `
                                        : ""}
                                    {parseStats.duplicateBlockedCount > 0
                                        ? `Bloccati ${parseStats.duplicateBlockedCount} duplicati già presenti.`
                                        : ""}
                                </p>
                            )}
                        </div>

                        {unsavedItems.length > 0 && (
                            <Button
                                type="button"
                                disabled={savingAll}
                                onClick={handleSaveAll}
                                data-testid="smart-import-save-all-button"
                                className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold text-xs gap-1.5 px-5 shadow-lg shadow-orange-500/20"
                            >
                                <Plus className="h-4 w-4" />
                                {savingAll
                                    ? "Pubblicazione…"
                                    : unsavedItems.length === 1
                                      ? "Salva / Pubblica"
                                      : `Salva tutti (${unsavedItems.length})`}
                            </Button>
                        )}
                    </div>

                    <div className="space-y-4">
                        {extractedItems.map((item, idx) => (
                            <SmartExtractedCard
                                key={item.draftId}
                                item={item}
                                index={idx}
                                meta={meta}
                                aziendaId={sellerContext?.azienda_id || ""}
                                adminHeaders={adminHeaders}
                                isDuplicateTitle={duplicateDraftIdSet.has(item.draftId)}
                                onChange={handleItemChange}
                                onRemove={handleRemoveItem}
                                onSaveSingle={handleSaveSingle}
                                onApplyToManualForm={
                                    extractedItems.length === 1 ? onApplyToManualForm : undefined
                                }
                            />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
