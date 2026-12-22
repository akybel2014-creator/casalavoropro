import { Link } from "react-router-dom";
import { Facebook, Instagram, Mail, Users } from "lucide-react";
import Logo from "@/components/Logo";
import { useLanguage } from "@/context/LanguageContext";

const SOCIALS = [
    {
        id: "facebook-page",
        label: "Pagina Facebook",
        href: "https://www.facebook.com/share/1FJHmFrYxj/",
        Icon: Facebook,
    },
    {
        id: "facebook-group",
        label: "Gruppo Facebook",
        href: "https://www.facebook.com/share/g/1AL3hQKWZr/",
        Icon: Users,
    },
    {
        id: "instagram",
        label: "Instagram",
        href: "https://www.instagram.com/casalavoropro/",
        Icon: Instagram,
    },
    {
        id: "tiktok",
        label: "TikTok",
        href: "https://www.tiktok.com/@casalavoropro",
        Icon: TikTokIcon,
    },
];

function TikTokIcon({ className = "" }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
            <path d="M16.6 5.82a4.28 4.28 0 0 1-1.06-2.82h-3.2v12.9a2.55 2.55 0 1 1-2.55-2.55c.26 0 .51.04.74.11V9.2a5.86 5.86 0 0 0-.74-.05A5.75 5.75 0 1 0 15.54 15V8.9a7.46 7.46 0 0 0 4.36 1.4V7.1a4.29 4.29 0 0 1-3.3-1.28z" />
        </svg>
    );
}

export default function Footer() {
    const { t, localizePath } = useLanguage();

    return (
        <footer id="contatti" className="border-t border-white/10 bg-navy/95">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
                    <div className="md:col-span-5">
                        <Link to={localizePath("/")} data-testid="footer-logo">
                            <Logo />
                        </Link>
                        <p className="mt-4 text-sm leading-relaxed text-slate-400 max-w-sm">
                            {t.footer.tagline}
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-2.5">
                            {SOCIALS.map(({ id, label, href, Icon }) => (
                                <a
                                    key={id}
                                    data-testid={`footer-social-${id}`}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={label}
                                    title={label}
                                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:border-brand hover:text-brand transition-colors"
                                >
                                    <Icon className="h-4 w-4 shrink-0" />
                                    <span>{label}</span>
                                </a>
                            ))}
                        </div>
                    </div>

                    <div className="md:col-span-3">
                        <h4 className="font-display font-semibold text-white">{t.footer.navigation}</h4>
                        <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/#come-funziona")}>{t.nav.howItWorks}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/#categorie")}>{t.nav.categories}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/aziende")}>{t.nav.companies}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/noleggio")}>{t.nav.rental}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/marketplace")}>{t.nav.marketplace}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/gratuito")}>{t.nav.free}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/blog")}>{t.footer.blog}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/#per-le-aziende")}>{t.nav.forCompanies}</Link></li>
                            <li><Link className="hover:text-brand transition-colors" to={localizePath("/#faq")}>FAQ</Link></li>
                        </ul>
                    </div>

                    <div className="md:col-span-4">
                        <h4 className="font-display font-semibold text-white">{t.footer.contact}</h4>
                        <ul className="mt-4 space-y-3 text-sm text-slate-400">
                            <li className="flex items-center gap-2.5">
                                <Mail className="h-4 w-4 text-brand" /> info@casalavoropro.com
                            </li>
                        </ul>
                        <p className="mt-5 text-xs text-slate-500">
                            {t.footer.hours}
                        </p>
                    </div>
                </div>

                <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">{t.footer.copyright}</p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1 text-xs text-slate-500">
                        <Link className="hover:text-slate-300 transition-colors" to={localizePath("/privacy-policy")}>{t.footer.privacy}</Link>
                        <span>·</span>
                        <Link className="hover:text-slate-300 transition-colors" to={localizePath("/termini")}>{t.footer.terms}</Link>
                        <span>·</span>
                        <Link className="hover:text-slate-300 transition-colors" to={localizePath("/cookie-policy")}>{t.footer.cookie}</Link>
                        <span>·</span>
                        <Link className="hover:text-slate-300 transition-colors" to={localizePath("/gdpr")}>{t.footer.gdpr}</Link>
                        <span>·</span>
                        <Link className="hover:text-slate-300 transition-colors" to={localizePath("/blog")}>{t.footer.blog}</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
