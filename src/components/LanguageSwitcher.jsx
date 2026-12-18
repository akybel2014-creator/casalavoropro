import { Globe } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function LanguageSwitcher({
  showLabel = false,
  compact = false,
  testId = "language-switcher",
  className = "",
}) {
  const { lang, languages, setLanguage, t } = useLanguage();

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      {showLabel && (
        <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
          {t.register.languageLabel}:
        </span>
      )}
      <div className="relative inline-flex items-center">
        <Globe
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-brand"
          aria-hidden="true"
        />
        <select
          aria-label={t.langSwitcher.ariaLabel}
          data-testid={testId}
          value={lang}
          onChange={(e) => setLanguage(e.target.value)}
          className={`appearance-none rounded-xl border border-white/15 bg-navy/80 text-slate-100 hover:border-brand/50 focus:border-brand focus:outline-none transition-colors cursor-pointer ${
            compact
              ? "h-8 pl-7 pr-6 text-xs font-semibold"
              : "h-9 pl-8 pr-7 text-xs sm:text-sm font-medium"
          }`}
        >
          {languages.map((item) => (
            <option key={item.code} value={item.code} className="bg-navy text-white">
              {compact ? item.shortLabel : `${item.shortLabel} — ${item.nativeName}`}
            </option>
          ))}
        </select>
        <span
          className="pointer-events-none absolute right-2 text-[10px] text-slate-400"
          aria-hidden="true"
        >
          ▾
        </span>
      </div>
    </div>
  );
}
