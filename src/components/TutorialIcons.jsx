import React from 'react';

const FLAT_CATEGORY_SPECS = {
  basics: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FDE68A',
    draw: (p, a) => (
      <>
        <ellipse cx="16" cy="22" rx="9" ry="3.5" fill={p} />
        <path d="M7 18.5v3.5c0 1.93 4.03 3.5 9 3.5s9-1.57 9-3.5v-3.5H7z" fill={p} />
        <ellipse cx="16" cy="18.5" rx="9" ry="3.5" fill={a} />
        <path d="M7 13.5V17c0 1.93 4.03 3.5 9 3.5s9-1.57 9-3.5v-3.5H7z" fill={p} />
        <ellipse cx="16" cy="13.5" rx="9" ry="3.5" fill={a} />
        <ellipse cx="16" cy="9.5" rx="7.5" ry="3" fill={p} />
      </>
    )
  },
  objectives: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#10B981',
    accent: '#A7F3D0',
    draw: (p, a) => (
      <>
        <path d="M16 4L7 12l4 4-4 10h18l-4-10 4-4-9-8z" fill={p} />
        <path d="M16 9l-3.5 4.5L16 20l3.5-6.5L16 9z" fill={a} />
        <rect x="9" y="25" width="14" height="3" rx="1.5" fill={a} />
      </>
    )
  },
  mechanics: {
    tile: 'bg-blue-500/15 border-blue-400/25',
    primary: '#3B82F6',
    accent: '#BFDBFE',
    draw: (p, a) => (
      <>
        <path d="M25 5l-5 1.5-10 10 3.5 3.5 10-10L25 5z" fill={a} />
        <path d="M7 5l1.5 5 10 10 3.5-3.5-10-10L7 5z" fill={p} />
        <rect x="5" y="21" width="6" height="3" rx="1.2" transform="rotate(-45 8 22.5)" fill={p} />
        <rect x="21" y="21" width="6" height="3" rx="1.2" transform="rotate(45 24 22.5)" fill={a} />
      </>
    )
  },
  roles: {
    tile: 'bg-violet-500/15 border-violet-400/25',
    primary: '#8B5CF6',
    accent: '#DDD6FE',
    draw: (p, a) => (
      <>
        <rect x="5" y="5" width="22" height="22" rx="4" fill={p} opacity="0.28" />
        <path d="M7 18V7h11v4H11v7H7z" fill={p} />
        <path d="M25 14v11H14v-4h7v-7h4z" fill={p} />
        <path d="M9 23L23 9" stroke={a} strokeWidth="4" strokeLinecap="round" />
      </>
    )
  },
  equipment: {
    tile: 'bg-pink-500/15 border-pink-400/25',
    primary: '#EC4899',
    accent: '#FBCFE8',
    draw: (p, a) => (
      <>
        <path d="M16 4L6 8.5v7.8c0 6.1 4.2 10.2 10 12.2 5.8-2 10-6.1 10-12.2V8.5L16 4z" fill={p} />
        <path d="M17.5 9L12 16.5h4.2L14.5 23l5.5-7.5h-4.2L17.5 9z" fill={a} />
      </>
    )
  },
  strategy: {
    tile: 'bg-cyan-500/15 border-cyan-400/25',
    primary: '#06B6D4',
    accent: '#A5F3FC',
    draw: (p, a) => (
      <>
        <path d="M6 10l5.5 5 4.5-7 4.5 7 5.5-5-2 13H8L6 10z" fill={p} />
        <circle cx="6" cy="9" r="2" fill={a} />
        <circle cx="16" cy="7" r="2.2" fill={a} />
        <circle cx="26" cy="9" r="2" fill={a} />
        <rect x="7" y="24" width="18" height="3.5" rx="1.5" fill={a} />
      </>
    )
  }
};

