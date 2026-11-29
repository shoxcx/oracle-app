import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Sword, LayoutGrid, List, FileText, Activity, Shield, Zap, TrendingUp, Eye, Target, MousePointer2, Package, Clock, ChevronRight, Flame, BarChart2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import objDragon from './assets/obj_dragon.png';
import objHerald from './assets/obj_herald.png';
import objNash from './assets/obj_nash.png';
import objGrubs from './assets/obj_grubs.png';
import objTower from './assets/obj_tower.png';

const ROLE_SLOTS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const ROLE_ORDER = { TOP: 0, JUNGLE: 1, MIDDLE: 2, BOTTOM: 3, UTILITY: 4, UNKNOWN: 5 };
const ROLE_LABELS = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
const ROLE_SVG_URLS = {
    TOP: 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-top.svg',
    JUNGLE: 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-jungle.svg',
    MIDDLE: 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-middle.svg',
    BOTTOM: 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-bottom.svg',
    UTILITY: 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-utility.svg'
};

// Canonical primary/secondary role preferences to disambiguate blind/quickplay/swapped LCU matches
const CHAMP_ROLE_PREFS = {
    Aatrox: ['TOP', 'JUNGLE'], Ahri: ['MIDDLE'], Akali: ['MIDDLE', 'TOP'], Akshan: ['MIDDLE', 'TOP'],
    Alistar: ['UTILITY'], Ambessa: ['TOP', 'JUNGLE'], Amumu: ['JUNGLE', 'UTILITY'], Anivia: ['MIDDLE'],
    Annie: ['MIDDLE', 'UTILITY'], Aphelios: ['BOTTOM'], Ashe: ['BOTTOM', 'UTILITY'], AurelionSol: ['MIDDLE'],
    Aurora: ['MIDDLE', 'TOP'], Azir: ['MIDDLE'], Bard: ['UTILITY'], Belveth: ['JUNGLE'],
    Blitzcrank: ['UTILITY'], Brand: ['UTILITY', 'JUNGLE'], Braum: ['UTILITY'], Briar: ['JUNGLE'],
    Caitlyn: ['BOTTOM'], Camille: ['TOP'], Cassiopeia: ['MIDDLE'], Chogath: ['TOP', 'JUNGLE'],
    Corki: ['BOTTOM', 'MIDDLE'], Darius: ['TOP'], Diana: ['JUNGLE', 'MIDDLE'], Draven: ['BOTTOM'],
    DrMundo: ['TOP', 'JUNGLE'], Ekko: ['JUNGLE', 'MIDDLE'], Elise: ['JUNGLE', 'UTILITY'], Evelynn: ['JUNGLE'],
    Ezreal: ['BOTTOM'], Fiddlesticks: ['JUNGLE', 'UTILITY'], Fiora: ['TOP'], Fizz: ['MIDDLE'],
    Galio: ['MIDDLE', 'UTILITY'], Gangplank: ['TOP'], Garen: ['TOP'], Gnar: ['TOP'],
    Gragas: ['JUNGLE', 'TOP'], Graves: ['JUNGLE'], Gwen: ['TOP', 'JUNGLE'], Hecarim: ['JUNGLE'],
    Heimerdinger: ['UTILITY', 'MIDDLE'], Hwei: ['MIDDLE', 'UTILITY'], Illaoi: ['TOP'], Irelia: ['TOP', 'MIDDLE'],
    Ivern: ['JUNGLE'], Janna: ['UTILITY'], JarvanIV: ['JUNGLE'], Jax: ['TOP', 'JUNGLE'],
    Jayce: ['TOP', 'MIDDLE'], Jhin: ['BOTTOM'], Jinx: ['BOTTOM'], KSante: ['TOP'],
    Kaisa: ['BOTTOM'], Kalista: ['BOTTOM'], Karma: ['UTILITY', 'MIDDLE'], Karthus: ['JUNGLE'],
    Kassadin: ['MIDDLE'], Katarina: ['MIDDLE'], Kayle: ['TOP'], Kayn: ['JUNGLE'],
    Kennen: ['TOP'], Khazix: ['JUNGLE'], Kindred: ['JUNGLE'], Kled: ['TOP'],
    KogMaw: ['BOTTOM'], Leblanc: ['MIDDLE'], LeeSin: ['JUNGLE'], Leona: ['UTILITY'],
    Lillia: ['JUNGLE'], Lissandra: ['MIDDLE'], Lucian: ['BOTTOM'], Lulu: ['UTILITY'],
    Lux: ['UTILITY', 'MIDDLE'], Malphite: ['TOP', 'UTILITY'], Malzahar: ['MIDDLE'], Maokai: ['UTILITY', 'JUNGLE'],
    MasterYi: ['JUNGLE'], Mel: ['MIDDLE', 'UTILITY'], Milio: ['UTILITY'], MissFortune: ['BOTTOM'],
    MonkeyKing: ['JUNGLE', 'TOP'], Mordekaiser: ['TOP', 'JUNGLE'], Morgana: ['UTILITY', 'MIDDLE'], Naafiri: ['MIDDLE', 'JUNGLE'],
    Nami: ['UTILITY'], Nasus: ['TOP'], Nautilus: ['UTILITY'], Neeko: ['UTILITY', 'MIDDLE'],
    Nidalee: ['JUNGLE'], Nilah: ['BOTTOM'], Nocturne: ['JUNGLE'], Nunu: ['JUNGLE'],
    Olaf: ['JUNGLE', 'TOP'], Orianna: ['MIDDLE'], Ornn: ['TOP'], Pantheon: ['TOP', 'UTILITY'],
    Poppy: ['JUNGLE', 'TOP'], Pyke: ['UTILITY'], Qiyana: ['MIDDLE', 'JUNGLE'], Quinn: ['TOP'],
    Rakan: ['UTILITY'], Rammus: ['JUNGLE'], RekSai: ['JUNGLE'], Rell: ['UTILITY'],
    Renata: ['UTILITY'], Renekton: ['TOP'], Rengar: ['JUNGLE', 'TOP'], Riven: ['TOP'],
    Rumble: ['TOP'], Ryze: ['MIDDLE', 'TOP'], Samira: ['BOTTOM'], Sejuani: ['JUNGLE'],
    Senna: ['UTILITY', 'BOTTOM'], Seraphine: ['UTILITY', 'BOTTOM'], Sett: ['TOP', 'UTILITY'], Shaco: ['JUNGLE', 'UTILITY'],
    Shen: ['TOP', 'UTILITY'], Shyvana: ['JUNGLE'], Singed: ['TOP'], Sion: ['TOP'],
    Sivir: ['BOTTOM'], Skarner: ['JUNGLE', 'TOP'], Smolder: ['BOTTOM', 'MIDDLE'], Sona: ['UTILITY'],
    Soraka: ['UTILITY'], Swain: ['UTILITY', 'MIDDLE'], Sylas: ['MIDDLE', 'JUNGLE'], Syndra: ['MIDDLE'],
    TahmKench: ['TOP', 'UTILITY'], Taliyah: ['JUNGLE', 'MIDDLE'], Talon: ['MIDDLE', 'JUNGLE'], Taric: ['UTILITY'],
    Teemo: ['TOP'], Thresh: ['UTILITY'], Tristana: ['BOTTOM', 'MIDDLE'], Trundle: ['TOP', 'JUNGLE'],
    Tryndamere: ['TOP'], TwistedFate: ['MIDDLE', 'BOTTOM'], Twitch: ['BOTTOM'], Udyr: ['JUNGLE', 'TOP'],
    Urgot: ['TOP'], Varus: ['BOTTOM'], Vayne: ['BOTTOM', 'TOP'], Veigar: ['MIDDLE', 'BOTTOM'],
    Velkoz: ['UTILITY', 'MIDDLE'], Vex: ['MIDDLE'], Vi: ['JUNGLE'], Viego: ['JUNGLE'],
    Viktor: ['MIDDLE'], Vladimir: ['MIDDLE', 'TOP'], Volibear: ['JUNGLE', 'TOP'], Warwick: ['JUNGLE', 'TOP'],
    Xayah: ['BOTTOM'], Xerath: ['UTILITY', 'MIDDLE'], XinZhao: ['JUNGLE'], Yasuo: ['MIDDLE', 'TOP'],
    Yone: ['MIDDLE', 'TOP'], Yorick: ['TOP'], Yunara: ['BOTTOM'], Yuumi: ['UTILITY'],
    Zac: ['JUNGLE', 'TOP'], Zed: ['MIDDLE', 'JUNGLE'], Zeri: ['BOTTOM'], Ziggs: ['BOTTOM', 'MIDDLE'],
    Zilean: ['UTILITY'], Zoe: ['MIDDLE'], Zyra: ['UTILITY', 'JUNGLE']
};

const SUPPORT_QUEST_ITEMS = new Set([3850, 3851, 3853, 3854, 3855, 3857, 3858, 3859, 3860, 3862, 3863, 3864, 3865, 3866, 3867, 3869, 3870, 3871, 3876, 3877]);

function normalizeExplicitRole(raw) {
    const up = String(raw || '').toUpperCase().trim();
    if (up === 'TOP') return 'TOP';
    if (up === 'JUNGLE' || up === 'JGL') return 'JUNGLE';
    if (up === 'MIDDLE' || up === 'MID') return 'MIDDLE';
    if (up === 'BOTTOM' || up === 'BOT' || up === 'ADC') return 'BOTTOM';
    if (up === 'UTILITY' || up === 'SUPPORT' || up === 'SUP' || up === 'SUPPORTER') return 'UTILITY';
    return '';
}

function getParticipantRoleKey(p) {
    if (!p) return 'UNKNOWN';
    if (p._resolvedRole) return p._resolvedRole;
    const explicit = normalizeExplicitRole(p.teamPosition || p.individualPosition || p.position);
    if (explicit) return explicit;
    const tLane = String(p.timeline?.lane || '').toUpperCase();
    const tRole = String(p.timeline?.role || '').toUpperCase();
    if (tLane === 'JUNGLE' || p.spell1Id === 11 || p.spell2Id === 11) return 'JUNGLE';
    if (tLane === 'TOP') return 'TOP';
    if (tLane === 'MIDDLE' || tLane === 'MID') return 'MIDDLE';
    if (tRole.includes('SUPPORT') || tLane === 'UTILITY') return 'UTILITY';
    if (tLane === 'BOTTOM' || tLane === 'BOT') return tRole.includes('SUPPORT') ? 'UTILITY' : 'BOTTOM';
    return 'UNKNOWN';
}

/**
 * Solve 1-to-1 optimal role assignment for a 5-player team using explicit LCU positions,
 * Smite, Support quest items, CS heuristics, timeline hints, and champion canonical roles.
 */
