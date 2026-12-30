import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const normKey = (val) =>
    String(val || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

const BASE_MACRO_CATEGORIES = [
    {
        id: "edilizia-finiture",
        label: "Edilizia, muratura e finiture",
        items: [
            "Edilizia & Muratura",
            "Pavimenti & Rivestimenti",
            "Pittura, Cartongesso & Finiture",
            "Serramenti, Infissi & Fabbro",
        ],
    },
    {
        id: "impianti-manutenzione",
        label: "Impianti e manutenzione tecnica",
        items: [
            "Elettricità & Fotovoltaico",
            "Idraulica & Termoidraulica",
        ],
    },
    {
        id: "esterni-servizi-trasporti",
        label: "Esterni, pulizie, trasporti e formazione",
        items: [
            "Corsi di formazione",
            "Giardinaggio & Esterni",
            "Pulizie, Sanificazioni & Sgomberi",
            "Tecnici & Pratiche Edilizie",
            "Traslochi & Trasporti",
        ],
    },
    {
        id: "progettazione-direzione-lavori",
        label: "Progettazione e direzione lavori",
        items: [
            "Architetti",
            "Geometri",
            "Ingegneri civili e strutturali",
            "Ingegneri edili",
            "Interior designer / Arredatori d'interni",
            "Periti edili",
            "Progettisti del verde / Paesaggisti",
        ],
    },
    {
        id: "catasto-rilievi-pratiche",
        label: "Catasto, rilievi e pratiche",
        items: [
            "Accatastamenti e planimetrie",
            "Catasto e volture catastali",
            "Consulenze tecniche (CTP)",
            "Droni per ispezioni e rilievi",
            "Frazionamenti e riconfinazioni",
            "Pratiche edilizie e CILA / SCIA / Permessi",
            "Rilievi topografici e laser scanner",
            "Stime immobiliari e perizie di parte",
        ],
    },
    {
        id: "impianti-energia-certificazioni",
        label: "Impianti, energia e certificazioni",
        items: [
            "Certificazioni energetiche (APE)",
            "Collaudi e verifiche impianti",
            "Consulenti fotovoltaico e comunità energetiche",
            "Diagnosi energetiche e riqualificazione",
            "Progettazione impianti elettrici",
            "Progettazione impianti idrici e termoidraulici",
            "Termotecnici / Ingegneri energetici",
        ],
    },
    {
        id: "sicurezza-acustica-norme",
        label: "Sicurezza, acustica e norme",
        items: [
            "Collaudatori statici e strutturali",
            "Coordinatori della sicurezza (CSP / CSE)",
            "Direzione lavori e contabilità di cantiere",
            "Geologi e indagini geognostiche",
            "Piani di sicurezza e cantieri (PSC / POS)",
            "Prevenzione incendi e pratiche VV.F.",
            "Tecnici competenti in acustica",
        ],
    },
    {
        id: "consulenza-operativa-bonus",
        label: "Consulenza operativa e bonus",
        items: [
            "Computi metrici e capitolati",
            "Due diligence tecnico-immobiliare",
            "Gestione appalti e verifica fornitori",
            "Pratiche detrazioni e bonus edilizi",
        ],
    },
    {
        id: "legale-avvocati",
        label: "Legale e Avvocati",
        items: [
            "Avvocato amministrativista",
            "Avvocato civilista",
            "Avvocato del lavoro",
            "Avvocato penalista",
            "Avvocato tributarista / fiscale",
            "Consulenza legale per imprese e appalti",
            "Diritto condominiale",
            "Diritto immobiliare e locazioni",
            "Recupero crediti e contrattualistica",
            "Risarcimento danni e infortunistica",
        ],
    },
];

function buildMacroGroups(serviceCategories = []) {
    const knownKeys = new Set();
    const groups = BASE_MACRO_CATEGORIES.map((group) => {
        const uniqueItems = [];
        for (const item of group.items) {
            const clean = String(item || "").trim();
            const key = normKey(clean);
            if (!clean || knownKeys.has(key)) continue;
            knownKeys.add(key);
            uniqueItems.push(clean);
        }
        uniqueItems.sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
        return { ...group, items: uniqueItems };
    });

    const extraItems = [];
    const seenExtra = new Set();
    for (const raw of Array.isArray(serviceCategories) ? serviceCategories : []) {
        const clean = String(raw || "").trim();
        const key = normKey(clean);
        if (!clean || knownKeys.has(key) || seenExtra.has(key)) continue;
        seenExtra.add(key);
        extraItems.push(clean);
    }
    if (extraItems.length > 0) {
        extraItems.sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
        groups.push({
            id: "altre-categorie",
            label: "Altre categorie del portale",
            items: extraItems,
        });
    }

    return groups;
}

export default function RegisterCategorySelector({
    label = "Categorie di lavoro",
    serviceCategories = [],
    selectedCategories = [],
    onAddCategory,
    onRemoveCategory,
}) {
    const [selectedMacroId, setSelectedMacroId] = useState("");
    const [selectedCategoryValue, setSelectedCategoryValue] = useState("");
    const [quickFilter, setQuickFilter] = useState("");

    const macroGroups = useMemo(
        () => buildMacroGroups(serviceCategories),
        [serviceCategories]
    );

    const activeMacro = useMemo(
        () => macroGroups.find((g) => g.id === selectedMacroId) || null,
        [macroGroups, selectedMacroId]
    );

    const selectedNormSet = useMemo(
        () => new Set((Array.isArray(selectedCategories) ? selectedCategories : []).map((c) => normKey(c))),
        [selectedCategories]
    );

    const filteredItems = useMemo(() => {
        if (!activeMacro) return [];
        const q = normKey(quickFilter);
        if (!q) return activeMacro.items;
        return activeMacro.items.filter((item) => normKey(item).includes(q));
    }, [activeMacro, quickFilter]);

    const effectiveSelectedValue = useMemo(() => {
        if (!filteredItems.length) return "";
        if (selectedCategoryValue && filteredItems.includes(selectedCategoryValue)) {
            return selectedCategoryValue;
        }
        const firstAvailable = filteredItems.find((item) => !selectedNormSet.has(normKey(item)));
        return firstAvailable || filteredItems[0];
    }, [filteredItems, selectedCategoryValue, selectedNormSet]);

    const handleMacroChange = (e) => {
        const nextId = e.target.value;
        setSelectedMacroId(nextId);
        setQuickFilter("");
        setSelectedCategoryValue("");
    };

    const handleAdd = () => {
        const candidate = String(effectiveSelectedValue || "").trim();
        if (!candidate) return;
        if (!selectedNormSet.has(normKey(candidate))) {
            onAddCategory?.(candidate);
        }
        setSelectedCategoryValue("");
    };

    const canAdd =
        Boolean(selectedMacroId) &&
        Boolean(effectiveSelectedValue) &&
        !selectedNormSet.has(normKey(effectiveSelectedValue));

    const selectCls =
        "h-10 w-full rounded-md border border-white/10 bg-navy/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand/60 focus:border-brand disabled:opacity-50 disabled:cursor-not-allowed";

    return (
        <div className="space-y-3" data-testid="register-categories">
            <div className="flex items-baseline justify-between gap-2">
                <Label className="text-slate-300">{label}</Label>
                <span className="text-[11px] text-slate-400">
                    Puoi aggiungere più voci anche da macrocategorie diverse
                </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-navy/45 p-4 space-y-3">
                <div className="space-y-1.5">
                    <Label htmlFor="register-macrocategory-select" className="text-xs text-slate-300">
                        Macrocategoria
                    </Label>
                    <select
                        id="register-macrocategory-select"
                        data-testid="register-macrocategory-select"
                        value={selectedMacroId}
                        onChange={handleMacroChange}
                        className={selectCls}
                    >
                        <option value="" className="bg-navy-700 text-slate-400">
                            Seleziona una macrocategoria...
                        </option>
                        {macroGroups.map((group) => (
                            <option key={group.id} value={group.id} className="bg-navy-700 text-white">
                                {group.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="register-category-select" className="text-xs text-slate-300">
                        Categoria / Specializzazione
                    </Label>
                    <Input
                        type="text"
                        disabled={!activeMacro}
                        value={quickFilter}
                        onChange={(e) => {
                            setQuickFilter(e.target.value);
                            setSelectedCategoryValue("");
                        }}
                        placeholder={
                            activeMacro
                                ? "Filtra rapidamente nella macrocategoria..."
                                : "Seleziona prima una macrocategoria"
                        }
                        data-testid="register-category-search"
                        className="h-9 bg-navy/70 border-white/10 text-xs text-white placeholder:text-slate-500 disabled:opacity-50"
                    />
                    <div className="flex flex-col sm:flex-row gap-2">
                        <select
                            id="register-category-select"
                            data-testid="register-category-select"
                            disabled={!activeMacro || filteredItems.length === 0}
                            value={effectiveSelectedValue}
                            onChange={(e) => setSelectedCategoryValue(e.target.value)}
                            className={selectCls}
                        >
                            {!activeMacro ? (
                                <option value="" className="bg-navy-700 text-slate-400">
                                    Seleziona prima la macrocategoria
                                </option>
                            ) : filteredItems.length === 0 ? (
                                <option value="" className="bg-navy-700 text-slate-400">
                                    Nessuna voce trovata per il filtro inserito
                                </option>
                            ) : (
                                filteredItems.map((item) => {
                                    const alreadyAdded = selectedNormSet.has(normKey(item));
                                    return (
                                        <option
                                            key={item}
                                            value={item}
                                            disabled={alreadyAdded}
                                            className="bg-navy-700 text-white disabled:text-slate-500"
                                        >
                                            {alreadyAdded ? `${item} (aggiunta)` : item}
                                        </option>
                                    );
                                })
                            )}
                        </select>
                        <Button
                            type="button"
                            onClick={handleAdd}
                            disabled={!canAdd}
                            data-testid="register-category-add-button"
                            className="h-10 px-4 shrink-0 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-45"
                        >
                            + Aggiungi
                        </Button>
                    </div>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-300">Categorie selezionate</span>
                        <span className="text-[11px] text-slate-400">
                            {selectedCategories.length}
                        </span>
                    </div>
                    {selectedCategories.length === 0 ? (
                        <p className="text-xs text-slate-500" data-testid="register-categories-empty">
                            Nessuna categoria selezionata. Scegli una macrocategoria e aggiungi una o più specializzazioni.
                        </p>
                    ) : (
                        <div className="flex flex-wrap gap-1.5" data-testid="register-categories-selected">
                            {selectedCategories.map((cat) => (
                                <span
                                    key={cat}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/15 px-3 py-1 text-xs font-medium text-white"
                                >
                                    <span>{cat}</span>
                                    <button
                                        type="button"
                                        onClick={() => onRemoveCategory?.(cat)}
                                        aria-label={`Rimuovi ${cat}`}
                                        data-testid={`register-category-remove-${normKey(cat).replace(/[^a-z0-9]+/g, "-")}`}
                                        className="rounded-full p-0.5 text-brand hover:text-white hover:bg-brand/30 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