const FLAT_TUTORIAL_SPECS = {
  // Bases & Économie
  cs: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FDE68A',
    draw: (p, a) => (
      <>
        <path d="M6 19.5c0 2.2 4.5 4 10 4s10-1.8 10-4v3c0 2.2-4.5 4-10 4s-10-1.8-10-4v-3z" fill={p} />
        <path d="M6 14.5c0 2.2 4.5 4 10 4s10-1.8 10-4v3c0 2.2-4.5 4-10 4s-10-1.8-10-4v-3z" fill={p} />
        <ellipse cx="16" cy="14" rx="10" ry="3.8" fill={a} />
        <path d="M8 9c0 1.9 3.6 3.2 8 3.2s8-1.3 8-3.2v3c0 1.9-3.6 3.2-8 3.2s-8-1.3-8-3.2V9z" fill={p} />
        <ellipse cx="16" cy="9" rx="8" ry="3.2" fill={a} />
      </>
    )
  },
  kda: {
    tile: 'bg-rose-500/15 border-rose-400/25',
    primary: '#F43F5E',
    accent: '#FFE4E6',
    draw: (p, a) => (
      <>
        <path d="M16 4C10.5 4 6 8.2 6 13.5c0 3.3 1.7 6.1 4.2 7.7V25a2 2 0 002 2h7.6a2 2 0 002-2v-3.8C24.3 19.6 26 16.8 26 13.5 26 8.2 21.5 4 16 4z" fill={p} />
        <circle cx="12" cy="14" r="2.3" fill={a} />
        <circle cx="20" cy="14" r="2.3" fill={a} />
        <rect x="12" y="21.5" width="2" height="3.5" rx="0.8" fill={a} />
        <rect x="15" y="21.5" width="2" height="3.5" rx="0.8" fill={a} />
        <rect x="18" y="21.5" width="2" height="3.5" rx="0.8" fill={a} />
      </>
    )
  },
  xp: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#10B981',
    accent: '#A7F3D0',
    draw: (p, a) => (
      <>
        <path d="M16 5l9 8h-5.5v13h-7V13H7l9-8z" fill={p} />
        <path d="M16 10l4.5 4h-3v8h-3v-8h-3l4.5-4z" fill={a} />
        <rect x="6" y="25" width="20" height="3" rx="1.5" fill={a} />
      </>
    )
  },
  scaling: {
    tile: 'bg-violet-500/15 border-violet-400/25',
    primary: '#8B5CF6',
    accent: '#DDD6FE',
    draw: (p, a) => (
      <>
        <rect x="5" y="19" width="5" height="8" rx="1.5" fill={p} />
        <rect x="13.5" y="14" width="5" height="13" rx="1.5" fill={p} />
        <rect x="22" y="8" width="5" height="19" rx="1.5" fill={a} />
        <path d="M6 14L17 8l2 2 6-5" stroke={a} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )
  },
  tempo_recall: {
    tile: 'bg-sky-500/15 border-sky-400/25',
    primary: '#0EA5E9',
    accent: '#BAE6FD',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="16" r="11" fill={p} />
        <circle cx="16" cy="16" r="7.5" fill="#0F172A" />
        <path d="M16 10.5v6l4 2.5" stroke={a} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="1.8" fill={a} />
      </>
    )
  },
  gold_efficiency: {
    tile: 'bg-yellow-500/15 border-yellow-400/25',
    primary: '#EAB308',
    accent: '#FEF08A',
    draw: (p, a) => (
      <>
        <polygon points="10,6 22,6 27,13 16,27 5,13" fill={p} />
        <polygon points="10,6 22,6 19,13 13,13" fill={a} />
        <polygon points="13,13 19,13 16,27" fill={a} opacity="0.6" />
      </>
    )
  },
  plates_bounties: {
    tile: 'bg-orange-500/15 border-orange-400/25',
    primary: '#F97316',
    accent: '#FFEDD5',
    draw: (p, a) => (
      <>
        <path d="M8 6h4v3h2.5V6h3v3H20V6h4v7l-2 2v12H10V15l-2-2V6z" fill={p} />
        <rect x="9" y="17" width="14" height="3.2" rx="1" fill={a} />
        <rect x="9" y="21.8" width="14" height="3.2" rx="1" fill={a} />
      </>
    )
  },

  // Objectifs & Carte
  baron: {
    tile: 'bg-purple-500/15 border-purple-400/25',
    primary: '#A855F7',
    accent: '#F3E8FF',
    draw: (p, a) => (
      <>
        <path d="M5 7l4.5 9L16 9l6.5 7L27 7l-2 16a3 3 0 01-3 3H10a3 3 0 01-3-3L5 7z" fill={p} />
        <circle cx="12" cy="18.5" r="1.8" fill={a} />
        <circle cx="16" cy="16" r="2" fill={a} />
        <circle cx="20" cy="18.5" r="1.8" fill={a} />
      </>
    )
  },
  dragons: {
    tile: 'bg-red-500/15 border-red-400/25',
    primary: '#EF4444',
    accent: '#FECACA',
    draw: (p, a) => (
      <>
        <path d="M16 5c4 2 9 3 10 9-2.5-.5-4.5 0-6 2 2.5 1 4 3.5 3.5 7-3-1-5.5 1-7.5 4-2-3-4.5-5-7.5-4C8 19.5 9.5 17 12 16c-1.5-2-3.5-2.5-6-2 1-6 6-7 10-9z" fill={p} />
        <path d="M16 10l-3 5.5L16 21l3-5.5L16 10z" fill={a} />
      </>
    )
  },
  elder: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FEF9C3',
    draw: (p, a) => (
      <>
        <path d="M16 4l3.5 5 5.5-2.5-1.5 6.5 4.5 4-5.5 2L20 26l-4-2-4 2-2.5-7L4 17l4.5-4L7 6.5 12.5 9 16 4z" fill={p} />
        <circle cx="16" cy="16" r="4.5" fill={a} />
      </>
    )
  },
  herald: {
    tile: 'bg-fuchsia-500/15 border-fuchsia-400/25',
    primary: '#C084FC',
    accent: '#FAE8FF',
    draw: (p, a) => (
      <>
        <path d="M5 16c2.8-5.8 7-8.5 11-8.5S24.2 10.2 27 16c-2.8 5.8-7 8.5-11 8.5S7.8 21.8 5 16z" fill={p} />
        <circle cx="16" cy="16" r="5" fill="#1E1B4B" />
        <path d="M16 11.5l2 4.5-2 4.5-2-4.5 2-4.5z" fill={a} />
      </>
    )
  },
  grubs: {
    tile: 'bg-violet-500/15 border-violet-400/25',
    primary: '#8B5CF6',
    accent: '#EDE9FE',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="9.5" r="4.5" fill={a} />
        <circle cx="9.5" cy="21" r="4.5" fill={p} />
        <circle cx="22.5" cy="21" r="4.5" fill={p} />
        <circle cx="16" cy="9.5" r="1.6" fill={p} />
        <circle cx="9.5" cy="21" r="1.6" fill={a} />
        <circle cx="22.5" cy="21" r="1.6" fill={a} />
      </>
    )
  },
  scuttle: {
    tile: 'bg-teal-500/15 border-teal-400/25',
    primary: '#14B8A6',
    accent: '#CCFBF1',
    draw: (p, a) => (
      <>
        <ellipse cx="16" cy="18" rx="7.5" ry="5.5" fill={p} />
        <path d="M9 14C6 11 5.5 7 9.5 5.5c.8 2.5 2 3.5 3.5 4.5" fill={a} />
        <path d="M23 14c3-3 3.5-7-.5-8.5-.8 2.5-2 3.5-3.5 4.5" fill={a} />
        <circle cx="13.5" cy="16.5" r="1.4" fill={a} />
        <circle cx="18.5" cy="16.5" r="1.4" fill={a} />
      </>
    )
  },
  atakhan: {
    tile: 'bg-rose-500/15 border-rose-400/25',
    primary: '#E11D48',
    accent: '#FFE4E6',
    draw: (p, a) => (
      <>
        <path d="M7 6c0 4 1.5 7 4 8.5L12 27h8l1-12.5C23.5 13 25 10 25 6c-3 2-5.5 3.5-9 3.5S10 8 7 6z" fill={p} />
        <polygon points="12,15 15,17 12,19" fill={a} />
        <polygon points="20,15 17,17 20,19" fill={a} />
        <path d="M16 18.5l2.5 5.5h-5l2.5-5.5z" fill={a} />
      </>
    )
  },
  objective_setup: {
    tile: 'bg-pink-500/15 border-pink-400/25',
    primary: '#EC4899',
    accent: '#FCE7F3',
    draw: (p, a) => (
      <>
        <path d="M16 5l6 7-6 14-6-14 6-7z" fill={p} />
        <circle cx="16" cy="12" r="3" fill={a} />
        <path d="M8 22h16" stroke={a} strokeWidth="2.5" strokeLinecap="round" />
      </>
    )
  },
  inhibitors: {
    tile: 'bg-blue-500/15 border-blue-400/25',
    primary: '#3B82F6',
    accent: '#DBEAFE',
    draw: (p, a) => (
      <>
        <polygon points="16,4 25,9.5 25,20.5 16,26 7,20.5 7,9.5" fill={p} />
        <polygon points="16,8.5 21,15 16,21.5 11,15" fill={a} />
        <rect x="6" y="25" width="20" height="3" rx="1.5" fill={a} />
      </>
    )
  },

  // Mécaniques & Macro
  kiting: {
    tile: 'bg-cyan-500/15 border-cyan-400/25',
    primary: '#06B6D4',
    accent: '#CFFAFE',
    draw: (p, a) => (
      <>
        <path d="M11 6c7.5 1 11 5.5 11 10s-3.5 9-11 10" stroke={p} strokeWidth="3.8" strokeLinecap="round" fill="none" />
        <path d="M11 6v20" stroke={a} strokeWidth="2" strokeLinecap="round" />
        <path d="M6 16h19" stroke={a} strokeWidth="2.8" strokeLinecap="round" />
        <polygon points="27,16 21,12.5 21,19.5" fill={a} />
      </>
    )
  },
  freeze: {
    tile: 'bg-sky-500/15 border-sky-400/25',
    primary: '#38BDF8',
    accent: '#E0F2FE',
    draw: (p, a) => (
      <>
        <path d="M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22" stroke={p} strokeWidth="3.2" strokeLinecap="round" />
        <polygon points="16,10 21.2,13 21.2,19 16,22 10.8,19 10.8,13" fill={a} />
      </>
    )
  },
  prio: {
    tile: 'bg-orange-500/15 border-orange-400/25',
    primary: '#F97316',
    accent: '#FFEDD5',
    draw: (p, a) => (
      <>
        <path d="M6 8l7 8-7 8h5l7-8-7-8H6z" fill={p} />
        <path d="M15 8l7 8-7 8h5l7-8-7-8h-5z" fill={a} />
      </>
    )
  },
  peel: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#10B981',
    accent: '#D1FAE5',
    draw: (p, a) => (
      <>
        <path d="M16 4L6 8.5v7.5c0 6.2 4.3 10.5 10 12.5 5.7-2 10-6.3 10-12.5V8.5L16 4z" fill={p} />
        <rect x="14.2" y="10" width="3.6" height="12" rx="1.2" fill={a} />
        <rect x="10" y="14.2" width="12" height="3.6" rx="1.2" fill={a} />
      </>
    )
  },
  trading: {
    tile: 'bg-rose-500/15 border-rose-400/25',
    primary: '#F43F5E',
    accent: '#FFE4E6',
    draw: (p, a) => (
      <>
        <path d="M6 12h12v-4l8 6-8 6v-4H6v-4z" fill={p} />
        <path d="M26 20H14v4l-8-6 8-6v4h12v4z" fill={a} />
      </>
    )
  },
  vision: {
    tile: 'bg-yellow-500/15 border-yellow-400/25',
    primary: '#EAB308',
    accent: '#FEF9C3',
    draw: (p, a) => (
      <>
        <path d="M4 16c3-6 7.5-9 12-9s9 3 12 9c-3 6-7.5 9-12 9S7 22 4 16z" fill={p} />
        <circle cx="16" cy="16" r="5" fill="#1E293B" />
        <circle cx="16" cy="16" r="2.5" fill={a} />
      </>
    )
  },
  cc: {
    tile: 'bg-purple-500/15 border-purple-400/25',
    primary: '#8B5CF6',
    accent: '#EDE9FE',
    draw: (p, a) => (
      <>
        <path d="M10.5 14v-3.5a5.5 5.5 0 0111 0V14" stroke={a} strokeWidth="3.4" strokeLinecap="round" fill="none" />
        <rect x="7" y="14" width="18" height="13" rx="3.5" fill={p} />
        <circle cx="16" cy="19.5" r="2.2" fill={a} />
        <rect x="14.8" y="20.5" width="2.4" height="3.5" rx="1" fill={a} />
      </>
    )
  },
  slowpush: {
    tile: 'bg-teal-500/15 border-teal-400/25',
    primary: '#14B8A6',
    accent: '#CCFBF1',
    draw: (p, a) => (
      <>
        <rect x="5" y="8" width="10" height="4" rx="2" fill={p} />
        <rect x="5" y="14" width="13" height="4" rx="2" fill={p} />
        <rect x="5" y="20" width="16" height="4" rx="2" fill={a} />
        <path d="M21 10l6 6-6 6v-4h-3v-4h3v-4z" fill={a} />
      </>
    )
  },
  spacing: {
    tile: 'bg-blue-500/15 border-blue-400/25',
    primary: '#3B82F6',
    accent: '#DBEAFE',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="16" r="10.5" stroke={p} strokeWidth="3" fill="none" />
        <circle cx="16" cy="16" r="3" fill={a} />
        <path d="M4 16l4-3v6l-4-3zM28 16l-4-3v6l4-3z" fill={a} />
      </>
    )
  },
  tower_dive: {
    tile: 'bg-red-500/15 border-red-400/25',
    primary: '#EF4444',
    accent: '#FEE2E2',
    draw: (p, a) => (
      <>
        <path d="M18 13h8v14H15l3-14z" fill={p} opacity="0.5" />
        <path d="M6 7l10 10" stroke={a} strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="18,19 10,17 16,11" fill={a} />
        <rect x="19" y="7" width="6" height="4" rx="1" fill={p} />
      </>
    )
  },
  jungle_tracking: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#10B981',
    accent: '#D1FAE5',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="16" r="11" fill={p} opacity="0.28" />
        <circle cx="16" cy="16" r="9.5" stroke={p} strokeWidth="2.8" fill="none" />
        <polygon points="20,12 17,19 12,20 15,13" fill={a} />
        <circle cx="16" cy="16" r="1.5" fill={p} />
      </>
    )
  },
  splitpush_macro: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FEF3C7',
    draw: (p, a) => (
      <>
        <path d="M6 24V12l10-6M6 24h16" stroke={p} strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <polygon points="21,6 15,5 17,10" fill={a} />
        <polygon points="27,24 21,21 21,27" fill={a} />
        <circle cx="6" cy="24" r="3" fill={a} />
      </>
    )
  },
  roaming: {
    tile: 'bg-cyan-500/15 border-cyan-400/25',
    primary: '#0EA5E9',
    accent: '#E0F2FE',
    draw: (p, a) => (
      <>
        <path d="M7 23C7 13 13 9 23 9" stroke={p} strokeWidth="4" strokeLinecap="round" fill="none" />
        <polygon points="27,9 20,5 20,13" fill={a} />
        <circle cx="7" cy="23" r="3.2" fill={a} />
      </>
    )
  },
  invade_lvl1: {
    tile: 'bg-rose-500/15 border-rose-400/25',
    primary: '#FB7185',
    accent: '#FFE4E6',
    draw: (p, a) => (
      <>
        <polygon points="16,4 27,25 5,25" fill={p} />
        <rect x="14.5" y="11" width="3" height="7.5" rx="1.2" fill={a} />
        <circle cx="16" cy="21.8" r="1.7" fill={a} />
      </>
    )
  },

  // Rôles & Statistiques
  top: {
    tile: 'bg-orange-500/15 border-orange-400/25',
    primary: '#F97316',
    accent: '#475569',
    draw: (p, a) => (
      <>
        <path d="M6 22V6h16v4.5H10.5V22H6z" fill={p} />
        <path d="M26 10v16H10v-4.5h11.5V10H26z" fill={a} />
        <rect x="13" y="13" width="6" height="6" rx="1" fill={a} />
      </>
    )
  },
  jungle: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#22C55E',
    accent: '#BBF7D0',
    draw: (p, a) => (
      <>
        <path d="M16 5c3.5 5 3.5 11 0 18-3.5-7-3.5-13 0-18z" fill={a} />
        <path d="M6 12c5 1 8.5 5.5 9 12-5-2-8-6.5-9-12z" fill={p} />
        <path d="M26 12c-5 1-8.5 5.5-9 12 5-2 8-6.5 9-12z" fill={p} />
      </>
    )
  },
  mid: {
    tile: 'bg-sky-500/15 border-sky-400/25',
    primary: '#38BDF8',
    accent: '#475569',
    draw: (p, a) => (
      <>
        <path d="M6 16V6h10v4H10v6H6zM26 16v10H16v-4h6v-6h4z" fill={a} />
        <path d="M8 24L24 8" stroke={p} strokeWidth="5" strokeLinecap="round" />
      </>
    )
  },
  adc: {
    tile: 'bg-red-500/15 border-red-400/25',
    primary: '#EF4444',
    accent: '#475569',
    draw: (p, a) => (
      <>
        <path d="M6 22V6h16v4.5H10.5V22H6z" fill={a} />
        <path d="M26 10v16H10v-4.5h11.5V10H26z" fill={p} />
        <rect x="13" y="13" width="6" height="6" rx="1" fill={a} />
      </>
    )
  },
  support: {
    tile: 'bg-teal-500/15 border-teal-400/25',
    primary: '#14B8A6',
    accent: '#CCFBF1',
    draw: (p, a) => (
      <>
        <path d="M5 10l7 2v5L5 14v-4zm22 0l-7 2v5l7-3v-4z" fill={p} />
        <circle cx="16" cy="9.5" r="2.8" fill={a} />
        <path d="M12.5 14h7l-1.5 12h-4l-1.5-12z" fill={a} />
      </>
    )
  },
  stats_penetration: {
    tile: 'bg-purple-500/15 border-purple-400/25',
    primary: '#A855F7',
    accent: '#F3E8FF',
    draw: (p, a) => (
      <>
        <path d="M15 5L8 8.5v7c0 4.5 2.5 8 6.5 10l.5-20.5z" fill={p} />
        <path d="M17.5 5l6.5 3.5v7c0 4.5-2.5 8-6.5 10V5z" fill={p} opacity="0.5" />
        <path d="M6 22L25 7" stroke={a} strokeWidth="3.2" strokeLinecap="round" />
        <polygon points="27,5.5 21,6.5 25,11" fill={a} />
      </>
    )
  },

  // Spécial : Objets & Sorts
  summoners: {
    tile: 'bg-yellow-500/15 border-yellow-400/25',
    primary: '#FACC15',
    accent: '#FEF9C3',
    draw: (p, a) => (
      <>
        <polygon points="18,4 8,17.5 15,17.5 13.5,28 24,14 17,14" fill={p} />
        <polygon points="17.5,7.5 11.5,16 16,16" fill={a} />
      </>
    )
  },
  anti_tank: {
    tile: 'bg-orange-500/15 border-orange-400/25',
    primary: '#F97316',
    accent: '#FFEDD5',
    draw: (p, a) => (
      <>
        <path d="M16 5L7 9.5v7.5c0 5.5 3.8 9.2 9 11 5.2-1.8 9-5.5 9-11V9.5L16 5z" fill={p} />
        <rect x="14.5" y="4" width="3" height="23" rx="1" transform="rotate(28 16 15.5)" fill={a} />
      </>
    )
  },
  anti_heal: {
    tile: 'bg-red-500/15 border-red-400/25',
    primary: '#EF4444',
    accent: '#FECACA',
    draw: (p, a) => (
      <>
        <path d="M16 26S6 19.6 6 12.2C6 8.5 8.8 6 12 6c2 0 3.4 1 4 2.3C16.6 7 18 6 20 6c3.2 0 6 2.5 6 6.2C26 19.6 16 26 16 26z" fill={p} />
        <path d="M8 24L24 8" stroke={a} strokeWidth="3.5" strokeLinecap="round" />
      </>
    )
  },
  demolish: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FEF3C7',
    draw: (p, a) => (
      <>
        <rect x="6" y="18" width="9" height="8" rx="1.5" fill={p} />
        <rect x="17" y="18" width="9" height="8" rx="1.5" fill={p} opacity="0.65" />
        <path d="M11 7h10l3 5-5 4h-6l-5-4 3-5z" fill={a} />
      </>
    )
  },
  tenacity_cc: {
    tile: 'bg-indigo-500/15 border-indigo-400/25',
    primary: '#6366F1',
    accent: '#E0E7FF',
    draw: (p, a) => (
      <>
        <rect x="5" y="11" width="9" height="10" rx="4.5" stroke={p} strokeWidth="3.2" fill="none" />
        <rect x="18" y="11" width="9" height="10" rx="4.5" stroke={a} strokeWidth="3.2" fill="none" />
        <path d="M16 6l-1.5 5M16 26l1.5-5" stroke={a} strokeWidth="2.5" strokeLinecap="round" />
      </>
    )
  },
  anti_ap_mr: {
    tile: 'bg-blue-500/15 border-blue-400/25',
    primary: '#3B82F6',
    accent: '#DBEAFE',
    draw: (p, a) => (
      <>
        <polygon points="16,4 26,10 26,22 16,28 6,22 6,10" fill={p} />
        <polygon points="16,8.5 22,12 22,20 16,23.5 10,20 10,12" fill={a} />
      </>
    )
  },
  boots_choice: {
    tile: 'bg-yellow-500/15 border-yellow-400/25',
    primary: '#EAB308',
    accent: '#FEF08A',
    draw: (p, a) => (
      <>
        <path d="M10 7h7v10h7a3 3 0 013 3v5H8V9a2 2 0 012-2z" fill={p} />
        <path d="M7 11l-3 1.5L7 14l-3 1.5L7 17" stroke={a} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <rect x="8" y="23" width="19" height="3" rx="1.2" fill={a} />
      </>
    )
  },

  // Draft, Teamfight & Endgame
  draft_comp: {
    tile: 'bg-cyan-500/15 border-cyan-400/25',
    primary: '#06B6D4',
    accent: '#CFFAFE',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="8" r="3" fill={a} />
        <circle cx="7.5" cy="14" r="3" fill={p} />
        <circle cx="24.5" cy="14" r="3" fill={p} />
        <circle cx="11" cy="24" r="3" fill={p} />
        <circle cx="21" cy="24" r="3" fill={p} />
        <circle cx="16" cy="16.5" r="2.2" fill={a} />
      </>
    )
  },
  teamfight_roles: {
    tile: 'bg-amber-500/15 border-amber-400/25',
    primary: '#F59E0B',
    accent: '#FEF3C7',
    draw: (p, a) => (
      <>
        <path d="M5 9l6 2.5v6c0 3.5-2.5 6-6 7.5V9z" fill={p} />
        <path d="M27 9l-6 2.5v6c0 3.5 2.5 6 6 7.5V9z" fill={p} />
        <polygon points="16,7 18.2,13.5 24,13.5 19.2,17.5 21,24 16,20 11,24 12.8,17.5 8,13.5 13.8,13.5" fill={a} />
      </>
    )
  },
  clutch_endgame: {
    tile: 'bg-emerald-500/15 border-emerald-400/25',
    primary: '#10B981',
    accent: '#A7F3D0',
    draw: (p, a) => (
      <>
        <polygon points="16,4 26,16 16,28 6,16" fill={p} />
        <polygon points="16,9 21.5,16 16,23 10.5,16" fill={a} />
      </>
    )
  },
  mental_consistency: {
    tile: 'bg-purple-500/15 border-purple-400/25',
    primary: '#8B5CF6',
    accent: '#EDE9FE',
    draw: (p, a) => (
      <>
        <circle cx="16" cy="16" r="11" fill={p} opacity="0.28" />
        <path d="M8 20l5-5 4 3 7-8" stroke={a} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <polygon points="26,8 20.5,8.5 25,13" fill={a} />
      </>
    )
  }
};