function assignRolesForTeam(teamPlayers = [], champMetaMap = {}, durationSec = 1200) {
    if (!Array.isArray(teamPlayers) || teamPlayers.length === 0) return {};
    if (teamPlayers.length !== 5) {
        const res = {};
        teamPlayers.forEach(p => { res[p.participantId] = getParticipantRoleKey(p); });
        return res;
    }

    // Fast path: if all 5 players already carry distinct explicit roles AND aren't contradicting Smite
    const explicitRoles = teamPlayers.map(p => normalizeExplicitRole(p.teamPosition || p.individualPosition));
    const uniqueExplicit = new Set(explicitRoles.filter(Boolean));
    const hasMisassignedSmite = teamPlayers.some((p, i) => (p.spell1Id === 11 || p.spell2Id === 11) && explicitRoles[i] && explicitRoles[i] !== 'JUNGLE');
    if (uniqueExplicit.size === 5 && !hasMisassignedSmite) {
        const out = {};
        teamPlayers.forEach((p, i) => { out[p.participantId] = explicitRoles[i]; });
        return out;
    }

    const durMin = Math.max(1, durationSec / 60);
    const scores = teamPlayers.map((p) => {
        const s = p.stats || {};
        const totalCs = (s.totalMinionsKilled || 0) + (s.neutralMinionsKilled || 0);
        const csm = totalCs / durMin;
        const hasSmite = p.spell1Id === 11 || p.spell2Id === 11;
        const spells = [p.spell1Id, p.spell2Id];
        const hasSupItem = [0, 1, 2, 3, 4, 5, 6].some(idx => SUPPORT_QUEST_ITEMS.has(Number(s[`item${idx}`])));
        const ddMeta = champMetaMap[String(p.championId)] || {};
        const champSlug = normalizeChampName(ddMeta.id || p.championName || '');
        const prefs = CHAMP_ROLE_PREFS[champSlug] || [];
        const exp = normalizeExplicitRole(p.teamPosition || p.individualPosition);
        const tLane = String(p.timeline?.lane || '').toUpperCase();
        const tRole = String(p.timeline?.role || '').toUpperCase();
        const tags = ddMeta.tags || [];

        const row = {};
        ROLE_SLOTS.forEach(slot => {
            let sc = 0;
            if (exp === slot) sc += 110;
            if (slot === 'JUNGLE') {
                if (hasSmite) sc += 180;
                else sc -= 60;
            } else if (hasSmite) {
                sc -= 90;
            }
            if (slot === 'UTILITY') {
                if (hasSupItem) sc += 170;
                if (tRole.includes('SUPPORT') || tLane === 'UTILITY') sc += 80;
                if (!hasSmite && csm < 2.2) sc += 65;
                else if (csm > 4.5) sc -= 45;
                if (spells.includes(3)) sc += 25;
            }
            if (slot === 'BOTTOM') {
                if (tRole.includes('CARRY')) sc += 65;
                if (tLane === 'BOTTOM' && !hasSupItem) sc += 30;
                if (spells.includes(7) || spells.includes(21) || spells.includes(1)) sc += 25;
                if (tags.includes('Marksman')) sc += 40;
            }
            if (slot === 'TOP') {
                if (tLane === 'TOP') sc += 55;
                if (spells.includes(12)) sc += 25;
                if (tags.includes('Fighter') || tags.includes('Tank')) sc += 20;
            }
            if (slot === 'MIDDLE') {
                if (tLane === 'MIDDLE' || tLane === 'MID') sc += 55;
                if (tags.includes('Mage') || tags.includes('Assassin')) sc += 20;
            }
            if (prefs[0] === slot) sc += 90;
            else if (prefs[1] === slot) sc += 48;
            row[slot] = sc;
        });
        return row;
    });

    // Exact 5! = 120 permutation search guarantees optimal conflict-free matching
    let bestScore = -Infinity;
    let bestPerm = null;
    const used = [false, false, false, false, false];
    const current = [0, 0, 0, 0, 0];

    const permute = (playerIdx, accScore) => {
        if (playerIdx === 5) {
            if (accScore > bestScore) {
                bestScore = accScore;
                bestPerm = [...current];
            }
            return;
        }
        for (let rIdx = 0; rIdx < 5; rIdx++) {
            if (used[rIdx]) continue;
            used[rIdx] = true;
            current[playerIdx] = rIdx;
            permute(playerIdx + 1, accScore + scores[playerIdx][ROLE_SLOTS[rIdx]]);
            used[rIdx] = false;
        }
    };
    permute(0, 0);

    const assigned = {};
    teamPlayers.forEach((p, idx) => {
        assigned[p.participantId] = ROLE_SLOTS[bestPerm ? bestPerm[idx] : idx];
    });
    return assigned;
}

function sortTeamByRole(teamPlayers = []) {
    return [...teamPlayers].sort((a, b) => {
        const ra = ROLE_ORDER[getParticipantRoleKey(a)] ?? 5;
        const rb = ROLE_ORDER[getParticipantRoleKey(b)] ?? 5;
        if (ra !== rb) return ra - rb;
        return (a.participantId || 0) - (b.participantId || 0);
    });
}

