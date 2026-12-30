import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SERVICE_MACRO_CATEGORIES } from "@/lib/serviceCategories";

const normKey = (val) =>
    String(val || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

const isOtherEntry = (val) => {
    const k = normKey(val);
    return k === "altro" || k === "altre" || k.startsWith("altro ") || k.startsWith("altre ") || k === "altri servizi" || k === "altre categorie";
};

const compareItKeepOtherLast = (a, b) => {
    const aLabel = typeof a === "string" ? a : a?.label || "";
    const bLabel = typeof b === "string" ? b : b?.label || "";
    const aOther = isOtherEntry(aLabel) || a?.id === "altre-categorie";
    const bOther = isOtherEntry(bLabel) || b?.id === "altre-categorie";
    if (aOther !== bOther) return aOther ? 1 : -1;
    return String(aLabel).localeCompare(String(bLabel), "it", { sensitivity: "base" });
};

function buildMacroGroups(serviceCategories = []) {
    const knownKeys = new Set();
    const groups = SERVICE_MACRO_CATEGORIES.map((group) => {
        const uniqueItems = [];
        for (const item of group.items) {
            const clean = String(item || "").trim();
            const key = normKey(clean);
            if (!clean || knownKeys.has(key)) continue;
            knownKeys.add(key);
            uniqueItems.push(clean);
        }
        uniqueItems.sort(compareItKeepOtherLast);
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
        extraItems.sort(compareItKeepOtherLast);
        groups.push({
            id: "altre-categorie",
            label: "Altre categorie del portale",
            items: extraItems,
        });
    }

    groups.sort(compareItKeepOtherLast);
    return groups;
}

export default function RegisterCategorySelector({
    label = "Categorie di lavoro",
    serviceCategories = [],
    macroGroupsOverride = null,
    multiMacroMode = false,
    selectedCategories = [],
    selectedSubcategories = [],
    onAddCategory,
    onRemoveCategory,
    onAddSubcategory,
    onRemoveSubcategory,
    onPendingChange,
    onPendingSelectionChange,
    sourceLabel = "",
    testIdPrefix = "register",
}) {
    const [selectedMacroId, setSelectedMacroId] = useState("");
    const [selectedCategoryValue, setSelectedCategoryValue] = useState("");
    const [quickFilter, setQuickFilter] = useState("");

    const macroGroups = useMemo(() => {
        if (Array.isArray(macroGroupsOverride) && macroGroupsOverride.length > 0) {
            return macroGroupsOverride
                .map((group) => {
                    const items = Array.isArray(group.items)
                        ? [...new Set(group.items.map((x) => String(x || "").trim()).filter(Boolean))].sort(compareItKeepOtherLast)
                        : [];
                    return {
                        id: String(group.id || group.slug || group.label).trim(),
                        label: String(group.label || group.nome || "").trim(),
                        items,
                    };
                })
                .filter((g) => g.id && g.label)
                .sort(compareItKeepOtherLast);
        }
        return buildMacroGroups(serviceCategories);
    }, [macroGroupsOverride, serviceCategories]);

    const sortedSelectedCategories = useMemo(
        () => [...(Array.isArray(selectedCategories) ? selectedCategories : [])].sort(compareItKeepOtherLast),
        [selectedCategories]
    );

    const sortedSelectedSubcategories = useMemo(
        () => [...(Array.isArray(selectedSubcategories) ? selectedSubcategories : [])].sort(compareItKeepOtherLast),
        [selectedSubcategories]
    );

    const activeMacro = useMemo(
        () => macroGroups.find((g) => g.id === selectedMacroId) || null,
        [macroGroups, selectedMacroId]
    );

    const selectedCatNormSet = useMemo(
        () => new Set((Array.isArray(selectedCategories) ? selectedCategories : []).map((c) => normKey(c))),
        [selectedCategories]
    );

    const selectedSubNormSet = useMemo(
        () => new Set((Array.isArray(selectedSubcategories) ? selectedSubcategories : []).map((s) => normKey(s))),
        [selectedSubcategories]
    );

    const itemTargetSet = multiMacroMode ? selectedSubNormSet : selectedCatNormSet;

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
        const firstAvailable = filteredItems.find((item) => !itemTargetSet.has(normKey(item)));
        return firstAvailable || filteredItems[0];
    }, [filteredItems, selectedCategoryValue, itemTargetSet]);

    const handleMacroChange = (e) => {
        const nextId = e.target.value;
        setSelectedMacroId(nextId);
        setQuickFilter("");
        setSelectedCategoryValue("");
    };

    const handleAddMacro = () => {
        if (!activeMacro) return;
        const macroName = String(activeMacro.label || "").trim();
        if (!macroName) return;
        if (!selectedCatNormSet.has(normKey(macroName))) {
            onAddCategory?.(macroName);
        }
    };

    const handleAdd = () => {
        const candidate = String(effectiveSelectedValue || "").trim();
        if (!candidate) return;
        if (multiMacroMode) {
            const macroName = String(activeMacro?.label || "").trim();
            if (macroName && !selectedCatNormSet.has(normKey(macroName))) {
                onAddCategory?.(macroName);
            }
            if (!selectedSubNormSet.has(normKey(candidate))) {
                onAddSubcategory?.(candidate);
            }
        } else if (!selectedCatNormSet.has(normKey(candidate))) {
            onAddCategory?.(candidate);
        }
        setSelectedCategoryValue("");
    };

    const canAddMacro =
        multiMacroMode &&
        Boolean(activeMacro) &&
        !selectedCatNormSet.has(normKey(activeMacro?.label));

    const canAdd =
        Boolean(selectedMacroId) &&
        Boolean(effectiveSelectedValue) &&
        !itemTargetSet.has(normKey(effectiveSelectedValue));

    useEffect(() => {
        if (onPendingChange) {
            if (multiMacroMode) {
                onPendingChange(canAddMacro ? String(activeMacro?.label || "").trim() : "");
            } else {
                onPendingChange(canAdd ? String(effectiveSelectedValue || "").trim() : "");
            }
        }
        if (onPendingSelectionChange) {
            onPendingSelectionChange({
                macro: activeMacro ? String(activeMacro.label || "").trim() : "",
                sub: canAdd ? String(effectiveSelectedValue || "").trim() : "",
            });
        }
    }, [
        multiMacroMode,
        activeMacro,
        canAddMacro,
        canAdd,
        effectiveSelectedValue,
        onPendingChange,
        onPendingSelectionChange,
    ]);

    const selectCls =
        "h-10 w-full rounded-md border border-white/10 bg-navy/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand/60 focus:border-brand disabled:opacity-50 disabled:cursor-not-allowed";

    return (
        <div className="space-y-3" data-testid={`${testIdPrefix}-categories`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Label className="text-slate-300">{label}</Label>
                <span className="text-[11px] text-slate-400">
                    {sourceLabel
                        ? sourceLabel
                        : multiMacroMode
                          ? "Puoi selezionare più categorie e più sottocategorie"
                          : "Puoi aggiungere più voci anche da categorie diverse"}
                </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-navy/45 p-4 space-y-3">
                <div className="space-y-1.5">
                    <Label htmlFor={`${testIdPrefix}-macrocategory-select`} className="text-xs text-slate-300">
                        Categoria
                    </Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <select
                            id={`${testIdPrefix}-macrocategory-select`}
                            data-testid={`${testIdPrefix}-macrocategory-select`}
                            value={selectedMacroId}
                            onChange={handleMacroChange}
                            className={selectCls}
                        >
                            <option value="" className="bg-navy-700 text-slate-400">
                                Seleziona una categoria...
                            </option>
                            {macroGroups.map((group) => {
                                const alreadyAdded = multiMacroMode && selectedCatNormSet.has(normKey(group.label));
                                return (
                                    <option key={group.id} value={group.id} className="bg-navy-700 text-white">
                                        {alreadyAdded ? `${group.label} (aggiunta)` : group.label}
                                    </option>
                                );
                            })}
                        </select>
                        {multiMacroMode && (
                            <Button
                                type="button"
                                onClick={handleAddMacro}
                                disabled={!canAddMacro}
                                data-testid={`${testIdPrefix}-macrocategory-add-button`}
                                className="h-10 px-4 shrink-0 whitespace-nowrap rounded-md border border-brand/60 bg-brand/15 hover:bg-brand text-white text-sm font-semibold transition-colors disabled:opacity-45 disabled:hover:bg-brand/15"
                            >
                                + Aggiungi
                            </Button>
                        )}
                    </div>
                    {multiMacroMode && (
                        <p className="text-[11px] text-slate-400">
                            Aggiungi la categoria o scegli una o più sottocategorie qui sotto
                        </p>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={`${testIdPrefix}-category-select`} className="text-xs text-slate-300">
                        {multiMacroMode ? "Sottocategoria / Specializzazione" : "Categoria / Specializzazione"}
                    </Label>
                    <Input
                        type="text"
                        disabled={!activeMacro || activeMacro.items.length === 0}
                        value={quickFilter}
                        onChange={(e) => {
                            setQuickFilter(e.target.value);
                            setSelectedCategoryValue("");
                        }}
                        placeholder={
                            !activeMacro
                                ? "Seleziona prima una categoria"
                                : activeMacro.items.length === 0
                                  ? "Nessuna sottocategoria disponibile"
                                  : "Filtra rapidamente nella categoria..."
                        }
                        data-testid={`${testIdPrefix}-category-search`}
                        className="h-9 bg-navy/70 border-white/10 text-xs text-white placeholder:text-slate-500 disabled:opacity-50"
                    />
                    <div className="flex flex-col sm:flex-row gap-2">
                        <select
                            id={`${testIdPrefix}-category-select`}
                            data-testid={`${testIdPrefix}-category-select`}
                            disabled={!activeMacro || filteredItems.length === 0}
                            value={effectiveSelectedValue}
                            onChange={(e) => setSelectedCategoryValue(e.target.value)}
                            className={selectCls}
                        >
                            {!activeMacro ? (
                                <option value="" className="bg-navy-700 text-slate-400">
                                    Seleziona prima la categoria
                                </option>
                            ) : filteredItems.length === 0 ? (
                                <option value="" className="bg-navy-700 text-slate-400">
                                    {activeMacro.items.length === 0
                                        ? "Nessuna sottocategoria disponibile"
                                        : "Nessuna voce trovata per il filtro inserito"}
                                </option>
                            ) : (
                                filteredItems.map((item) => {
                                    const alreadyAdded = itemTargetSet.has(normKey(item));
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
                            data-testid={`${testIdPrefix}-category-add-button`}
                            className="h-10 px-4 shrink-0 whitespace-nowrap rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-45"
                        >
                            + Aggiungi
                        </Button>
                    </div>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2.5">
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-300">
                                Categorie selezionate
                            </span>
                            <span className="text-[11px] text-slate-400">
                                {selectedCategories.length}
                            </span>
                        </div>
                        {selectedCategories.length === 0 ? (
                            <p className="text-xs text-slate-500" data-testid={`${testIdPrefix}-categories-empty`}>
                                {multiMacroMode
                                    ? "Nessuna categoria selezionata. Scegli una categoria e aggiungi una o più sottocategorie."
                                    : "Nessuna categoria selezionata. Scegli una categoria e aggiungi una o più specializzazioni."}
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5" data-testid={`${testIdPrefix}-categories-selected`}>
                                {sortedSelectedCategories.map((cat) => (
                                    <span
                                        key={cat}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/15 px-3 py-1 text-xs font-medium text-white"
                                    >
                                        <span>{cat}</span>
                                        <button
                                            type="button"
                                            onClick={() => onRemoveCategory?.(cat)}
                                            aria-label={`Rimuovi ${cat}`}
                                            data-testid={`${testIdPrefix}-category-remove-${normKey(cat).replace(/[^a-z0-9]+/g, "-")}`}
                                            className="rounded-full p-0.5 text-brand hover:text-white hover:bg-brand/30 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {multiMacroMode && sortedSelectedSubcategories.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-slate-300">
                                    Sottocategorie selezionate
                                </span>
                                <span className="text-[11px] text-slate-400">
                                    {sortedSelectedSubcategories.length}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5" data-testid={`${testIdPrefix}-subcategories-selected`}>
                                {sortedSelectedSubcategories.map((sub) => (
                                    <span
                                        key={sub}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs font-medium text-slate-100"
                                    >
                                        <span>{sub}</span>
                                        <button
                                            type="button"
                                            onClick={() => onRemoveSubcategory?.(sub)}
                                            aria-label={`Rimuovi ${sub}`}
                                            data-testid={`${testIdPrefix}-subcategory-remove-${normKey(sub).replace(/[^a-z0-9]+/g, "-")}`}
                                            className="rounded-full p-0.5 text-slate-400 hover:text-white hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
