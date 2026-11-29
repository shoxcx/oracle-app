import React from 'react';
import { Hammer, Clock } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export default function TrainingView({ panelClass }) {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center p-8 animate-page-enter">
      <div
        className={cn(
          'max-w-lg w-full rounded-3xl p-10 text-center border border-gray-200 dark:border-white/10 shadow-2xl relative overflow-hidden bg-white dark:bg-[#16161B]/90',
          panelClass
        )}
      >
        <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full bg-accent-primary/10 blur-3xl pointer-events-none" />
        <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 flex items-center justify-center shadow-lg">
          <Hammer className="text-accent-primary" size={34} />
        </div>
        <h2 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight mb-3">
          Work in progress...
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium leading-relaxed mb-6">
          Le module Training est en cours de refonte complète pour la méta actuelle (Saison 16 / 2026).
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs font-black uppercase tracking-widest text-accent-primary">
          <Clock size={14} />
          Bientôt disponible
        </div>
      </div>
    </div>
  );
}