function getRankCrestUrl(tier) {
    const t = String(tier || '').toLowerCase().trim();
    const valid = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'emerald', 'diamond', 'master', 'grandmaster', 'challenger'];
    const resolved = valid.includes(t) ? t : 'unranked';
    return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/${resolved}.svg`;
}

const SR_BLUE_TOWERS = [
    { x: 981, y: 10441 }, { x: 1512, y: 6699 }, { x: 1169, y: 4287 },
    { x: 5846, y: 6396 }, { x: 5048, y: 4812 }, { x: 3651, y: 3696 },
    { x: 10504, y: 1029 }, { x: 6919, y: 1483 }, { x: 4281, y: 1253 },
    { x: 1748, y: 2270 }, { x: 2177, y: 1807 }
];
const SR_RED_TOWERS = [
    { x: 4318, y: 13875 }, { x: 7943, y: 13411 }, { x: 10481, y: 13650 },
    { x: 8955, y: 8510 }, { x: 9767, y: 10113 }, { x: 11134, y: 11207 },
    { x: 13866, y: 4505 }, { x: 13327, y: 8226 }, { x: 13624, y: 10572 },
    { x: 12611, y: 13084 }, { x: 13052, y: 12612 }
];
const ARAM_BLUE_TOWERS = [{ x: 4300, y: 4300 }, { x: 3200, y: 3200 }, { x: 2400, y: 2400 }];
const ARAM_RED_TOWERS = [{ x: 7400, y: 7400 }, { x: 8500, y: 8500 }, { x: 9400, y: 9400 }];

function cn(...inputs) {
    return twMerge(clsx(inputs));
}

const normalizeChampName = (name) => {
    if (!name) return "Yasuo";
    let clean = name.replace(/['\s.&]/g, '');
    if (clean.length > 1) {
        clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    }
    const mapping = {
        'KhaZix': 'Khazix', 'KaiSa': 'Kaisa', 'BelVeth': 'Belveth', 'ChoGath': 'Chogath',
        'VelKoz': 'Velkoz', 'RekSai': 'RekSai', 'KSante': 'KSante', 'Wukong': 'MonkeyKing',
        'NunuWillump': 'Nunu', 'Nunu': 'Nunu', 'NunuandWillump': 'Nunu', 'RenataGlasc': 'Renata', 'LeBlanc': 'Leblanc',
        'DrMundo': 'DrMundo', 'Mundo': 'DrMundo', 'MasterYi': 'MasterYi', 'TahmKench': 'TahmKench',
        'JarvanIV': 'JarvanIV', 'FiddleSticks': 'Fiddlesticks', 'MonkeyKing': 'MonkeyKing',
        'KogMaw': 'KogMaw', 'XinZhao': 'XinZhao', 'LeeSin': 'LeeSin', 'Seraphine': 'Seraphine'
    };
    return mapping[clean] || clean;
};

const SPELL_MAP = {
    1: "SummonerBoost", 3: "SummonerExhaust", 4: "SummonerFlash", 6: "SummonerHaste",
    7: "SummonerHeal", 11: "SummonerSmite", 12: "SummonerTeleport", 13: "SummonerMana",
    14: "SummonerDot", 21: "SummonerBarrier", 30: "SummonerPoroRecall", 31: "SummonerPoroThrow",
    32: "SummonerSnowball", 39: "SummonerSnowURFSnowball_Mark", 54: "Summoner_UltBookPlaceholder"
};

export function MatchDetailsModal({ game: initialGame, isOpen, onClose, userRank, selfPuuid: propPuuid, onSearch, t }) {
    const [activeTab, setActiveTab] = useState('General');
    const [runeMap, setRuneMap] = useState({});
    const [champMetaMap, setChampMetaMap] = useState({});
    const [ddragonVersion, setDdragonVersion] = useState("16.23.1");
    const [loadingFull, setLoadingFull] = useState(false);
    const [fullGame, setFullGame] = useState(null);
    const [timeline, setTimeline] = useState(null);
    const [playerRanks, setPlayerRanks] = useState({});

    // Robust identity, objective stats & optimal 1-to-1 role extraction
    const displayData = (fullGame && fullGame.participants) ? fullGame : initialGame;
    const participants = useMemo(() => {
        const parts = displayData?.participants || [];
        const identities = displayData?.participantIdentities || [];
        const normalized = parts.map(p => {
            const identity = identities.find(i => i.participantId === p.participantId);
            const puuid = p.puuid || identity?.player?.puuid || p.identity?.player?.puuid || identity?.player?.currentPuuid;
            const ddMeta = champMetaMap[String(p.championId)] || {};
            const s = p.stats || {};
            const objDmg = s.totalDamageDealtToObjectives ?? s.damageDealtToObjectives ?? ((s.damageDealtToBuildings || 0) + (s.damageDealtToTurrets || 0)) ?? 0;
            const cleanStats = {
                ...s,
                win: s.win === 'Win' || s.win === true,
                totalMinionsKilled: s.totalMinionsKilled ?? s.minionsKilled ?? 0,
                neutralMinionsKilled: s.neutralMinionsKilled ?? 0,
                totalDamageDealtToChampions: s.totalDamageDealtToChampions ?? s.totalDamageDealtToChamps ?? s.physicalDamageDealtToChampions ?? 0,
                totalDamageDealtToObjectives: objDmg,
                damageDealtToObjectives: objDmg,
                goldEarned: s.goldEarned ?? s.goldEarnedTotal ?? 0,
                visionScore: s.visionScore ?? 0,
                wardsPlaced: s.wardsPlaced ?? s.wardsPlacedTotal ?? 0,
                wardsKilled: s.wardsKilled ?? 0,
                visionWardsBoughtInGame: s.visionWardsBoughtInGame ?? s.visionWardsBought ?? 0
            };
            return { ...p, championName: p.championName || ddMeta.id, identity, puuid, stats: cleanStats };
        });
        const durSec = displayData?.gameDuration || 1200;
        const blueRoles = assignRolesForTeam(normalized.filter(p => p.teamId === 100), champMetaMap, durSec);
        const redRoles = assignRolesForTeam(normalized.filter(p => p.teamId === 200), champMetaMap, durSec);
        return normalized.map(p => ({
            ...p,
            _resolvedRole: blueRoles[p.participantId] || redRoles[p.participantId] || getParticipantRoleKey(p)
        }));
    }, [displayData, champMetaMap]);

    const isExternal = useMemo(() => {
        if (!initialGame) return false;
        return initialGame.isExternal ||
            (initialGame.puuid && String(initialGame.puuid).startsWith('ext~')) ||
            String(initialGame.gameId).startsWith('ext~');
    }, [initialGame]);

    const matchRegion = useMemo(() => {
        if (!initialGame) return undefined;
        if (initialGame.region) return initialGame.region;
        const mapPlat = (raw) => {
            const p = String(raw || '').toUpperCase().split('_')[0];
            if (p.startsWith('EUW')) return 'EUW';
            if (p.startsWith('NA')) return 'NA';
            if (p.startsWith('KR')) return 'KR';
            if (p.startsWith('EUN')) return 'EUNE';
            if (p.startsWith('LA1')) return 'LAN';
            if (p.startsWith('LA2')) return 'LAS';
            if (p.startsWith('BR')) return 'BR';
            if (p.startsWith('TR')) return 'TR';
            if (p.startsWith('JP')) return 'JP';
            if (p.startsWith('OC')) return 'OCE';
            if (p.startsWith('RU')) return 'RU';
            if (p.startsWith('TW')) return 'TW';
            return undefined;
        };
        return mapPlat(initialGame.platformId) || mapPlat(initialGame.matchId) || undefined;
    }, [initialGame]);

    useEffect(() => {
        if (!isOpen || !initialGame?.gameId) {
            setFullGame(null);
            setTimeline(null);
            return;
        }

        if (isExternal) {
            if (initialGame.timeline) {
                setTimeline(initialGame.timeline);
            } else if (initialGame.matchId && window.ipcRenderer) {
                setTimeline(null);
                window.ipcRenderer.invoke('scraper:get-match-timeline', initialGame.matchId)
                    .then(conv => {
                        if (conv?.timeline) setTimeline(conv.timeline);
                        if (conv?.blueObj && conv?.redObj) {
                            setFullGame(prev => ({
                                ...(prev || initialGame),
                                teams: [
                                    { ...(initialGame.teams?.[0] || { teamId: 100 }), ...conv.blueObj },
                                    { ...(initialGame.teams?.[1] || { teamId: 200 }), ...conv.redObj }
                                ]
                            }));
                        }
                    })
                    .catch(() => {});
            } else {
                setTimeline(null);
            }
            if (initialGame.matchUrl) {
                setLoadingFull(true);
                window.ipcRenderer.invoke('scraper:get-match-details', initialGame.matchUrl)
                    .then(data => {
                        if (data && data.participants) {
                            setFullGame({
                                ...initialGame,
                                participants: data.participants,
                                participantIdentities: data.participantIdentities,
                                teams: data.teams || initialGame.teams
                            });
                            if (data.timeline) setTimeline(data.timeline);
                        } else {
                            setFullGame(initialGame);
                        }
                    })
                    .catch(() => {
                        setFullGame(initialGame);
                    })
                    .finally(() => setLoadingFull(false));
            } else {
                setFullGame(initialGame);
                setLoadingFull(false);
            }
            return;
        }

        setLoadingFull(true);
        Promise.all([
            window.ipcRenderer.invoke('lcu:get-game', initialGame.gameId).catch(e => { console.warn("[Modal] get-game fail", e); return null; }),
            window.ipcRenderer.invoke('lcu:get-timeline', initialGame.gameId).catch(e => { console.warn("[Modal] get-timeline fail", e); return null; })
        ])
            .then(([gameData, timelineData]) => {
                if (gameData) setFullGame(gameData);
                else setFullGame(initialGame);

                if (timelineData) {
                    const findFrames = (obj) => {
                        if (!obj) return null;
                        if (obj.frames && Array.isArray(obj.frames)) return obj;
                        if (obj.info?.frames && Array.isArray(obj.info.frames)) return obj.info;
                        if (obj.timeline?.frames && Array.isArray(obj.timeline.frames)) return obj.timeline;
                        if (obj.data?.frames && Array.isArray(obj.data.frames)) return obj.data;
                        return null;
                    };
                    const extractedTimeline = findFrames(timelineData) || timelineData;
                    setTimeline(extractedTimeline);
                } else {
                    setTimeline(null);
                }
            })
            .catch(err => {
                console.error("[Modal] Fatal Data Fetch Error:", err);
                setFullGame(initialGame);
            })
            .finally(() => setLoadingFull(false));
    }, [initialGame?.gameId, isOpen, isExternal]);

    useEffect(() => {
        const globalContent = document.getElementById('main-scroll-container');
        const containers = document.querySelectorAll('#profile-scroll-container');

        if (isOpen) {
            document.body.style.overflow = 'hidden';
            if (globalContent) globalContent.style.overflow = 'hidden';
            containers.forEach(c => c.style.overflow = 'hidden');
        } else {
            document.body.style.overflow = 'auto';
            if (globalContent) globalContent.style.overflow = 'auto';
            containers.forEach(c => c.style.overflow = 'auto');
        }

        return () => {
            document.body.style.overflow = 'auto';
            const gContainer = document.getElementById('main-scroll-container');
            if (gContainer) gContainer.style.overflow = 'auto';
            const containersQuery = document.querySelectorAll('#profile-scroll-container');
            containersQuery.forEach(c => c.style.overflow = 'auto');
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        fetch("https://ddragon.leagueoflegends.com/api/versions.json")
            .then(r => r.json())
            .then(vs => {
                const v = vs[0];
                setDdragonVersion(v);
                return Promise.all([
                    fetch(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/runesReforged.json`).then(r => r.json()),
                    fetch(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`).then(r => r.json()).catch(() => null)
                ]);
            })
            .then(([data, champJson]) => {
                const map = {};
                if (Array.isArray(data)) {
                    data.forEach(tree => {
                        map[tree.id] = tree.icon;
                        tree.slots.forEach(slot => slot.runes.forEach(rune => map[rune.id] = rune.icon));
                    });
                }
                setRuneMap(map);
                if (champJson?.data) {
                    const cMap = {};
                    Object.values(champJson.data).forEach(ch => {
                        cMap[String(ch.key)] = { id: ch.id, tags: ch.tags || [] };
                    });
                    setChampMetaMap(cMap);
                }
            }).catch(console.error);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || !participants.length) return;
        let cancelled = false;

        // Seed immediate rank snapshots attached by match scraper when present
        const seeded = {};
        participants.forEach(p => {
            if (p.puuid && p.tier && p.tier !== 'UNRANKED') {
                seeded[p.puuid] = {
                    queueMap: {
                        RANKED_SOLO_5x5: {
                            tier: p.tier,
                            division: p.division || '',
                            leaguePoints: p.leaguePoints ?? p.lp ?? null
                        }
                    }
                };
            }
        });
        if (Object.keys(seeded).length > 0) {
            setPlayerRanks(prev => ({ ...seeded, ...prev }));
        }

        if (isExternal) {
            const batchEntries = participants
                .filter(p => p.puuid)
                .map(p => {
                    const base = p.identity?.player?.gameName || p.riotIdGameName || p.summonerName || '';
                    const tag = p.identity?.player?.tagLine || p.riotIdTagLine || '';
                    const qName = (tag && !String(base).includes('#')) ? `${base}#${tag}` : base;
                    return { puuid: p.puuid, deepPuuId: p.deepPuuId, name: qName };
                });
            if (batchEntries.length > 0) {
                window.ipcRenderer.invoke('scraper:batch-ranks', batchEntries, matchRegion || 'EUW')
                    .then(res => {
                        if (!cancelled && res && typeof res === 'object') {
                            setPlayerRanks(prev => ({ ...prev, ...res }));
                        }
                    })
                    .catch(e => console.error("Error batch fetching external ranks:", e));
            }
        } else {
            participants.forEach(p => {
                if (p.puuid && !String(p.puuid).startsWith('ext~')) {
                    window.ipcRenderer.invoke('lcu:get-ranked-stats', p.puuid)
                        .then(stats => {
                            if (!cancelled && stats) {
                                setPlayerRanks(prev => ({ ...prev, [p.puuid]: stats }));
                            }
                        })
                        .catch(e => console.error("Error fetching rank for", p.puuid, e));
                }
            });
        }

        return () => { cancelled = true; };
    }, [isOpen, initialGame?.gameId, participants.length, isExternal, matchRegion]);

    const team100 = useMemo(() => sortTeamByRole(participants.filter(p => p.teamId === 100)), [participants]);
    const team200 = useMemo(() => sortTeamByRole(participants.filter(p => p.teamId === 200)), [participants]);

    if (!isOpen || !displayData) return null;

    const team100Win = (displayData.teams?.find(t => t.teamId === 100)?.win === 'Win') || team100.some(p => p.stats?.win);
    const team200Win = (displayData.teams?.find(t => t.teamId === 200)?.win === 'Win') || team200.some(p => p.stats?.win);

    const selfPuuid = propPuuid || initialGame?.selfPuuid || displayData?.selfPuuid;

    // Scoring logic (normalized 0-99)
    const getPlayerScore = (p) => {
        if (!p.stats) return 0;
        const kda = ((p.stats.kills + p.stats.assists) / Math.max(1, p.stats.deaths));
        const dmgRatio = p.stats.totalDamageDealtToChampions / 1000;
        const csRatio = (p.stats.totalMinionsKilled || 0) / Math.max(1, displayData.gameDuration / 60);
        let score = (kda * 5) + (dmgRatio * 0.5) + (csRatio * 2);
        return Math.min(99, Math.round(score + 15));
    };

    const sorted = [...participants].sort((a, b) => getPlayerScore(b) - getPlayerScore(a));
    const rankMap = {};
    sorted.forEach((p, i) => rankMap[p.participantId] = i + 1);

    const winningPlayers = sorted.filter(p => p.stats?.win);
    const mvpId = winningPlayers[0]?.participantId;
    const aceId = sorted.filter(p => !p.stats?.win)[0]?.participantId;

    const maxDamage = Math.max(...participants.map(p => p.stats?.totalDamageDealtToChampions || 0), 1);

    const gameDuration = displayData.gameDuration > 10000 ? displayData.gameDuration / 1000 : displayData.gameDuration;
    const durationMin = Math.max(1, gameDuration / 60);

    const runeRowCount = Math.max(team200.length, team100.length);

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xl p-4 animate-in fade-in duration-300" onClick={onClose}>
            <div className="relative w-full max-w-7xl h-[85vh] bg-white dark:bg-[#0d0d0f] border border-gray-200 dark:border-white/10 rounded-[1.5rem] overflow-hidden flex flex-col shadow-2xl transition-colors duration-300" onClick={e => e.stopPropagation()}>

                {/* Scoreboard Navigation */}
                <div className="h-16 shrink-0 border-b border-gray-200 dark:border-white/5 flex items-center bg-gray-50 dark:bg-[#111114] px-10">
                    <div className="flex gap-10">
                        {['General', 'Details', 'Runes'].map(tab => (
                            <button key={tab} onClick={() => setActiveTab(tab)}
                                className={cn("relative py-5 text-sm font-semibold transition-all flex items-center gap-2",
                                    activeTab === tab ? "text-blue-600 dark:text-blue-400" : "text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300")}>
                                {tab === 'General' && <LayoutGrid size={16} />}
                                {tab === 'Details' && <Activity size={16} />}
                                {tab === 'Runes' && <List size={16} />}
                                {t(`tab_${tab.toLowerCase()}`)}
                                {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400" />}
                            </button>
                        ))}
                    </div>
                    <div className="flex-1" />
                    <button onClick={onClose} className="w-10 h-10 rounded-full hover:bg-gray-200 dark:hover:bg-white/5 flex items-center justify-center text-gray-500 transition-colors"><X size={20} /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 scrollbar-hide bg-[#0a0a0c]">
                    <div className="max-w-6xl mx-auto">
                        {activeTab === 'General' && (
                            <div className="flex flex-col gap-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                {isExternal && participants.length < 5 && (
                                    <div className="bg-blue-500/10 border border-blue-400/20 p-4 rounded-3xl text-center">
                                        <div className="text-xs font-black text-blue-300 uppercase italic tracking-widest">{t('partial_data')}</div>
                                        <div className="text-[10px] text-gray-400 mt-1 uppercase font-bold tracking-[0.2em]">{t('partial_data_desc')}</div>
                                    </div>
                                )}
                                <ScoreboardTeamSection
                                    title={t('victory')} side={t('blue_side')} players={team100} isWin={team100Win} objectives={displayData?.teams?.find(t => t.teamId === 100)}
                                    mvpId={mvpId} aceId={aceId} rankMap={rankMap} runeMap={runeMap} ver={ddragonVersion} maxDmg={maxDamage} dur={durationMin}
                                    getScore={getPlayerScore} selfPuuid={selfPuuid} selfRank={userRank} onSearch={onSearch} playerRanks={playerRanks} matchRegion={matchRegion}
                                />
                                <ScoreboardTeamSection
                                    title={t('defeat')} side={t('red_side')} players={team200} isWin={team200Win} objectives={displayData?.teams?.find(t => t.teamId === 200)}
                                    mvpId={mvpId} aceId={aceId} rankMap={rankMap} runeMap={runeMap} ver={ddragonVersion} maxDmg={maxDamage} dur={durationMin}
                                    getScore={getPlayerScore} selfPuuid={selfPuuid} selfRank={userRank} onSearch={onSearch} playerRanks={playerRanks} matchRegion={matchRegion}
                                />
                            </div>
                        )}

                        {activeTab === 'Details' && (
                            <DetailsTabController
                                loadingFull={loadingFull}
                                fullGame={fullGame}
                                initialGame={initialGame}
                                participants={participants}
                                timeline={timeline}
                                selfPuuid={selfPuuid}
                                ver={ddragonVersion}
                                dur={durationMin}
                                mapId={displayData?.mapId || 11}
                                t={t}
                            />
                        )}

                        {activeTab === 'Runes' && (
                            <div className="flex flex-col gap-4 animate-in zoom-in-95 duration-500">
                                {/* Header Row: Red (Left) vs Blue (Right) */}
                                <div className="grid grid-cols-1 lg:grid-cols-[1fr_76px_1fr] gap-4 items-center px-2">
                                    <div className="flex items-center justify-between px-5 py-2.5 rounded-2xl bg-red-500/10 border border-red-500/20">
                                        <span className="text-xs font-black uppercase tracking-[0.25em] text-red-400">Équipe Rouge</span>
                                        <span className={cn("text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border", team200Win ? "bg-blue-500/15 text-blue-300 border-blue-400/30" : "bg-red-500/15 text-red-300 border-red-400/30")}>
                                            {team200Win ? "Victoire" : "Défaite"}
                                        </span>
                                    </div>
                                    <div className="hidden lg:flex justify-center text-[10px] font-black tracking-widest uppercase text-gray-500">VS</div>
                                    <div className="flex items-center justify-between px-5 py-2.5 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                                        <span className="text-xs font-black uppercase tracking-[0.25em] text-blue-400">Équipe Bleue</span>
                                        <span className={cn("text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border", team100Win ? "bg-blue-500/15 text-blue-300 border-blue-400/30" : "bg-red-500/15 text-red-300 border-red-400/30")}>
                                            {team100Win ? "Victoire" : "Défaite"}
                                        </span>
                                    </div>
                                </div>

                                {/* Role-paired rows: Top -> Jungle -> Mid -> ADC -> Support */}
                                {Array.from({ length: runeRowCount }, (_, idx) => {
                                    const slotKey = ROLE_SLOTS[idx] || 'TOP';
                                    const redP = team200.find(p => getParticipantRoleKey(p) === slotKey) || team200[idx];
                                    const blueP = team100.find(p => getParticipantRoleKey(p) === slotKey) || team100[idx];
                                    const roleLabel = ROLE_LABELS[idx] || slotKey;
                                    const roleSvg = ROLE_SVG_URLS[slotKey];
                                    return (
                                        <div key={idx} className="grid grid-cols-1 lg:grid-cols-[1fr_76px_1fr] gap-4 items-center">
                                            {redP ? <RuneCard p={redP} runeMap={runeMap} side="red" /> : <div className="h-28 rounded-[1.5rem] bg-white/[0.02] border border-white/5" />}
                                            <div className="hidden lg:flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-2xl bg-white/[0.03] border border-white/5">
                                                {roleSvg && <img src={roleSvg} alt={roleLabel} className="w-5 h-5 opacity-85" />}
                                                <span className="text-[9px] font-black tracking-widest uppercase text-gray-400">{roleLabel}</span>
                                            </div>
                                            {blueP ? <RuneCard p={blueP} runeMap={runeMap} side="blue" /> : <div className="h-28 rounded-[1.5rem] bg-white/[0.02] border border-white/5" />}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}

function DetailsTabController({ loadingFull, fullGame, timeline, selfPuuid, ver, dur, initialGame, participants, mapId, t }) {
    const p = useMemo(() => {
        if (!participants || participants.length === 0) return null;

        const targetPuuid = selfPuuid;
        let found = participants.find(part => part.puuid === targetPuuid);

        if (!found && initialGame?.summonerName) {
            found = participants.find(part =>
                part.identity?.player?.summonerName === initialGame.summonerName ||
                part.identity?.player?.displayName === initialGame.summonerName ||
                part.summonerName === initialGame.summonerName
            );
        }

        return found || participants[0];
    }, [participants, selfPuuid, initialGame]);

    const [selectedId, setSelectedId] = useState(null);
    useEffect(() => { if (p) setSelectedId(p.participantId); }, [p]);

    const currentP = participants?.find(part => part.participantId === selectedId) || p;

    if (!fullGame && loadingFull) return <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-4 animate-pulse">
        <Activity className="w-12 h-12 text-blue-500 opacity-50" />
        <div className="font-bold italic">{t('fetching_details')}</div>
    </div>;

    if (!currentP) return <div className="text-center py-20 text-gray-500 italic">{t('no_details_found')}</div>;

    return (
        <DetailsTabView
            p={currentP}
            participants={participants}
            timeline={timeline}
            ver={ver}
            dur={dur}
            mapId={mapId}
            onSelectPlayer={setSelectedId}
            loadingFull={loadingFull}
            fullGame={fullGame}
            selfPuuid={selfPuuid}
            t={t}
        />
    );
}

function DetailsTabView({ p, participants, timeline, ver, dur, mapId = 11, onSelectPlayer, loadingFull, fullGame, selfPuuid, t }) {
    const playersLine = (teamId) => sortTeamByRole((participants || []).filter(pl => pl.teamId === teamId));

    if (!p || (loadingFull && !fullGame)) return <div className="flex flex-col items-center justify-center h-[500px] text-gray-400 gap-6">
        <div className="relative w-20 h-20">
            <Activity className="w-full h-full text-blue-500 opacity-50 animate-spin-slow" />
            <div className="absolute inset-0 flex items-center justify-center">
                <Sword className="w-8 h-8 text-blue-400" />
            </div>
        </div>
        <div className="font-black italic text-xl tracking-tighter text-blue-500/50">{t('analyzing_match')}</div>
    </div>;

    const frames = useMemo(() => {
        if (!timeline) return [];
        const search = (obj) => {
            if (!obj) return null;
            if (Array.isArray(obj)) return obj;
            if (Array.isArray(obj.frames)) return obj.frames;
            if (obj.timeline?.frames) return obj.timeline.frames;
            if (obj.data?.frames) return obj.data.frames;
            for (const key in obj) {
                if (obj[key] && typeof obj[key] === 'object') {
                    const found = search(obj[key]);
                    if (found) return found;
                }
            }
            return null;
        };
        return search(timeline) || [];
    }, [timeline]);

    const hasTimeline = frames.length > 0;

    const buildEvents = [];
    const skillEvents = [];

    const targetPuuid = selfPuuid || p.puuid || p.identity?.player?.puuid;
    let myPid = Number(p.participantId);

    if (hasTimeline) {
        if (p?.participantId) {
            myPid = Number(p.participantId);
        } else if (targetPuuid) {
            const foundP = participants?.find(part => part.puuid === targetPuuid);
            if (foundP) myPid = Number(foundP.participantId);
        }

        const allEvents = [];
        frames.forEach(frame => {
            const evts = frame.events || frame.Events || [];
            allEvents.push(...evts);
        });
        if (timeline?.events && Array.isArray(timeline.events)) allEvents.push(...timeline.events);
        if (timeline?.Events && Array.isArray(timeline.Events)) allEvents.push(...timeline.Events);

        allEvents.forEach(evt => {
            const epid = Number(evt.participantId ?? evt.participantID ?? evt.actorId ?? evt.creatorId ?? evt.killerId ?? evt.victimId ?? -1);
            const isMe = (myPid !== -1 && epid === myPid) ||
                (targetPuuid && (evt.puuid === targetPuuid || evt.playerPuuid === targetPuuid));

            if (isMe) {
                const rawType = String(evt.type || evt.Type || "");
                const type = rawType.toUpperCase();
                const itemId = evt.itemId ?? evt.itemid ?? evt.itemID;
                const timestamp = evt.timestamp ?? evt.Timestamp ?? 0;
                const time = Math.floor(timestamp / 60000);

                const isItem = type.includes('ITEM');
                const isProc = type.includes('PURCHASE') || type.includes('BOUGHT') || type.includes('ACQUIRED');
                const isLoss = type.includes('SOLD') || type.includes('DESTROYED') || type.includes('UNDO');

                if (isItem) {
                    if (isProc && itemId) buildEvents.push({ id: itemId, time, sold: false });
                    else if (isLoss && itemId) buildEvents.push({ id: itemId, time, sold: true });
                }

                if (type.includes('SKILL') || (type.includes('LEVEL') && (evt.skillSlot !== undefined || evt.slot !== undefined))) {
                    let slot = evt.skillSlot ?? evt.slot ?? evt.skillSlotId;
                    if (slot !== undefined) {
                        let nSlot = Number(slot);
                        if (nSlot === 0) nSlot = 1;
                        if (nSlot >= 1 && nSlot <= 4) skillEvents.push(nSlot);
                    }
                }
            }
        });
    }

    const groupedBuild = useMemo(() => {
        const groups = {};
        buildEvents.filter(e => e.id < 10000).forEach(e => {
            if (!groups[e.time]) groups[e.time] = [];
            groups[e.time].push(e);
        });
        return Object.entries(groups).sort((a, b) => Number(a[0]) - Number(b[0])).slice(0, 15);
    }, [buildEvents]);

    // Laning Stats - Type safe and robust
    let laning = { csDiff: 0, goldDiff: 0, xpDiff: 0 };
    const myRoleKey = getParticipantRoleKey(p);
    const findOpponent = () => (participants || []).find(o => o.teamId !== p.teamId && (
        (myRoleKey !== 'UNKNOWN' && getParticipantRoleKey(o) === myRoleKey) ||
        (o.teamPosition && p.teamPosition && o.teamPosition === p.teamPosition) ||
        (o.timeline?.lane && p.timeline?.lane && o.timeline.lane === p.timeline.lane && o.timeline?.role === p.timeline?.role)
    ));

    if (hasTimeline && frames.length > 1) {
        const targetFrameIdx = Math.min(15, frames.length - 1);
        const f = frames[targetFrameIdx];
        if (f && f.participantFrames) {
            const pid = String(p.participantId);
            const myF = f.participantFrames[pid] ||
                Object.values(f.participantFrames).find(pf => pf.participantId == pid);

            const opp = findOpponent();
            const oppPid = opp ? String(opp.participantId) : null;
            const oppF = oppPid ? (f.participantFrames[oppPid] ||
                Object.values(f.participantFrames).find(pf => pf.participantId == oppPid)) : null;

            if (myF && oppF) {
                const getCS = (x) => (Number(x.minionsKilled) || 0) + (Number(x.jungleMinionsKilled) || Number(x.neutralMinionsKilled) || 0);
                const myGold = Number(myF.totalGold ?? myF.gold ?? 0);
                const oppGold = Number(oppF.totalGold ?? oppF.gold ?? 0);
                const myXp = Number(myF.xp ?? myF.experience ?? 0);
                const oppXp = Number(oppF.xp ?? oppF.experience ?? 0);

                laning = {
                    csDiff: getCS(myF) - getCS(oppF),
                    goldDiff: myGold - oppGold,
                    xpDiff: myXp - oppXp
                };
            }
        }
    } else if (participants) {
        const opp = findOpponent();
        if (opp) {
            const ratio = Math.min(15, dur) / Math.max(1, dur);
            const myCs = (p.stats.totalMinionsKilled || 0) + (p.stats.neutralMinionsKilled || 0);
            const oppCs = (opp.stats.totalMinionsKilled || 0) + (opp.stats.neutralMinionsKilled || 0);
            laning = {
                csDiff: Math.round((myCs - oppCs) * ratio),
                goldDiff: Math.round(((p.stats.goldEarned || 0) - (opp.stats.goldEarned || 0)) * ratio),
                xpDiff: Math.round(((p.stats.champLevel || 0) - (opp.stats.champLevel || 0)) * 400 * ratio)
            };
        }
    }

    // Calculate Combat Stats cleanly using timeline events + Map 11/12 turret coordinates
    const combatStats = useMemo(() => {
        const stats = p.stats || {};
        const ch = stats.challenges || p.challenges || {};
        const myKills = Number(stats.kills) || 0;
        const myDeaths = Number(stats.deaths) || 0;
        const myAssists = Number(stats.assists) || 0;
        const myTakedowns = myKills + myAssists;

        const teamKills = (participants || [])
            .filter(part => part.teamId === p.teamId)
            .reduce((sum, part) => sum + (part.stats?.kills || 0), 0);

        let kp = 0;
        if (ch.killParticipation > 0) {
            kp = ch.killParticipation * 100;
        } else if (teamKills > 0) {
            kp = Math.min(100, (myTakedowns / teamKills) * 100);
        }

        // Collect & deduplicate timeline events
        const rawKills = [];
        const seenKillKeys = new Set();
        const buildingKills = [];

        if (hasTimeline) {
            const collectEvt = (e) => {
                const type = String(e?.type || e?.Type || '').toUpperCase();
                if (type === 'CHAMPION_KILL') {
                    const ts = Number(e.timestamp ?? e.Timestamp ?? 0);
                    const kid = Number(e.killerId ?? e.KillerId ?? 0);
                    const vid = Number(e.victimId ?? e.VictimId ?? 0);
                    const key = `${ts}_${kid}_${vid}`;
                    if (!seenKillKeys.has(key)) {
                        seenKillKeys.add(key);
                        rawKills.push({
                            timestamp: ts,
                            killerId: kid,
                            victimId: vid,
                            assists: (e.assistingParticipantIds || []).map(Number),
                            position: e.position || e.Position || null
                        });
                    }
                } else if (type === 'BUILDING_KILL') {
                    const ts = Number(e.timestamp ?? e.Timestamp ?? 0);
                    const pos = e.position || e.Position || null;
                    if (pos) buildingKills.push({ timestamp: ts, position: pos, teamId: e.teamId });
                }
            };
            frames.forEach(f => (f.events || f.Events || []).forEach(collectEvt));
            if (Array.isArray(timeline?.events)) timeline.events.forEach(collectEvt);
        }

        const pidTeamMap = {};
        (participants || []).forEach(pl => { pidTeamMap[Number(pl.participantId)] = pl.teamId; });

        const isAram = mapId === 12;
        const baseEnemyTowers = (p.teamId === 100
            ? (isAram ? ARAM_RED_TOWERS : SR_RED_TOWERS)
            : (isAram ? ARAM_BLUE_TOWERS : SR_BLUE_TOWERS)
        ).map(t => {
            const destroyed = buildingKills.find(b => Math.hypot((Number(b.position?.x) || 0) - t.x, (Number(b.position?.y) || 0) - t.y) < 600);
            return { x: t.x, y: t.y, deadAt: destroyed ? destroyed.timestamp : Infinity };
        });

        const nearEnemyTower = (pos, ts) => {
            if (!pos) return false;
            const px = Number(pos.x);
            const py = Number(pos.y);
            if (!Number.isFinite(px) || !Number.isFinite(py) || (px === 0 && py === 0)) return false;
            return baseEnemyTowers.some(tw => ts <= tw.deadAt + 2500 && Math.hypot(px - tw.x, py - tw.y) <= 1200);
        };

        let soloKillsNum = 0;
        let soloDeathsNum = 0;
        let killsTurretNum = 0;
        let deathsTurretNum = 0;
        let tfJoined = 0;
        let tfWon = 0;

        if (rawKills.length > 0) {
            rawKills.sort((a, b) => a.timestamp - b.timestamp);
            rawKills.forEach(ev => {
                if (ev.killerId === myPid && ev.assists.length === 0) soloKillsNum++;
                if (ev.victimId === myPid && ev.assists.length === 0 && ev.killerId > 0 && ev.killerId !== myPid) soloDeathsNum++;
                if ((ev.killerId === myPid || ev.assists.includes(myPid)) && nearEnemyTower(ev.position, ev.timestamp)) {
                    killsTurretNum++;
                }
                if (ev.victimId === myPid && (ev.killerId === 0 || nearEnemyTower(ev.position, ev.timestamp))) {
                    deathsTurretNum++;
                }
            });

            // Cluster timeline kills into teamfights (window <= 15s, >= 2 kills and >= 3 distinct champions involved)
            const clusters = [];
            rawKills.forEach(ev => {
                const last = clusters[clusters.length - 1];
                if (last && ev.timestamp - last.endTs <= 15000) {
                    last.events.push(ev);
                    last.endTs = ev.timestamp;
                } else {
                    clusters.push({ endTs: ev.timestamp, events: [ev] });
                }
            });
            clusters.forEach(cl => {
                const involvedIds = new Set();
                let allyKills = 0;
                let enemyKills = 0;
                let iDied = false;
                cl.events.forEach(ev => {
                    if (ev.killerId > 0) involvedIds.add(ev.killerId);
                    if (ev.victimId > 0) involvedIds.add(ev.victimId);
                    ev.assists.forEach(a => involvedIds.add(a));
                    if (pidTeamMap[ev.killerId] === p.teamId) allyKills++;
                    else if (pidTeamMap[ev.victimId] === p.teamId) enemyKills++;
                    if (ev.victimId === myPid) iDied = true;
                });
                if (cl.events.length >= 2 && involvedIds.size >= 3 && involvedIds.has(myPid)) {
                    tfJoined++;
                    if (allyKills > enemyKills || (allyKills === enemyKills && !iDied)) tfWon++;
                }
            });
        } else {
            // Challenges / smart fallback when timeline events are absent
            soloKillsNum = ch.soloKills !== undefined ? ch.soloKills : Math.round(myKills * 0.28);
            soloDeathsNum = ch.soloDeaths !== undefined ? ch.soloDeaths : Math.round(myDeaths * 0.25);
            killsTurretNum = ch.takedownsUnderEnemyTurret !== undefined ? ch.takedownsUnderEnemyTurret : Math.round(myTakedowns * 0.18);
            deathsTurretNum = ch.deathsNearEnemyTurret !== undefined ? ch.deathsNearEnemyTurret : Math.round(myDeaths * 0.16);
        }

        const duelsPlayed = soloKillsNum + soloDeathsNum;
        const duelsWinrateNum = duelsPlayed > 0 ? Math.min(100, (soloKillsNum / duelsPlayed) * 100) : 0;
        const killsUnderTurretPctNum = myTakedowns > 0 ? Math.min(100, (killsTurretNum / myTakedowns) * 100) : 0;
        const soloDeathsPctNum = myDeaths > 0 ? Math.min(100, (soloDeathsNum / myDeaths) * 100) : 0;
        const deathsUnderTurretPctNum = myDeaths > 0 ? Math.min(100, (deathsTurretNum / myDeaths) * 100) : 0;

        let tfWinrate = 0;
        if (tfJoined > 0) {
            tfWinrate = (tfWon / tfJoined) * 100;
        } else {
            tfWinrate = stats.win ? Math.min(100, kp + 10) : Math.max(0, kp > 30 ? kp - 10 : kp / 2);
        }

        const formatPct = (val) => (!val || val <= 0) ? "0%" : `${Math.round(val)}%`;

        return {
            tfParticipation: formatPct(tfWinrate),
            tfSub: tfJoined > 0 ? `${tfWon}/${tfJoined} TF` : null,
            duelsWinrateNum: formatPct(duelsWinrateNum),
            duelsSub: `${soloKillsNum}/${duelsPlayed} duels`,
            killsUnderTurretPctNum: formatPct(killsUnderTurretPctNum),
            killsTurretSub: `${killsTurretNum}/${myTakedowns} takedowns`,
            kp: formatPct(kp),
            kpSub: `${myTakedowns}/${teamKills || myTakedowns}`,
            soloDeathsPctNum: formatPct(soloDeathsPctNum),
            soloDeathsSub: `${soloDeathsNum}/${myDeaths} morts`,
            deathsUnderTurretPctNum: formatPct(deathsUnderTurretPctNum),
            deathsTurretSub: `${deathsTurretNum}/${myDeaths} morts`
        };
    }, [p, hasTimeline, frames, timeline, myPid, participants, mapId]);

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-in fade-in zoom-in-95 duration-700">
            {/* Participant selector - Sorted Top -> Jungle -> Mid -> ADC -> Support */}
            <div className="relative group/sel p-4 bg-white/[0.02] backdrop-blur-2xl border border-white/5 rounded-[2.5rem] shadow-2xl overflow-hidden transition-all hover:border-white/10">
                <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-transparent to-red-500/5 opacity-50" />
                <div className="flex items-center justify-between relative z-10">
                    <div className="flex gap-2.5">
                        {playersLine(100).map(pl => (
                            <ParticipantIcon key={pl.participantId} pl={pl} active={p.participantId === pl.participantId} onClick={() => onSelectPlayer(pl.participantId)} side="blue" />
                        ))}
                    </div>
                    <div className="flex flex-col items-center">
                        <div className="text-[14px] font-black italic text-white/10 tracking-widest uppercase">VS</div>
                    </div>
                    <div className="flex gap-2.5">
                        {playersLine(200).map(pl => (
                            <ParticipantIcon key={pl.participantId} pl={pl} active={p.participantId === pl.participantId} onClick={() => onSelectPlayer(pl.participantId)} side="red" />
                        ))}
                    </div>
                </div>
            </div>

            {/* Main Stats Grid */}
            <div className="grid grid-cols-3 gap-6">
                <DetailCard title={t('laning_phase')} icon={<TrendingUp size={14} />}>
                    <div className="grid grid-cols-3 gap-4 pt-4">
                        <StatItem label={t('cs_diff')} val={Math.abs(laning.csDiff)} color={laning.csDiff >= 0 ? "text-green-400" : "text-red-400"} prefix={laning.csDiff >= 0 ? "+" : "-"} />
                        <StatItem label={t('gold_diff_title')} val={`${Math.abs(laning.goldDiff / 1000).toFixed(1)}k`} color={laning.goldDiff >= 0 ? "text-yellow-400" : "text-red-400"} prefix={laning.goldDiff >= 0 ? "+" : "-"} />
                        <StatItem label={t('xp_diff')} val={Math.abs(laning.xpDiff)} color={laning.xpDiff >= 0 ? "text-blue-400" : "text-red-400"} prefix={laning.xpDiff >= 0 ? "+" : "-"} />
                    </div>
                </DetailCard>
                <DetailCard title={t('vision_control_title')} icon={<Eye size={14} />}>
                    <div className="grid grid-cols-3 gap-4 pt-4">
                        <StatItem label={t('wards_placed_title')} val={p.stats.wardsPlaced || 0} />
                        <StatItem label={t('wards_destroyed')} val={p.stats.wardsKilled || 0} />
                        <StatItem label={t('control_wards')} val={p.stats.visionWardsBoughtInGame || 0} color="text-purple-400" />
                    </div>
                </DetailCard>
                <DetailCard title={t('perf_min')} icon={<Zap size={14} />}>
                    <div className="grid grid-cols-3 gap-4 pt-4">
                        <StatItem label={t('cs_min_short')} val={((p.stats.totalMinionsKilled + p.stats.neutralMinionsKilled) / Math.max(1, dur)).toFixed(1)} />
                        <StatItem label={t('dmg_min_short')} val={Math.round(p.stats.totalDamageDealtToChampions / Math.max(1, dur))} color="text-orange-400" />
                        <StatItem label={t('gold_min_short')} val={Math.round(p.stats.goldEarned / Math.max(1, dur))} color="text-yellow-500" />
                    </div>
                </DetailCard>
            </div>

            {/* Combat Stats Grid */}
            <DetailCard title="Combat" icon={<Sword size={14} />}>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-4 w-full justify-items-center">
                    <CircularStat value={combatStats.tfParticipation} subtext={combatStats.tfSub} label="Teamfights gagnés" color="stroke-blue-500" />
                    <CircularStat value={combatStats.duelsWinrateNum} subtext={combatStats.duelsSub} label="Duels gagnés" color="stroke-indigo-500" />
                    <CircularStat value={combatStats.killsUnderTurretPctNum} subtext={combatStats.killsTurretSub} label="Kills sous tour ennemie" color="stroke-rose-500" />
                    <CircularStat value={combatStats.kp} subtext={combatStats.kpSub} label="Participation aux Teamfights" color="stroke-emerald-500" />
                    <CircularStat value={combatStats.soloDeathsPctNum} subtext={combatStats.soloDeathsSub} label="Morts en solo" color="stroke-orange-500" />
                    <CircularStat value={combatStats.deathsUnderTurretPctNum} subtext={combatStats.deathsTurretSub} label="Morts sous tour ennemie" color="stroke-red-500" />
                </div>
            </DetailCard>

            {/* Interactive Match Summary Charts with Filters */}
            <MatchSummaryCharts
                participants={participants}
                selectedPlayer={p}
                dur={dur}
                onSelectPlayer={onSelectPlayer}
            />
        </div>
    );
}

const CHART_METRICS = [
    { id: 'dmg', label: 'Dégâts Champions', getValue: (pl) => pl.stats?.totalDamageDealtToChampions || 0, format: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v) },
    { id: 'gold', label: 'Or Gagné', getValue: (pl) => pl.stats?.goldEarned || 0, format: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v) },
    { id: 'taken', label: 'Dégâts Subis', getValue: (pl) => pl.stats?.totalDamageTaken || 0, format: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v) },
    { id: 'vision', label: 'Score de Vision', getValue: (pl) => pl.stats?.visionScore || 0, format: (v) => `${v} pts` },
    { id: 'cs', label: 'CS Total', getValue: (pl) => (pl.stats?.totalMinionsKilled || 0) + (pl.stats?.neutralMinionsKilled || 0), format: (v) => `${v} CS` },
    { id: 'obj', label: 'Dégâts Objectifs', getValue: (pl) => (pl.stats?.totalDamageDealtToObjectives ?? pl.stats?.damageDealtToObjectives ?? ((pl.stats?.damageDealtToBuildings || 0) + (pl.stats?.damageDealtToTurrets || 0))) || 0, format: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v) }
];

