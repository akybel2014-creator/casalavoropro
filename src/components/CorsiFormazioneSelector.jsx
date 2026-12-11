import { useMemo, useState } from "react";
import { GraduationCap, Plus, X } from "lucide-react";
import {
    CORSI_FORMAZIONE_OPTIONS,
    SERVICE_CATEGORY_CATALOG,
    isCorsiCategory,
} from "@/lib/serviceCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const normCourse = (v) =>
    String(v || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

const KNOWN_NON_CORSI_SUBS = new Set(
    SERVICE_CATEGORY_CATALOG.filter((c) => !isCorsiCategory(c.name)).flatMap((c) =>
        c.subcategories.map((s) => normCourse(s))
    )
);

const STANDARD_CORSI_SET = new Set(CORSI_FORMAZIONE_OPTIONS.map((c) => normCourse(c)));

export function extractCorsiFromSubcategories(subcategories = []) {
    return (Array.isArray(subcategories) ? subcategories : []).filter((item) => {
        const key = normCourse(item);
        if (!key) return false;
        if (STANDARD_CORSI_SET.has(key)) return true;
        return !KNOWN_NON_CORSI_SUBS.has(key);
    });
}

export default function CorsiFormazioneSelector({
    selectedSubcategories = [],
    onAddCourse,
    onRemoveCourse,
    testIdPrefix = "corsi-formazione",
    allowCustom = true,
    compact = false,
}) {
    const [selectKey, setSelectKey] = useState(0);
    const [customCourse, setCustomCourse] = useState("");

    const selectedCourses = useMemo(
        () => extractCorsiFromSubcategories(selectedSubcategories),
        [selectedSubcategories]
    );

    const selectedNorms = useMemo(
        () => new Set(selectedCourses.map((c) => normCourse(c))),
        [selectedCourses]
    );

    const handleSelectCourse = (courseName) => {
        const clean = String(courseName || "").trim();
        if (!clean) return;
        if (!selectedNorms.has(normCourse(clean))) {
            onAddCourse?.(clean);
        }
        setSelectKey((k) => k + 1);
    };

    const handleAddCustom = () => {
        const clean = customCourse.trim().replace(/,/g, " - ");
        if (!clean) return;
        if (!selectedNorms.has(normCourse(clean))) {
            onAddCourse?.(clean);
        }
        setCustomCourse("");
    };

    return (
        <div
            data-testid={`${testIdPrefix}-box`}
            className={`rounded-2xl border border-brand/35 bg-brand/5 ${
                compact ? "p-3.5 space-y-3" : "p-4 space-y-3.5"
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-brand shrink-0" />
                    <Label className="text-sm font-semibold text-white">
                        Corsi di formazione proposti
                    </Label>
                </div>
                <span className="text-[11px] text-slate-400">
                    {selectedCourses.length === 0
                        ? "Seleziona uno o più corsi dal menu"
                        : `${selectedCourses.length} ${selectedCourses.length === 1 ? "corso selezionato" : "corsi selezionati"}`}
                </span>
            </div>

            <Select key={selectKey} onValueChange={handleSelectCourse}>
                <SelectTrigger
                    data-testid={`${testIdPrefix}-select`}
                    className="w-full rounded-xl bg-navy/80 border-white/15 text-white"
                >
                    <SelectValue placeholder="Scegli un corso di formazione da aggiungere…" />
                </SelectTrigger>
                <SelectContent className="bg-navy-700 border-white/15 text-white max-h-72">
                    {CORSI_FORMAZIONE_OPTIONS.map((course) => {
                        const already = selectedNorms.has(normCourse(course));
                        return (
                            <SelectItem
                                key={course}
                                value={course}
                                disabled={already}
                                className={already ? "opacity-50" : ""}
                            >
                                {already ? `${course} (già aggiunto)` : course}
                            </SelectItem>
                        );
                    })}
                </SelectContent>
            </Select>

            {allowCustom && (
                <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                        value={customCourse}
                        onChange={(e) => setCustomCourse(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddCustom();
                            }
                        }}
                        placeholder="Oppure inserisci un corso personalizzato (es. Corso PES/PAV CEI 11-27)"
                        data-testid={`${testIdPrefix}-custom-input`}
                        className="flex-1 bg-navy/80 border-white/10 text-white placeholder:text-slate-500 text-xs h-9"
                    />
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!customCourse.trim()}
                        onClick={handleAddCustom}
                        data-testid={`${testIdPrefix}-custom-add`}
                        className="rounded-xl border-brand/50 text-brand hover:bg-brand/15 h-9 px-3 text-xs font-semibold gap-1.5 shrink-0"
                    >
                        <Plus className="h-3.5 w-3.5" /> Aggiungi corso
                    </Button>
                </div>
            )}

            {selectedCourses.length > 0 && (
                <div
                    className="flex flex-wrap gap-1.5 pt-1"
                    data-testid={`${testIdPrefix}-selected-list`}
                >
                    {selectedCourses.map((course) => (
                        <span
                            key={course}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/15 px-2.5 py-1 text-xs font-medium text-white"
                        >
                            <span>{course}</span>
                            <button
                                type="button"
                                onClick={() => onRemoveCourse?.(course)}
                                aria-label={`Rimuovi ${course}`}
                                data-testid={`${testIdPrefix}-remove-${course.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                                className="text-slate-300 hover:text-white rounded p-0.5 transition-colors"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
