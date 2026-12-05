import React from 'react';
import { Zap, Shield, BarChart3, Radio } from 'lucide-react';
import oracleLogo from './assets/oracle_logo.png';

export function ClientDisconnectedView({ t }) {
    return (
        <div className="h-full w-full relative overflow-hidden bg-[#07090e] flex flex-col font-sans select-none">
            {/* Refined ambient radial aura */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[420px] bg-blue-500/[0.09] rounded-full blur-[130px]" />
                <div className="absolute bottom-0 right-1/4 w-[480px] h-[320px] bg-indigo-500/[0.06] rounded-full blur-[120px]" />
                <div
                    className="absolute inset-0 opacity-[0.025]"
                    style={{
                        backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)',
                        backgroundSize: '28px 28px'
                    }}
                />
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-10 z-10 max-w-4xl w-full mx-auto">
                {/* Main Hero Card */}
                <div className="w-full rounded-3xl bg-[#0d111a]/85 backdrop-blur-2xl border border-white/[0.08] shadow-[0_30px_90px_rgba(0,0,0,0.65)] p-8 md:p-10 relative overflow-hidden">
                    <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />

                    <div className="flex flex-col items-center text-center">
                        <div className="relative mb-5 flex items-center justify-center">
                            <div className="absolute w-28 h-28 rounded-full bg-blue-500/15 blur-2xl pointer-events-none" />
                            <img
                                src={oracleLogo}
                                alt="Oracle"
                                className="relative w-24 h-24 md:w-28 md:h-28 object-contain drop-shadow-[0_0_24px_rgba(59,130,246,0.35)]"
                            />
                        </div>

                        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/10 mb-5">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
                            </span>
                            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                                {t('disconnected') || "En attente du client LoL"}
                            </span>
                        </div>

                        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white mb-3">
                            Analyse Live &amp; Coaching IA
                        </h1>
                        <p className="text-sm md:text-[15px] text-gray-400 max-w-lg leading-relaxed mb-7">
                            {t('launch_game_desc') || "Lancez votre client League of Legends pour synchroniser vos runes, votre partie en cours et vos gains de LP en temps réel."}
                        </p>

                        <div className="flex items-center justify-center mb-8">
                            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs font-semibold text-gray-400">
                                <Radio size={14} className="text-blue-400 animate-pulse" />
                                <span>Détection automatique toutes les 2s</span>
                            </div>
                        </div>
                    </div>

                    {/* Feature Modules Strip */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-white/[0.06]">
                        {[
                            {
                                icon: <Zap size={18} className="text-sky-400" />,
                                accent: 'bg-sky-500/10 border-sky-500/20',
                                title: 'Live Game & Draft',
                                desc: 'Scouting des alliés/adversaires, runes optimales et import auto en champ select.'
                            },
                            {
                                icon: <Shield size={18} className="text-indigo-400" />,
                                accent: 'bg-indigo-500/10 border-indigo-500/20',
                                title: 'Coach Vocal & Post-Game',
                                desc: 'Analyse détaillée des builds, objectifs et conseils tactiques à la voix.'
                            },
                            {
                                icon: <BarChart3 size={18} className="text-emerald-400" />,
                                accent: 'bg-emerald-500/10 border-emerald-500/20',
                                title: 'Suivi LP & Historique',
                                desc: 'Courbe de rang précise, séries de victoires et impact réel par rôle.'
                            }
                        ].map((f, i) => (
                            <div
                                key={i}
                                className="rounded-2xl bg-white/[0.025] hover:bg-white/[0.045] border border-white/[0.06] p-4 flex flex-col gap-2.5 transition-colors"
                            >
                                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${f.accent}`}>
                                    {f.icon}
                                </div>
                                <h3 className="text-xs font-bold text-white uppercase tracking-wider">{f.title}</h3>
                                <p className="text-xs text-gray-400 leading-relaxed">{f.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