export function CategoryCustomIcon({ id, active }) {
  const spec = FLAT_CATEGORY_SPECS[id] || FLAT_CATEGORY_SPECS.basics;
  return (
    <span
      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
        active ? spec.tile : 'bg-white/[0.05] border-white/10'
      }`}
    >
      <svg viewBox="0 0 32 32" className="w-[18px] h-[18px]" aria-hidden="true">
        {spec.draw(spec.primary, spec.accent)}
      </svg>
    </span>
  );
}

export function TutorialCustomIcon({ id, size = 'card', className = '' }) {
  const spec = FLAT_TUTORIAL_SPECS[id] || FLAT_TUTORIAL_SPECS.cs;
  const isModal = size === 'modal';
  return (
    <div
      className={`flex items-center justify-center rounded-2xl border select-none shrink-0 transition-transform duration-200 ${
        isModal ? 'w-20 h-20 md:w-24 md:h-24' : 'w-16 h-16 sm:w-20 sm:h-20'
      } ${spec.tile} ${className}`}
    >
      <svg viewBox="0 0 32 32" className={isModal ? 'w-11 h-11 md:w-12 md:h-12' : 'w-9 h-9 sm:w-11 sm:h-11'} aria-hidden="true">
        {spec.draw(spec.primary, spec.accent)}
      </svg>
    </div>
  );
}
