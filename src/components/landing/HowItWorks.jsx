import { motion } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";

export default function HowItWorks() {
    const { t } = useLanguage();
    const steps = t.howItWorks.steps;

    return (
        <section id="come-funziona" className="relative bg-navy-600/30 border-y border-white/5 py-16 sm:py-24 lg:py-32 overflow-hidden">
            <div className="absolute inset-0 grid-pattern opacity-40" aria-hidden="true" />
            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.6 }}
                    className="max-w-2xl"
                >
                    <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">{t.howItWorks.eyebrow}</p>
                    <h2 className="mt-3 font-display font-black tracking-tight text-2xl sm:text-3xl lg:text-4xl text-white">
                        {t.howItWorks.title}
                    </h2>
                </motion.div>

                <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                    {steps.map((s, i) => (
                        <motion.div
                            key={s.n}
                            data-testid={s.id}
                            initial={{ opacity: 0, y: 32 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{ duration: 0.6, delay: i * 0.1 }}
                            className="relative h-full rounded-2xl border border-white/10 bg-navy/80 p-6 hover:border-brand/40 transition-colors duration-300"
                        >
                            <span className="font-display font-black text-5xl text-stroke">{s.n}</span>
                            <h3 className="mt-4 font-display font-bold text-white text-lg">{s.title}</h3>
                            <p className="mt-2 text-sm text-slate-400 leading-relaxed">{s.desc}</p>
                            <span className="mt-4 inline-block rounded-full bg-brand/15 text-brand text-xs font-semibold px-3 py-1">
                                {s.badge}
                            </span>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