function MatchSummaryCharts({ participants = [], selectedPlayer, dur, onSelectPlayer }) {
    const [metricId, setMetricId] = useState('dmg');
    const [teamFilter, setTeamFilter] = useState('ALL'); // 'ALL' | '100' | '200'
    const [sortByValue, setSortByValue] = useState(true);

    const activeMetric = CHART_METRICS.find(m => m.id === metricId) || CHART_METRICS[0];

    const filteredPlayers = useMemo(() => {
        let base = [...participants];
        if (teamFilter === '100') base = base.filter(pl => pl.teamId === 100);
        else if (teamFilter === '200') base = base.filter(pl => pl.teamId === 200);

        if (sortByValue) {
            return base.sort((a, b) => activeMetric.getValue(b) - activeMetric.getValue(a));
        }
        return sortTeamByRole(base);
    }, [participants, teamFilter, sortByValue, activeMetric]);

    const maxVal = useMemo(() => {
        const vals = filteredPlayers.map(pl => activeMetric.getValue(pl));
        return Math.max(...vals, 1);
    }, [filteredPlayers, activeMetric]);

    // Team totals comparison across 5 core stats including Objective Damage
    const teamTotals = useMemo(() => {
        const calcSum = (teamId, fn) => participants.filter(pl => pl.teamId === teamId).reduce((s, pl) => s + fn(pl), 0);
        return [
            { label: 'Dégâts totaux', blue: calcSum(100, pl => pl.stats?.totalDamageDealtToChampions || 0), red: calcSum(200, pl => pl.stats?.totalDamageDealtToChampions || 0), fmt: (v) => `${(v / 1000).toFixed(1)}k` },
            { label: 'Dégâts Objectifs', blue: calcSum(100, pl => (pl.stats?.totalDamageDealtToObjectives ?? pl.stats?.damageDealtToObjectives ?? ((pl.stats?.damageDealtToBuildings || 0) + (pl.stats?.damageDealtToTurrets || 0))) || 0), red: calcSum(200, pl => (pl.stats?.totalDamageDealtToObjectives ?? pl.stats?.damageDealtToObjectives ?? ((pl.stats?.damageDealtToBuildings || 0) + (pl.stats?.damageDealtToTurrets || 0))) || 0), fmt: (v) => `${(v / 1000).toFixed(1)}k` },
            { label: 'Or d\'équipe', blue: calcSum(100, pl => pl.stats?.goldEarned || 0), red: calcSum(200, pl => pl.stats?.goldEarned || 0), fmt: (v) => `${(v / 1000).toFixed(1)}k` },
            { label: 'Vision totale', blue: calcSum(100, pl => pl.stats?.visionScore || 0), red: calcSum(200, pl => pl.stats?.visionScore || 0), fmt: (v) => `${v}` },
            { label: 'CS total', blue: calcSum(100, pl => (pl.stats?.totalMinionsKilled || 0) + (pl.stats?.neutralMinionsKilled || 0)), red: calcSum(200, pl => (pl.stats?.totalMinionsKilled || 0) + (pl.stats?.neutralMinionsKilled || 0)), fmt: (v) => `${v}` }
        ];
    }, [participants]);

    if (!participants.length) return null;

    return (
        <DetailCard title="Graphiques & Résumé de la partie" icon={<BarChart2 size={14} />}>
            <div className="space-y-6">
                {/* Team Ratio Comparison Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                    {teamTotals.map((row) => {
                        const total = Math.max(1, row.blue + row.red);
                        const redPct = Math.round((row.red / total) * 100);
                        const bluePct = 100 - redPct;
                        return (
                            <div key={row.label} className="bg-white/[0.02] border border-white/5 rounded-2xl p-3.5">
                                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider mb-2">
                                    <span className="text-red-400 tabular-nums">{row.fmt(row.red)} ({redPct}%)</span>
                                    <span className="text-gray-500">{row.label}</span>
                                    <span className="text-blue-400 tabular-nums">{row.fmt(row.blue)} ({bluePct}%)</span>
                                </div>
                                <div className="h-2 w-full rounded-full overflow-hidden flex bg-black/50">
                                    <div className="h-full bg-gradient-to-r from-red-600 to-red-400 transition-all duration-700" style={{ width: `${redPct}%` }} />
                                    <div className="h-full bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-700" style={{ width: `${bluePct}%` }} />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Filters Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                        {CHART_METRICS.map(m => (
                            <button
                                key={m.id}
                                onClick={() => setMetricId(m.id)}
                                className={cn(
                                    "px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border",
                                    metricId === m.id
                                        ? "bg-blue-500/20 text-blue-300 border-blue-400/40 shadow-sm"
                                        : "bg-white/[0.03] text-gray-400 border-white/5 hover:bg-white/[0.07] hover:text-white"
                                )}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="flex bg-black/40 p-1 rounded-xl border border-white/5">
                            {[
                                { id: 'ALL', label: 'Tous' },
                                { id: '200', label: 'Rouge' },
                                { id: '100', label: 'Bleue' }
                            ].map(tf => (
                                <button
                                    key={tf.id}
                                    onClick={() => setTeamFilter(tf.id)}
                                    className={cn(
                                        "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all",
                                        teamFilter === tf.id
                                            ? (tf.id === '200' ? 'bg-red-500/25 text-red-300' : tf.id === '100' ? 'bg-blue-500/25 text-blue-300' : 'bg-white/15 text-white')
                                            : "text-gray-500 hover:text-gray-300"
                                    )}
                                >
                                    {tf.label}
                                </button>
                            ))}
                        </div>
                        <button
                            onClick={() => setSortByValue(s => !s)}
                            className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest bg-white/[0.03] hover:bg-white/[0.07] text-gray-300 border border-white/5 transition-all"
                        >
                            {sortByValue ? 'Tri: Score' : 'Tri: Rôle'}
                        </button>
                    </div>
                </div>

                {/* Horizontal Metric Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredPlayers.map(pl => {
                        const val = activeMetric.getValue(pl);
                        const pct = Math.max(2, Math.round((val / maxVal) * 100));
                        const isBlue = pl.teamId === 100;
                        const isSelected = selectedPlayer?.participantId === pl.participantId;
                        const rk = getParticipantRoleKey(pl);
                        const roleSvg = ROLE_SVG_URLS[rk];
                        const playerName = pl.identity?.player?.gameName || pl.riotIdGameName || pl.summonerName || 'Inconnu';
                        const perMin = (val / Math.max(1, dur)).toFixed(metricId === 'vision' || metricId === 'cs' ? 1 : 0);

                        return (
                            <button
                                key={pl.participantId}
                                onClick={() => onSelectPlayer && onSelectPlayer(pl.participantId)}
                                className={cn(
                                    "flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all",
                                    isSelected
                                        ? (isBlue ? "bg-blue-500/15 border-blue-400/40" : "bg-red-500/15 border-red-400/40")
                                        : "bg-white/[0.02] border-white/5 hover:bg-white/[0.05] hover:border-white/15"
                                )}
                            >
                                <img
                                    src={(pl.championId && pl.championId > 0)
                                        ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${pl.championId}.png`
                                        : `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${normalizeChampName(pl.championName || 'Yasuo')}.png`}
                                    alt="champ"
                                    className="w-9 h-9 rounded-xl border border-white/10 shrink-0 object-cover"
                                    onError={(e) => { e.target.src = `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${normalizeChampName(pl.championName || 'Yasuo')}.png`; }}
                                />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1.5">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            {roleSvg && <img src={roleSvg} alt={rk} className="w-3.5 h-3.5 opacity-70 shrink-0" />}
                                            <span className="text-xs font-bold text-gray-200 truncate">{playerName}</span>
                                        </div>
                                        <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                                            <span className="text-xs font-black text-white">{activeMetric.format(val)}</span>
                                            <span className="text-[10px] text-gray-500">({perMin}/m)</span>
                                        </div>
                                    </div>
                                    <div className="h-2 w-full bg-black/50 rounded-full overflow-hidden">
                                        <div
                                            className={cn(
                                                "h-full rounded-full transition-all duration-700",
                                                isBlue
                                                    ? "bg-gradient-to-r from-blue-600 to-blue-400"
                                                    : "bg-gradient-to-r from-red-600 to-red-400"
                                            )}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </DetailCard>
    );
}

// Sub-components for better organization and styling
function DetailCard({ title, icon, children }) {
    return (
        <div className="group relative bg-[#0d0d11]/80 backdrop-blur-3xl border border-white/[0.05] p-6 rounded-[2rem] shadow-2xl overflow-hidden transition-all duration-500 hover:border-white/10">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-[80px] group-hover:bg-blue-500/10 transition-colors" />
            <div className="flex items-center gap-2 mb-6">
                <div className="p-1.5 bg-blue-500/10 text-blue-400 rounded-lg border border-blue-500/20">{icon}</div>
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">{title}</h3>
            </div>
            {children}
        </div>
    );
}

function StatItem({ label, val, color = "text-white/90", prefix = "" }) {
    return (
        <div className="flex flex-col items-center">
            <div className={cn("text-xl font-black tabular-nums tracking-tighter", color)}>{prefix}{val}</div>
            <div className="text-[8px] font-bold text-gray-500 uppercase tracking-widest mt-1 opacity-50">{label}</div>
        </div>
    );
}

function ParticipantIcon({ pl, active, onClick, side }) {
    const color = side === "blue" ? "border-blue-500" : "border-red-500";
    const rk = getParticipantRoleKey(pl);
    const roleSvg = ROLE_SVG_URLS[rk];
    return (
        <div onClick={onClick} className={cn(
            "w-12 h-12 rounded-[1.2rem] border-2 transition-all duration-500 cursor-pointer relative group",
            active ? cn(color, "scale-110 shadow-[0_0_20px_rgba(59,130,246,0.3)] ring-4 ring-white/5") : "border-white/5 opacity-50 hover:opacity-100 grayscale hover:grayscale-0"
        )}>
            <img
                src={(pl.championId && pl.championId > 0)
                    ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${pl.championId}.png`
                    : `https://cdn.communitydragon.org/latest/champion/${normalizeChampName(pl.championName || "Yasuo")}/square`
                }
                className="w-full h-full object-cover rounded-[1rem]"
                alt="champ"
                onError={(e) => { e.target.src = `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${normalizeChampName(pl.championName || "Yasuo")}.png`; }}
            />
            {roleSvg && (
                <div className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#0d0d11] border border-white/15 flex items-center justify-center p-0.5 shadow">
                    <img src={roleSvg} alt={rk} className="w-full h-full opacity-90" />
                </div>
            )}
            <div className={cn("absolute -bottom-1 inset-x-0 h-1 rounded-full transition-opacity mx-3", active ? (side === "blue" ? "bg-blue-400" : "bg-red-400") : "bg-transparent")} />
        </div>
    );
}

function CircularStat({ value, subtext, label, color }) {
    const numericValue = parseFloat(value);
    const dashArray = 251.2;
    const dashOffset = isNaN(numericValue) ? dashArray : dashArray - (dashArray * numericValue) / 100;

    return (
        <div className="flex flex-col items-center gap-2.5">
            <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                    <circle cx="48" cy="48" r="40" className="stroke-white/5" strokeWidth="6" fill="transparent" />
                    <circle cx="48" cy="48" r="40" className={cn("transition-all duration-1000 ease-out", color)} strokeWidth="6" fill="transparent" strokeDasharray={dashArray} strokeDashoffset={dashOffset} strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-black text-white">{value}</span>
                    {subtext && <span className="text-[9px] font-bold text-gray-400 tabular-nums mt-0.5">{subtext}</span>}
                </div>
            </div>
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest text-center max-w-[96px] leading-tight">{label}</span>
        </div>
    );
}

// Reliable CDragon Ping mapping - Standard paths
const PING_ASSETS = {
    danger: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/danger.png",
    assist: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/assist.png",
    missing: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/enemy_missing.png",
    omw: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/on_my_way.png",
    vision: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/enemy_vision.png",
    rally: "https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/rally.png"
};

function PingMinimal({ icon, val }) {
    const [imgError, setImgError] = useState(false);

    // Lucide Fallback Map
    const FallbackIcon = {
        omw: { icon: <TrendingUp size={16} />, color: "text-green-400" },
        danger: { icon: <Shield size={16} />, color: "text-red-400" },
        assist: { icon: <Activity size={16} />, color: "text-blue-400" },
        missing: { icon: <Target size={16} />, color: "text-yellow-400" },
        vision: { icon: <Eye size={16} />, color: "text-purple-400" },
        rally: { icon: <Zap size={16} />, color: "text-orange-400" }
    }[icon] || { icon: <MousePointer2 size={16} />, color: "text-gray-400" };

    return (
        <div className="flex flex-col items-center gap-3">
            {!imgError ? (
                <img
                    src={PING_ASSETS[icon]}
                    className="w-7 h-7 object-contain brightness-125 select-none drop-shadow-lg"
                    onError={(e) => {
                        if (!e.target.triedAlt) {
                            e.target.triedAlt = true;
                            const alt = icon === 'rally' ? 'get_back' : (icon === 'omw' ? 'on_my_way' : (icon === 'missing' ? 'enemy_missing' : (icon === 'vision' ? 'enemy_vision' : icon)));
                            e.target.src = `https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/${alt}.png`;
                        } else {
                            setImgError(true);
                        }
                    }}
                />
            ) : (
                <div className={cn("w-7 h-7 flex items-center justify-center rounded-lg bg-white/5", FallbackIcon.color)}>
                    {FallbackIcon.icon}
                </div>
            )}
            <span className="text-[14px] font-bold text-white tabular-nums leading-none tracking-tight">{val}</span>
        </div>
    );
}

function PingMiniItem({ icon, val, color }) {
    return (
        <div className="flex flex-col items-center gap-2 p-2 bg-black/30 rounded-2xl border border-white/5 min-w-[65px] group hover:bg-black/50 transition-all duration-300">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center relative overflow-hidden bg-white/5 backdrop-blur-sm shadow-xl", color)}>
                <img
                    src={PING_ASSETS[icon]}
                    className="w-7 h-7 object-contain z-10 transition-transform duration-500 group-hover:scale-110 brightness-110 drop-shadow-md"
                    onError={(e) => {
                        if (!e.target.triedAlt) {
                            e.target.triedAlt = true;
                            const alt = icon === 'rally' ? 'rally' : (icon === 'omw' ? 'on_my_way' : icon);
                            e.target.src = `https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/${alt}.png`;
                        }
                    }}
                />
                <div className="absolute inset-0 bg-current opacity-10 animate-pulse"></div>
            </div>
            <span className="text-xs font-black text-white/90 tabular-nums">{val}</span>
        </div>
    );
}

function ScoreboardTeamSection({ title, side, players, isWin, objectives, mvpId, aceId, rankMap, runeMap, ver, maxDmg, dur, getScore, selfPuuid, selfRank, onSearch, playerRanks, matchRegion }) {
    const isBlue = String(side || '').toLowerCase().includes("bleu") || String(side || '').toLowerCase().includes("blue") || objectives?.teamId === 100;

    return (
        <div className="flex flex-col mb-12 last:mb-0 space-y-6">
            {/* Header Section - Premium Glass */}
            <div className={cn(
                "flex flex-wrap items-center justify-between gap-4 p-6 rounded-[2.5rem] border backdrop-blur-3xl shadow-2xl relative overflow-hidden group",
                isWin
                    ? "bg-blue-600/[0.03] border-blue-500/10"
                    : "bg-red-600/[0.03] border-red-500/10"
            )}>
                <div className={cn(
                    "absolute top-0 right-0 w-48 h-48 blur-[80px] opacity-20",
                    isWin ? "bg-blue-500" : "bg-red-500"
                )} />

                <div className="flex items-center gap-6 relative z-10">
                    <div className={cn(
                        "w-1.5 h-16 rounded-full",
                        isWin ? "bg-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.6)]" : "bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.6)]"
                    )} />
                    <div className="flex flex-col">
                        <span className={cn(
                            "text-5xl font-black italic uppercase tracking-tighter leading-none mb-2",
                            isWin ? "text-blue-400" : "text-red-400"
                        )}>
                            {isWin ? "Victoire" : "Défaite"}
                        </span>
                        <div className="flex items-center gap-3">
                            <span className="text-gray-500 text-[12px] font-black uppercase tracking-[0.3em]">{side}</span>
                            <div className="h-4 w-px bg-white/10" />
                            <div className="flex items-center gap-2 text-white/90">
                                <Sword size={14} className="opacity-40" />
                                <span className="text-lg font-black tabular-nums tracking-tighter">
                                    {players.reduce((a, b) => a + (b.stats?.kills || 0), 0)} / {players.reduce((a, b) => a + (b.stats?.deaths || 0), 0)} / {players.reduce((a, b) => a + (b.stats?.assists || 0), 0)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 relative z-10">
                    {/* All 7 Team Objectives: Tours, Inhibiteurs, Dragon, Héraut, Larves du Néant, Nashor, Elder */}
                    <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 bg-black/40 backdrop-blur-xl rounded-2xl border border-white/5 shadow-inner">
                        <Objective icon={objTower} val={objectives?.towerKills ?? 0} label="Tours" isBlue={isBlue} />
                        <Objective icon="https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-match-history/global/default/inhibitor-100.png" val={objectives?.inhibitorKills ?? 0} label="Inhibiteurs" isBlue={isBlue} />
                        <Objective icon={objDragon} val={objectives?.dragonKills ?? 0} label="Dragons" isBlue={isBlue} />
                        <Objective icon={objHerald} val={objectives?.riftHeraldKills ?? 0} label="Héraut" isBlue={isBlue} />
                        <Objective icon={objGrubs} val={objectives?.hordeKills ?? objectives?.voidGrubKills ?? 0} label="Larves du Néant" isBlue={isBlue} />
                        <Objective icon={objNash} val={objectives?.baronKills ?? 0} label="Baron Nashor" isBlue={isBlue} />
                        <Objective customIcon={<Flame size={15} className="text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]" />} val={objectives?.elderKills ?? 0} label="Elder Drake" isBlue={isBlue} />
                    </div>

                    <div className="flex flex-col items-end gap-1 px-6 border-l border-white/5">
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest leading-none">Total Gold</span>
                        <span className="text-2xl font-black text-yellow-500 tabular-nums tracking-tighter">
                            {(players.reduce((a, b) => a + (b.stats?.goldEarned || 0), 0) / 1000).toFixed(1)}k
                        </span>
                    </div>
                </div>
            </div>

            {/* Rows Section */}
            <div className="flex flex-col gap-2">
                {players.map(p => (
                    <ScoreboardRow
                        key={p.participantId} p={p} isMVP={p.participantId === mvpId} isACE={p.participantId === aceId}
                        rank={rankMap[p.participantId]} runeMap={runeMap} ver={ver} maxDmg={maxDmg} dur={dur}
                        score={getScore(p)} isMe={p.puuid === selfPuuid} selfRank={selfRank} isWin={isWin}
                        players={players} onSearch={onSearch} playerRanks={playerRanks} matchRegion={matchRegion}
                    />
                ))}
            </div>
        </div>
    );
}

function ScoreboardRow({ p, isMVP, isACE, rank, runeMap, ver, maxDmg, dur, score, isMe, selfRank, isWin, players, onSearch, playerRanks, matchRegion }) {
    if (!p.stats) return <div className="h-20 bg-white/[0.02] border border-white/5 rounded-[2rem] animate-pulse" />;
    const stats = p.stats;
    const cs = (stats.totalMinionsKilled || 0) + (stats.neutralMinionsKilled || 0);
    const csm = (cs / dur).toFixed(1);
    const dpm = Math.round(stats.totalDamageDealtToChampions / dur);
    const dmgPct = Math.round((stats.totalDamageDealtToChampions / maxDmg) * 100);

    const rawGameName = p.identity?.player?.gameName || p.riotIdGameName || p.summonerName || "Inconnu";
    const [baseName, embeddedTag] = String(rawGameName).includes('#') ? String(rawGameName).split('#') : [String(rawGameName), ''];
    const name = baseName.trim() || "Inconnu";
    const tag = String(p.identity?.player?.tagLine || p.riotIdTagLine || embeddedTag || "").trim();
    const searchName = tag ? `${name}#${tag}` : name;
    const encodedExtReg = (typeof p.puuid === 'string' && p.puuid.startsWith('ext~')) ? p.puuid.split('~')[2] : undefined;
    const pRegion = encodedExtReg || p.region || matchRegion;
    const handlePlayerClick = () => {
        if (!onSearch) return;
        onSearch({
            name: searchName,
            puuid: p.puuid,
            region: pRegion,
            skipLcu: Boolean(pRegion || String(p.puuid || '').startsWith('ext~'))
        });
    };

    const fetchedRank = playerRanks[p.puuid]?.queueMap?.RANKED_SOLO_5x5 || playerRanks[p.puuid]?.queueMap?.RANKED_FLEX_SR;
    const selfSolo = isMe ? (selfRank?.queueMap?.RANKED_SOLO_5x5 || selfRank?.solo || selfRank?.queueMap?.RANKED_FLEX_SR || selfRank?.flex) : null;
    const fallbackRank = (p.tier && p.tier !== 'UNRANKED') ? { tier: p.tier, division: p.division || '', leaguePoints: p.leaguePoints ?? p.lp ?? null } : null;
    const soloRank = (fetchedRank && fetchedRank.tier && fetchedRank.tier !== 'UNRANKED')
        ? fetchedRank
        : (selfSolo && selfSolo.tier && selfSolo.tier !== 'UNRANKED' ? selfSolo : fallbackRank);

    const tier = soloRank?.tier || 'unranked';
    const upperTier = String(tier).toUpperCase();
    const isApexTier = upperTier === 'MASTER' || upperTier === 'GRANDMASTER' || upperTier === 'CHALLENGER';
    const divText = (!isApexTier && soloRank?.division && soloRank.division !== 'NA') ? ` ${soloRank.division}` : '';
    const lpVal = soloRank?.leaguePoints ?? soloRank?.lp;
    const lpText = (lpVal !== undefined && lpVal !== null && Number.isFinite(Number(lpVal))) ? ` • ${lpVal} LP` : '';
    const rankText = upperTier !== 'UNRANKED' && upperTier !== 'NONE'
        ? `${upperTier}${divText}${lpText}`
        : "UNRANKED";

    const roleKey = getParticipantRoleKey(p);
    const roleSvg = ROLE_SVG_URLS[roleKey];

    return (
        <div className={cn(
            "grid grid-cols-[60px_60px_230px_100px_190px_130px_100px_1fr] gap-4 px-6 py-5 items-center rounded-[2.5rem] transition-all duration-500 group relative overflow-hidden",
            isMe
                ? "bg-blue-600/[0.08] border border-blue-500/40 shadow-[0_0_30px_rgba(59,130,246,0.15)] ring-1 ring-blue-500/20"
                : "bg-white/[0.02] border border-white/5 hover:bg-white/[0.05] hover:border-white/10"
        )}>
            {/* Background Glow for Self */}
            {isMe && <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />}

            {/* Rank/Badge */}
            <div className="flex flex-col items-center gap-1 justify-center shrink-0">
                {isMVP ? <Badge label="MVP" color="bg-yellow-400 text-black border-yellow-400/50 shadow-[0_0_10px_rgba(250,204,21,0.3)]" /> :
                    isACE ? <Badge label="ACE" color="bg-purple-600 text-white border-purple-500/50 shadow-[0_0_10px_rgba(147,51,234,0.3)]" /> :
                        <div className="text-sm font-black text-gray-400 opacity-40 italic tabular-nums">#{rank}</div>}
                {roleSvg && <img src={roleSvg} alt={roleKey} className="w-3.5 h-3.5 opacity-45" />}
            </div>

            {/* Champ Icon */}
            <div
                className="relative w-12 h-12 shrink-0 cursor-pointer group/icon"
                onClick={handlePlayerClick}
            >
                <img
                    src={`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${p.championId}.png`}
                    className="w-full h-full rounded-xl border border-white/10 shadow-lg group-hover/icon:scale-110 group-hover/icon:border-blue-500/50 transition-all"
                    alt="champ"
                    onError={(e) => { e.target.src = `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${normalizeChampName(p.championName || name)}.png`; }}
                />
                <div className="absolute -bottom-1.5 -right-1.5 bg-black/90 text-[10px] font-black px-1.5 rounded-md text-white border border-white/20 leading-none py-1 shadow-md group-hover/icon:bg-blue-600 transition-colors">{stats.champLevel}</div>
            </div>

            {/* Identity & Rank */}
            <div
                onClick={handlePlayerClick}
                className="flex flex-col min-w-0 cursor-pointer group/name"
            >
                <div className="font-medium text-[16px] text-gray-900 dark:text-white truncate group-hover/name:text-blue-400 transition-colors tracking-tight leading-none mb-2">{name}</div>
                <div className="flex items-center gap-1.5 min-w-0">
                    <img
                        src={getRankCrestUrl(tier)}
                        className="w-4 h-4 object-contain shrink-0"
                        alt="rank emblem"
                        onError={(e) => { e.target.style.display = 'none'; }}
                    />
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider truncate">{rankText}</span>
                </div>
            </div>

            {/* Spells & Runes */}
            <div className="flex items-center gap-3.5 shrink-0">
                <div className="flex flex-col gap-1.5">
                    <SpellIcon id={p.spell1Id} ver={ver} size="w-6 h-6" />
                    <SpellIcon id={p.spell2Id} ver={ver} size="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-2 items-center">
                    {stats.perk0 && (
                        <div className="w-10 h-10 rounded-full bg-black/60 border border-white/10 flex items-center justify-center p-1 shadow-inner ring-1 ring-white/10">
                            <img
                                src={`https://ddragon.leagueoflegends.com/cdn/img/${runeMap[stats.perk0]}`}
                                className="w-full h-full object-contain"
                            />
                        </div>
                    )}
                    {stats.perkSubStyle && (
                        <div className="w-6 h-6 rounded-full bg-black/40 border border-white/5 flex items-center justify-center p-0.5 opacity-70">
                            <img
                                src={`https://ddragon.leagueoflegends.com/cdn/img/${runeMap[stats.perkSubStyle]}`}
                                className="w-full h-full object-contain grayscale brightness-125"
                                onError={(e) => { e.target.style.display = 'none' }}
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Items Grid */}
            <div className="grid grid-cols-4 gap-1 shrink-0 bg-black/20 p-1 rounded-xl border border-white/5">
                {[0, 1, 2, 6, 3, 4, 5].map((i, idx) => (
                    <div key={idx} className={cn(
                        "w-7 h-7 rounded-lg bg-black/40 border border-white/10 overflow-hidden shadow-sm hover:border-white/30 transition-colors",
                        i === 6 && "border-dashed opacity-40"
                    )}>
                        {stats[`item${i}`] !== 0 && (
                            <img
                                src={`https://ddragon.leagueoflegends.com/cdn/${ver}/img/item/${stats[`item${i}`]}.png`}
                                className="w-full h-full object-cover"
                                onError={(e) => { e.target.style.display = 'none' }}
                            />
                        )}
                    </div>
                ))}
            </div>

            {/* KDA */}
            <div className="flex flex-col items-center">
                <div className="text-lg font-black tracking-tighter flex items-center gap-1.5 leading-none mb-1">
                    <span className="text-gray-900 dark:text-white">{stats.kills !== undefined ? stats.kills : '-'}</span>
                    <span className="text-gray-500 font-medium opacity-30">/</span>
                    <span className="text-red-500">{stats.deaths !== undefined ? stats.deaths : '-'}</span>
                    <span className="text-gray-500 font-medium opacity-30">/</span>
                    <span className="text-gray-900 dark:text-white">{stats.assists !== undefined ? stats.assists : '-'}</span>
                </div>
                <div className="text-[10.5px] font-black text-gray-500 tracking-wider leading-none mt-1">
                    <span className="opacity-80 drop-shadow-sm">{((stats.kills + stats.assists) / Math.max(1, stats.deaths)).toFixed(1)}</span>
                </div>
            </div>

            {/* Stats (KP, CS, Vision) */}
            <div className="flex flex-col items-end gap-1 px-3 opacity-90 leading-tight border-x border-white/5">
                <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black italic tabular-nums text-white">
                        {Math.round(((stats.kills + stats.assists) / (players.reduce((a, b) => a + (b.stats?.kills || 0), 0) || 1)) * 100)}%
                    </span>
                    <span className="text-[8px] font-bold uppercase text-gray-500 w-4 text-right">KP</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black italic tabular-nums text-white">{csm}</span>
                    <span className="text-[8px] font-bold uppercase text-gray-500 w-4 text-right">CS/M</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black italic tabular-nums text-blue-400">{stats.visionScore || 0}</span>
                    <span className="text-[8px] font-bold uppercase text-blue-500/60 w-4 text-right">VS</span>
                </div>
            </div>

            {/* Damage Bar (Expanded) */}
            <div className="flex flex-col gap-2 w-full pl-4 pr-2">
                <div className="flex justify-between items-baseline mb-0 font-bold tabular-nums">
                    <div className="flex items-baseline gap-1">
                        <span className="text-[11px] text-gray-100 font-black">{(stats.totalDamageDealtToChampions / 1000).toFixed(1)}K</span>
                        <span className="text-[9px] text-gray-500 uppercase tracking-tighter font-medium">dmg</span>
                    </div>
                    <span className="text-[9px] text-gray-500 italic opacity-60">({dpm}/m)</span>
                </div>
                <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden shadow-inner">
                    <div
                        className={cn(
                            "h-full rounded-full transition-all duration-1000 relative",
                            isWin ? "bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_10px_rgba(37,99,235,0.4)]" : "bg-gradient-to-r from-red-600 to-red-400 shadow-[0_0_10px_rgba(220,38,38,0.4)]"
                        )}
                        style={{ width: `${dmgPct}%` }}
                    >
                        <div className="absolute inset-0 bg-white/10 animate-pulse mix-blend-overlay" />
                    </div>
                </div>
            </div>
        </div>
    );
}

function SpellIcon({ id, ver, size = "w-4 h-4" }) {
    const name = SPELL_MAP[id] || "SummonerFlash";
    return <img src={`https://ddragon.leagueoflegends.com/cdn/${ver}/img/spell/${name}.png`} className={cn(size, "rounded-md border border-gray-200 dark:border-white/10 shadow-sm")} />;
}

function Objective({ icon, customIcon, val = 0, label, isBlue }) {
    const count = Number.isFinite(Number(val)) ? Number(val) : 0;
    const textColor = count === 0 ? "text-gray-500" : (isBlue ? "text-blue-400" : "text-red-400");

    return (
        <div
            title={label ? `${label}: ${count}` : undefined}
            className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/5 shadow-sm transition-all",
                count === 0 ? "opacity-50" : "hover:bg-white/[0.08]"
            )}
        >
            <span className={cn("text-xs font-black tabular-nums contrast-125", textColor)}>{count}</span>
            {customIcon ? customIcon : (
                <img
                    src={icon}
                    className="w-4 h-4 object-contain opacity-90 brightness-95 contrast-125"
                    alt={label || "objective"}
                />
            )}
        </div>
    );
}

function Badge({ label, color }) {
    return <div className={cn("text-[9px] font-black px-2 py-0.5 rounded-lg border uppercase tracking-widest leading-none shadow-sm", color)}>{label}</div>;
}

function RuneCard({ p, runeMap, side }) {
    if (!p?.stats) return null;
    const keystone = runeMap[p.stats.perk0] ? `https://ddragon.leagueoflegends.com/cdn/img/${runeMap[p.stats.perk0]}` : null;
    const sub = runeMap[p.stats.perkSubStyle] ? `https://ddragon.leagueoflegends.com/cdn/img/${runeMap[p.stats.perkSubStyle]}` : null;
    const borderTint = side === 'red'
        ? "border-red-500/20 hover:border-red-500/40"
        : side === 'blue'
            ? "border-blue-500/20 hover:border-blue-500/40"
            : "border-gray-200 dark:border-white/5";

    return (
        <div className={cn("bg-gray-50 dark:bg-[#121216] rounded-[1.5rem] border p-4 flex items-center gap-5 shadow-sm dark:shadow-2xl transition-colors", borderTint)}>
            <div className="flex flex-col items-center gap-2 shrink-0">
                <img
                    src={`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${p.championId}.png`}
                    className="w-14 h-14 rounded-2xl border-2 border-white/10 shadow-xl"
                    alt="champ"
                    onError={(e) => { e.target.src = `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${normalizeChampName(p.championName || "Yasuo")}.png`; }}
                />
                <div className="text-[11px] font-bold text-gray-400 w-24 truncate text-center uppercase tracking-wider">{p.identity?.player?.gameName || p.riotIdGameName || p.summonerName || "???"}</div>
            </div>
            <div className="flex-1 flex items-center justify-center gap-6 border-l border-gray-200 dark:border-white/10 pl-6">
                <div className="flex flex-col items-center gap-2.5">
                    {keystone && <img src={keystone} className="w-11 h-11 rounded-full bg-black/40 p-1.5 border-2 border-white/10 shadow-2xl" alt="keystone" />}
                    <div className="flex gap-1.5">
                        {[p.stats.perk1, p.stats.perk2, p.stats.perk3].map((id, i) => id && runeMap[id] && <img key={i} src={`https://ddragon.leagueoflegends.com/cdn/img/${runeMap[id]}`} className="w-7 h-7 rounded-full bg-white/5 p-1 border border-white/10" alt="rune" />)}
                    </div>
                </div>
                <div className="w-px h-14 bg-gray-200 dark:bg-white/5"></div>
                <div className="flex flex-col items-center gap-2.5">
                    {sub && <img src={sub} className="w-6 h-6 opacity-60" alt="sub" />}
                    <div className="flex gap-1.5">
                        {[p.stats.perk4, p.stats.perk5].map((id, i) => id && runeMap[id] && <img key={i} src={`https://ddragon.leagueoflegends.com/cdn/img/${runeMap[id]}`} className="w-6 h-6 rounded-full bg-white/5 p-1 border border-white/10" alt="rune" />)}
                    </div>
                </div>
            </div>
        </div>
    );
}
