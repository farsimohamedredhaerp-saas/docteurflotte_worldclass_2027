'use client';

import React, { useState, useCallback } from 'react';
import { IconTerminal, IconArrowUpRight } from '../../navigation/TechIcons';
import { SAMPLE_PROMPTS, type SamplePrompt } from '../constants';

export function TerminalSimulatorSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalOutput, setTerminalOutput] = useState<SamplePrompt | null>(null);

  const handleRunPrompt = useCallback((item: SamplePrompt) => {
    setTerminalInput(item.query);
    setTerminalOutput(item);
  }, []);

  return (
    <section className="py-16 md:py-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 mb-3">
              <IconTerminal size={12} />
              <span>{isAr ? 'مساعد الورشة الذكي بالدارجة والفصحى والفرنسية' : 'ASSISTANT D\'ATELIER MULTILINGUE & DIALECTAL'}</span>
            </div>
            <h3
              className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
              style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
            >
              {isAr
                ? 'توجيه فوري للميكانيكيين بلغتها الحقيقية في الميدان'
                : 'Assistant Vocal d\'Atelier en Langage Naturel & Dialectal'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 mb-6">
              {isAr
                ? 'يعمل محلياً 100% داخل خوادمكم دون إرسال أي معلومة إلى الخارج. يفهم مصطلحات الميكانيكيين باللهجة اليومية، ويرد فوراً في أقل من 50 ميلي ثانية بمواصفات المصنع الدقيقة (عزوم الربط، درجات اللزوجة، ومعايير الضغط).'
                : 'Exécuté localement sur le CPU du serveur sans aucune fuite vers le cloud. Il comprend le dialecte d\'atelier des mécaniciens et renvoie instantanément (< 50 ms) les spécifications officielles des constructeurs industriels.'}
            </p>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                {isAr ? 'جرّب استعلاماً واقعياً :' : 'Testez une requête réelle d\'atelier :'}
              </span>
              {SAMPLE_PROMPTS.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleRunPrompt(item)}
                  className="w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between transition-colors hover:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                  style={{
                    backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
                    borderColor: isLight ? '#E2E8F0' : '#1E293B',
                    color: isLight ? '#0F172A' : '#F8FAFC',
                  }}
                >
                  <div>
                    <span className="font-bold font-sans">{isAr ? item.labelAr : item.labelFr}</span>
                    <span className="block font-mono text-[11px] text-blue-500 mt-0.5">
                      « {item.query} »
                    </span>
                  </div>
                  <IconArrowUpRight size={14} className="text-slate-400" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div
            className="p-5 rounded-xl border font-mono text-xs shadow-2xl flex flex-col h-[340px] justify-between"
            style={{
              backgroundColor: '#090D16',
              borderColor: '#1E293B',
              color: '#F8FAFC',
            }}
            role="log"
            aria-live="polite"
          >
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-slate-800 text-[10px] text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="ml-2 font-bold text-slate-300">TERMINAL ATELIER SOUVERAIN (CPU 100% LOCAL)</span>
                </div>
                <span className="text-emerald-400 font-bold">&lt; 50 ms</span>
              </div>

              <div className="pt-4 space-y-3">
                <div className="text-slate-400">
                  &gt; Requête mécanicien :{' '}
                  <span className="text-sky-300 font-bold">
                    {terminalInput || SAMPLE_PROMPTS[0].query}
                  </span>
                </div>

                {terminalOutput ? (
                  <div className="p-3 rounded bg-slate-900 border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between text-emerald-400 text-[10px]">
                      <span>INTENTION : {terminalOutput.action}</span>
                      <span>LATENCE : {terminalOutput.latencyMs} ms</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed font-sans">{terminalOutput.details}</p>
                    <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                      {terminalOutput.rule}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded bg-slate-900 border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between text-emerald-400 text-[10px]">
                      <span>INTENTION : ANALYSE_VISCOSITÉ_HUILE</span>
                      <span>LATENCE : 18 ms</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed font-sans">
                      Viscosité cinématique nominale : 14.2 cSt. RUL estimée : 3 400 km selon la cinétique d&apos;Arrhenius. Aucune vidange immédiate requise.
                    </p>
                    <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                      Loi thermique d&apos;Arrhenius Ea/R=6500K
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="text-[10px] text-slate-400 border-t border-slate-800 pt-2 flex justify-between">
              <span>Moteur Déterministe d&apos;Intention Dialectale</span>
              <span className="text-emerald-400 font-bold">ZÉRO CLOUD EXTERNE</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

