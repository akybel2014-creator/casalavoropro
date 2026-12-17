import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    ImagePlus,
    Layers,
    MapPin,
    Package,
    PauseCircle,
    PlayCircle,
    Plus,
    Trash2,
    X,
} from "lucide-react";
import { annuncioImg, prezzoLabel } from "@/components/AnnuncioCard";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { convertImageUrlToWebP, prepareWorkPhotoFile } from "@/lib/img";
import { normalizeCatalogDuplicateKey } from "@/lib/smartCatalogParser";
import {
    DEFAULT_ANNUNCI_META,
    getCascadeLevelsForCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const LEVEL_NONE_VALUE = "__none__";
const DEFAULT_PRODOTTO_CATEGORY = "Edilizia";
const DEFAULT_PRODOTTO_SUBCATEGORY = "Betoniere e impastatrici";

export function createEmptyProdottoDraft(defaultZone = "", defaultWhatsapp = "", defaultEmail = "") {
    const defaultNode = resolveProductCategoryNode(
        DEFAULT_ANNUNCI_META,
        DEFAULT_PRODOTTO_CATEGORY,
        DEFAULT_PRODOTTO_SUBCATEGORY
    );
    const rootCat = defaultNode?.root_nome || DEFAULT_ANNUNCI_META.categorie[0] || DEFAULT_PRODOTTO_CATEGORY;
    const subPath = defaultNode?.sub_path || "";
    const slug = defaultNode?.slug || "";

    return {
        draftId: `prod-draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tipo: "nuovo",
        condizione: "nuovo",
        stato: "Nuovo",
        titolo: "",
        categoria: rootCat,
        sottocategoria: subPath,
        categoria_slug: slug,
        modalita_prezzo: "fisso",
        chiedi_info: false,
        prezzo: "",
        iva_inclusa: false,
        comune: String(defaultZone || "").trim(),
        telefono_whatsapp: String(defaultWhatsapp || "").trim(),
        email_contatto: String(defaultEmail || "").trim(),
        descrizione: "",
        pendingFiles: [],
        urlPhotos: [],
        urlInput: "",
        error: "",
    };
}

export function revokeProdottoDraftPreviews(drafts) {
    if (!Array.isArray(drafts)) return;
    for (const d of drafts) {
        if (!Array.isArray(d?.pendingFiles)) continue;
        for (const f of d.pendingFiles) {
            if (f?.preview && typeof f.preview === "string" && f.preview.startsWith("blob:")) {
                try {
                    URL.revokeObjectURL(f.preview);
                } catch {}
            }
        }
    }
}

function formatByteSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ProdottoDraftCard({
    draft,
    index,
    meta,
    isDuplicateTitle = false,
    onChange,
    onRemove,
}) {
    const fileInputRef = useRef(null);
    const [photoBusy, setPhotoBusy] = useState(false);

    const cascade = getCascadeLevelsForCategory(
        meta,
        draft.categoria,
        draft.sottocategoria,
        draft.categoria_slug
    );
    const resolvedNode = resolveProductCategoryNode(
        meta,
        draft.categoria,
        draft.sottocategoria,
        draft.categoria_slug
    );

    const isChiediInfo = draft.modalita_prezzo === "chiedi_info" || Boolean(draft.chiedi_info);
    const totalPhotos = (draft.pendingFiles?.length || 0) + (draft.urlPhotos?.length || 0);
    const statiUsato = (meta?.stati_usato || DEFAULT_ANNUNCI_META.stati_usato).filter((st) => st !== "Nuovo");

    const handleTipoChange = (nextTipo) => {
        onChange(draft.draftId, {
            tipo: nextTipo,
            condizione: nextTipo,
            stato: nextTipo === "nuovo" ? "Nuovo" : draft.stato === "Nuovo" || !draft.stato ? "Buono" : draft.stato,
            error: "",
        });
    };

    const handleCategoryChange = (nextCat) => {
        const rootNode = resolveProductCategoryNode(meta, nextCat);
        onChange(draft.draftId, {
            categoria: nextCat,
            sottocategoria: "",
            categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
            error: "",
        });
    };

    const handleCascadeSelect = (levelIdx, val) => {
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            onChange(draft.draftId, {
                sottocategoria: parentNode?.sub_path || "",
                categoria_slug: parentNode?.slug || "",
            });
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        onChange(draft.draftId, {
            sottocategoria: chosen.sub_path || chosen.nome,
            categoria_slug: chosen.slug,
        });
    };

    const handleModalitaChange = (nextMode) => {
        onChange(draft.draftId, {
            modalita_prezzo: nextMode,
            chiedi_info: nextMode === "chiedi_info",
            prezzo: nextMode === "chiedi_info" ? "" : draft.prezzo,
            error: "",
        });
    };

    const handleFilesSelected = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (!files.length) return;
        const remaining = Math.max(0, 10 - totalPhotos);
        if (remaining <= 0) {
            toast.error("Massimo 10 foto per singolo prodotto.");
            return;
        }
        setPhotoBusy(true);
        try {
            const preparedList = [];
            for (const file of files.slice(0, remaining)) {
                const prepared = await prepareWorkPhotoFile(file, {
                    kind: "photo",
                    maxWidth: 800,
                    maxHeight: 800,
                    quality: 0.7,
                });
                const preview = URL.createObjectURL(prepared.file);
                preparedList.push({
                    id: `prod-file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    file: prepared.file,
                    preview,
                    name: prepared.name,
                    size: prepared.size,
                    mime: prepared.mime,
                });
            }
            onChange(draft.draftId, {
                pendingFiles: [...(draft.pendingFiles || []), ...preparedList],
                error: "",
            });
            toast.success(
                `${preparedList.length} ${preparedList.length === 1 ? "foto WebP pronta" : "foto WebP pronte"} per il prodotto.`
            );
        } catch (err) {
            toast.error(err?.message || "Errore durante l'ottimizzazione delle foto.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleAddPhotoUrl = async () => {
        const clean = String(draft.urlInput || "").trim();
        if (!clean) return;
        if (!/^(https?:\/\/|\/api\/files\/)/i.test(clean)) {
            toast.error("Inserisci un URL valido (es. https://… oppure /api/files/…).");
            return;
        }
        if (totalPhotos >= 10) {
            toast.error("Massimo 10 foto per singolo prodotto.");
            return;
        }
        if ((draft.urlPhotos || []).some((u) => u.path === clean)) {
            onChange(draft.draftId, { urlInput: "" });
            return;
        }
        setPhotoBusy(true);
        try {
            const converted = clean.startsWith("/api/files/")
                ? { path: clean, filename: clean.split("/").pop()?.split("?")[0] || `foto-${totalPhotos + 1}.webp`, converted: false }
                : await convertImageUrlToWebP(clean, { kind: "photo", maxWidth: 800, maxHeight: 800, quality: 0.7 });
            onChange(draft.draftId, {
                urlPhotos: [
                    ...(draft.urlPhotos || []),
                    {
                        id: `prod-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        path: converted.path || clean,
                        filename: converted.filename || `foto-${totalPhotos + 1}.webp`,
                    },
                ],
                urlInput: "",
                error: "",
            });
            if (converted.converted) {
                toast.success("Immagine da URL convertita automaticamente in WebP.");
            }
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleRemovePendingFile = (fileId) => {
        const target = (draft.pendingFiles || []).find((f) => f.id === fileId);
        if (target?.preview?.startsWith("blob:")) {
            try {
                URL.revokeObjectURL(target.preview);
            } catch {}
        }
        onChange(draft.draftId, {
            pendingFiles: (draft.pendingFiles || []).filter((f) => f.id !== fileId),
        });
    };

    const handleRemoveUrlPhoto = (urlId) => {
        onChange(draft.draftId, {
            urlPhotos: (draft.urlPhotos || []).filter((u) => u.id !== urlId),
        });
    };

    const previewItems = [
        ...(draft.pendingFiles || []).map((pf) => ({
            kind: "file",
            id: pf.id,
            src: pf.preview,
            label: pf.name,
            badge: formatByteSize(pf.size),
        })),
        ...(draft.urlPhotos || []).map((uf) => ({
            kind: "url",
            id: uf.id,
            src: uf.path,
            label: uf.filename || "URL",
            badge: uf.path?.startsWith("data:image/webp") ? "WebP" : "URL",
        })),
    ];

    return (
        <div
            className="rounded-2xl border border-white/10 bg-navy/70 p-4 space-y-3"
            data-testid={`admin-azienda-prodotti-draft-${index}`}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-brand/20 text-brand text-xs font-bold">
                        {index + 1}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-white">
                        {draft.titolo.trim() || `Nuovo prodotto in vendita #${index + 1}`}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => onRemove(draft.draftId)}
                    data-testid={`admin-azienda-prodotti-remove-${index}`}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                >
                    <Trash2 className="h-3.5 w-3.5 text-brand" /> Rimuovi
                </button>
            </div>

            {draft.error && (
                <div className="rounded-xl border border-brand/50 bg-brand/15 px-3 py-2 text-xs text-slate-100 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                    <span>{draft.error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-slate-300 text-xs">Nome prodotto / attrezzatura *</Label>
                    <Input
                        value={draft.titolo}
                        onChange={(e) => onChange(draft.draftId, { titolo: e.target.value, error: "" })}
                        placeholder="Es. Betoniera silenziata 140L / Laser rotativo autolivellante"
                        data-testid={`admin-azienda-prodotti-titolo-${index}`}
                        className="bg-navy-800 border-white/10 text-white text-xs"
                    />
                    {isDuplicateTitle && (
                        <p className="rounded-lg border border-brand/40 bg-brand/15 px-2.5 py-1 text-[11px] text-slate-100 flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 text-brand shrink-0" />
                            Prodotto già presente per questa azienda.
                        </p>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Condizione *</Label>
                    <Select value={draft.tipo || "nuovo"} onValueChange={handleTipoChange}>
                        <SelectTrigger
                            data-testid={`admin-azienda-prodotti-tipo-${index}`}
                            className="bg-navy-800 border-white/10 text-white text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            <SelectItem value="nuovo">Nuovo</SelectItem>
                            <SelectItem value="usato">Usato</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {draft.tipo === "usato" ? (
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Stato usato</Label>
                        <Select
                            value={draft.stato || "Buono"}
                            onValueChange={(v) => onChange(draft.draftId, { stato: v })}
                        >
                            <SelectTrigger className="bg-navy-800 border-white/10 text-white text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                {statiUsato.map((st) => (
                                    <SelectItem key={st} value={st}>
                                        {st}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                ) : (
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Stato annuncio</Label>
                        <div className="h-9 rounded-md border border-white/10 bg-navy-800/70 px-3 flex items-center text-xs font-medium text-slate-300">
                            Prodotto nuovo · Marketplace
                        </div>
                    </div>
                )}

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Macro-categoria *</Label>
                    <Select value={draft.categoria} onValueChange={handleCategoryChange}>
                        <SelectTrigger
                            data-testid={`admin-azienda-prodotti-categoria-${index}`}
                            className="bg-navy-800 border-white/10 text-white text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                            {(meta?.categorie || DEFAULT_ANNUNCI_META.categorie).map((cat) => (
                                <SelectItem key={cat} value={cat}>
                                    {cat}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {cascade.levels.map((lvl, levelIdx) => {
                    const parentName =
                        levelIdx === 0 ? draft.categoria : cascade.selectedNodes[levelIdx - 1]?.nome || draft.categoria;
                    return (
                        <div key={lvl.depth} className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">
                                {lvl.depth === 2 ? "Sottocategoria" : lvl.depth === 3 ? "Tipologia" : "Dettaglio"}
                            </Label>
                            <Select
                                value={lvl.selectedNode?.slug || LEVEL_NONE_VALUE}
                                onValueChange={(v) => handleCascadeSelect(levelIdx, v)}
                            >
                                <SelectTrigger
                                    data-testid={`admin-azienda-prodotti-sottocategoria-${index}-${lvl.depth}`}
                                    className="bg-navy-800 border-white/10 text-white text-xs"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                    <SelectItem value={LEVEL_NONE_VALUE}>
                                        {levelIdx === 0 ? "Nessuna sottocategoria" : `Tutto in ${parentName}`}
                                    </SelectItem>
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

                {resolvedNode && (
                    <div className="md:col-span-2 rounded-xl border border-brand/25 bg-brand/5 px-3 py-1.5 text-[11px] text-slate-300 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate">
                            <Layers className="h-3.5 w-3.5 text-brand shrink-0" />
                            <span>
                                Percorso: <strong className="text-white">{resolvedNode.path}</strong>
                            </span>
                        </span>
                        <code className="text-[10px] font-mono text-brand shrink-0">{resolvedNode.slug}</code>
                    </div>
                )}

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Modalità prezzo *</Label>
                    <Select value={draft.modalita_prezzo || "fisso"} onValueChange={handleModalitaChange}>
                        <SelectTrigger
                            data-testid={`admin-azienda-prodotti-modalita-${index}`}
                            className="bg-navy-800 border-white/10 text-white text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            <SelectItem value="fisso">Prezzo fisso (€)</SelectItem>
                            <SelectItem value="chiedi_info">Trattativa / Chiedi info (prezzo facoltativo)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">
                        {isChiediInfo ? "Prezzo (€ opzionale)" : "Prezzo (€) *"}
                    </Label>
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={isChiediInfo}
                        value={isChiediInfo ? "" : draft.prezzo}
                        onChange={(e) => onChange(draft.draftId, { prezzo: e.target.value, error: "" })}
                        placeholder={isChiediInfo ? "Trattativa / Info diretta" : "Es. 290.00"}
                        data-testid={`admin-azienda-prodotti-prezzo-${index}`}
                        className="bg-navy-800 border-white/10 text-white text-xs disabled:opacity-60"
                    />
                </div>

                <div className="md:col-span-2">
                    <PrezzoIva
                        prezzo={draft.prezzo}
                        ivaInclusa={Boolean(draft.iva_inclusa)}
                        chiediInfo={isChiediInfo}
                        onChangeIvaInclusa={(val) => onChange(draft.draftId, { iva_inclusa: val })}
                        compact
                        testIdPrefix={`admin-azienda-prodotti-prezzo-iva-${index}`}
                    />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Comune / Zona ritiro</Label>
                    <Input
                        value={draft.comune}
                        onChange={(e) => onChange(draft.draftId, { comune: e.target.value })}
                        placeholder="Es. Padova, Milano"
                        className="bg-navy-800 border-white/10 text-white text-xs"
                    />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">WhatsApp diretto (opzionale)</Label>
                    <Input
                        value={draft.telefono_whatsapp}
                        onChange={(e) => onChange(draft.draftId, { telefono_whatsapp: e.target.value })}
                        placeholder="+39 333 1234567"
                        className="bg-navy-800 border-white/10 text-white text-xs"
                    />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-slate-300 text-xs">Email contatto (opzionale)</Label>
                    <Input
                        type="email"
                        value={draft.email_contatto}
                        onChange={(e) => onChange(draft.draftId, { email_contatto: e.target.value })}
                        placeholder="vendite@azienda.it"
                        className="bg-navy-800 border-white/10 text-white text-xs"
                    />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-slate-300 text-xs">Descrizione tecnica e dotazione</Label>
                    <Textarea
                        rows={2}
                        value={draft.descrizione}
                        onChange={(e) => onChange(draft.draftId, { descrizione: e.target.value })}
                        placeholder="Specifiche, marca/modello, condizioni reali, spedizione o ritiro in sede…"
                        className="bg-navy-800 border-white/10 text-white text-xs"
                    />
                </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-navy-800/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                        <ImagePlus className="h-3.5 w-3.5 text-brand" />
                        Foto prodotto ({totalPhotos}/10 · WebP automatico)
                    </Label>
                    <div className="flex items-center gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleFilesSelected}
                            className="hidden"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={photoBusy || totalPhotos >= 10}
                            onClick={() => fileInputRef.current?.click()}
                            data-testid={`admin-azienda-prodotti-upload-button-${index}`}
                            className="rounded-lg border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs gap-1.5"
                        >
                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                            {photoBusy ? "Conversione WebP…" : "Carica foto"}
                        </Button>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Input
                        value={draft.urlInput || ""}
                        onChange={(e) => onChange(draft.draftId, { urlInput: e.target.value })}
                        placeholder="Oppure incolla URL immagine (https://…) — convertito in WebP se compatibile"
                        className="bg-navy-900/70 border-white/10 text-white text-xs h-8 flex-1"
                    />
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={photoBusy || !String(draft.urlInput || "").trim() || totalPhotos >= 10}
                        onClick={handleAddPhotoUrl}
                        className="rounded-lg border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs px-3 shrink-0"
                    >
                        + URL
                    </Button>
                </div>

                {previewItems.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {previewItems.map((pic, picIdx) => (
                            <div
                                key={pic.id}
                                className="relative group rounded-xl overflow-hidden border border-white/10 bg-navy-900/95"
                            >
                                <div className="h-24 w-full flex items-center justify-center p-1">
                                    <img
                                        src={pic.src}
                                        alt={pic.label || `Foto ${picIdx + 1}`}
                                        className="max-h-full max-w-full object-contain"
                                    />
                                </div>
                                {picIdx === 0 && (
                                    <span className="absolute top-1.5 left-1.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white shadow">
                                        Copertina
                                    </span>
                                )}
                                <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-slate-200">
                                    {pic.label}{pic.badge ? ` · ${pic.badge}` : ""}
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        pic.kind === "file"
                                            ? handleRemovePendingFile(pic.id)
                                            : handleRemoveUrlPhoto(pic.id)
                                    }
                                    aria-label="Rimuovi foto"
                                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-brand transition-colors"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function AziendaProdottiSection({
    mode = "create",
    expanded,
    onToggleExpanded,
    drafts,
    onDraftsChange,
    existingItems = [],
    existingLoading = false,
    onToggleExistingItem,
    onDeleteExistingItem,
    existingBusyId = null,
    meta = DEFAULT_ANNUNCI_META,
    defaultZone = "",
    defaultWhatsapp = "",
    defaultEmail = "",
}) {
    const [showExistingList, setShowExistingList] = useState(true);
    const totalCount = (existingItems?.length || 0) + (drafts?.length || 0);

    useEffect(() => {
        if (existingItems.length > 0) {
            setShowExistingList(true);
        }
    }, [existingItems.length]);

    const handleAddDraft = () => {
        const zoneFirst = String(defaultZone || "")
            .split(",")
            .map((z) => z.trim())
            .filter(Boolean)[0] || "";
        const nextDraft = createEmptyProdottoDraft(zoneFirst, defaultWhatsapp, defaultEmail);
        onDraftsChange([...(drafts || []), nextDraft]);
        if (!expanded) onToggleExpanded(true);
    };

    const handleChangeDraft = (draftId, patch) => {
        onDraftsChange(
            (drafts || []).map((d) => (d.draftId === draftId ? { ...d, ...patch } : d))
        );
    };

    const handleRemoveDraft = (draftId) => {
        const target = (drafts || []).find((d) => d.draftId === draftId);
        if (target) revokeProdottoDraftPreviews([target]);
        onDraftsChange((drafts || []).filter((d) => d.draftId !== draftId));
    };

    return (
        <div
            className="rounded-2xl border border-white/10 bg-navy/40 overflow-hidden"
            data-testid="admin-azienda-prodotti-section"
        >
            <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 bg-navy/60 border-b border-white/10">
                <button
                    type="button"
                    onClick={() => onToggleExpanded(!expanded)}
                    data-testid="admin-azienda-prodotti-toggle"
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                >
                    <Package className="h-4 w-4 text-brand shrink-0" />
                    <div className="min-w-0">
                        <span className="font-display font-bold text-sm text-white block">
                            Prodotti in vendita ({totalCount})
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate">
                            Opzionale: aggiungi articoli nuovi o usati direttamente sul Marketplace associandoli a questa azienda.
                        </span>
                    </div>
                    {expanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                    ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                </button>

                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddDraft}
                    data-testid="admin-azienda-prodotti-add-button"
                    className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5 shrink-0"
                >
                    <Plus className="h-3.5 w-3.5" /> Aggiungi prodotto
                </Button>
            </div>

            {expanded && (
                <div className="p-4 space-y-4">
                    {mode === "edit" && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowExistingList((v) => !v)}
                                    className="text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-white flex items-center gap-1.5"
                                >
                                    <span>Prodotti già pubblicati ({existingItems.length})</span>
                                    {showExistingList ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                </button>
                                <span className="text-[11px] text-slate-400">
                                    Sincronizzati su Marketplace e scheda azienda
                                </span>
                            </div>

                            {existingLoading ? (
                                <p className="text-xs text-slate-400 py-2">Caricamento prodotti collegati…</p>
                            ) : existingItems.length === 0 ? (
                                <p className="text-xs text-slate-500 py-1">
                                    Nessun prodotto in vendita associato al momento. Clicca &ldquo;Aggiungi prodotto&rdquo; per inserirne uno.
                                </p>
                            ) : showExistingList ? (
                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {existingItems.map((item) => {
                                        const busy = existingBusyId === item.id;
                                        const isActive = item.attivo !== false && item.disponibile !== false && !item.venduto;
                                        const isNuovo = item.condizione === "nuovo" || item.tipo === "nuovo" || item.stato === "Nuovo";
                                        return (
                                            <div
                                                key={item.id}
                                                className="rounded-xl border border-white/10 bg-navy-800/70 p-2.5 flex flex-wrap items-center justify-between gap-2.5"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <img
                                                        src={annuncioImg(item)}
                                                        alt={item.titolo}
                                                        className="h-12 w-16 rounded-lg object-contain border border-white/10 shrink-0 bg-navy-900 p-0.5"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-xs font-bold text-white truncate max-w-[220px]">
                                                                {item.titolo}
                                                            </span>
                                                            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                                                                {isNuovo ? "Nuovo" : "Usato"}
                                                            </span>
                                                            <span
                                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                    isActive
                                                                        ? "bg-brand/15 text-brand"
                                                                        : "bg-white/10 text-slate-300"
                                                                }`}
                                                            >
                                                                {item.venduto ? "Venduto" : isActive ? "Attivo" : "Sospeso"}
                                                            </span>
                                                        </div>
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                                                            <span className="font-semibold text-brand">
                                                                {prezzoLabel(item)}
                                                            </span>
                                                            <PrezzoIvaLine
                                                                prezzo={item.prezzo}
                                                                ivaInclusa={Boolean(item.iva_inclusa)}
                                                                chiediInfo={Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info"}
                                                                className="inline"
                                                            />
                                                            <span>·</span>
                                                            <span>{item.categoria_path || item.categoria}</span>
                                                            {(item.comune || item.zona) && (
                                                                <span className="inline-flex items-center gap-0.5">
                                                                    <MapPin className="h-3 w-3 text-brand" />
                                                                    {item.comune || item.zona}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    <a
                                                        href={`/annunci/${item.id}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        title="Apri scheda pubblica"
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                    </a>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => onToggleExistingItem?.(item)}
                                                        title={isActive ? "Sospendi prodotto" : "Attiva prodotto"}
                                                        className="inline-flex h-7 px-2 items-center gap-1 rounded-lg border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-50"
                                                    >
                                                        {isActive ? (
                                                            <>
                                                                <PauseCircle className="h-3.5 w-3.5 text-brand" /> Sospendi
                                                            </>
                                                        ) : (
                                                            <>
                                                                <PlayCircle className="h-3.5 w-3.5 text-brand" /> Attiva
                                                            </>
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => onDeleteExistingItem?.(item)}
                                                        title="Elimina prodotto"
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5 text-brand" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : null}
                        </div>
                    )}

                    {drafts.length > 0 ? (
                        <div className="space-y-3">
                            {(() => {
                                const existingKeys = new Set(
                                    (existingItems || []).map((it) => normalizeCatalogDuplicateKey(it?.titolo)).filter(Boolean)
                                );
                                const seenDraftKeys = new Set();
                                return drafts.map((draft, idx) => {
                                    const dk = normalizeCatalogDuplicateKey(draft.titolo);
                                    const isDup = Boolean(dk && (existingKeys.has(dk) || seenDraftKeys.has(dk)));
                                    if (dk) seenDraftKeys.add(dk);
                                    return (
                                        <ProdottoDraftCard
                                            key={draft.draftId}
                                            draft={draft}
                                            index={idx}
                                            meta={meta}
                                            isDuplicateTitle={isDup}
                                            onChange={handleChangeDraft}
                                            onRemove={handleRemoveDraft}
                                        />
                                    );
                                });
                            })()}
                        </div>
                    ) : (
                        mode === "create" && (
                            <div className="rounded-xl border border-dashed border-white/15 bg-navy/30 p-4 text-center">
                                <p className="text-xs text-slate-400">
                                    Nessun prodotto in vendita aggiunto in questa scheda. Clicca &ldquo;Aggiungi prodotto&rdquo; per associarlo automaticamente alla creazione dell&apos;azienda.
                                </p>
                            </div>
                        )
                    )}
                </div>
            )}
        </div>
    );
}
