import React, { useState, useEffect, useRef } from 'react';
import { Target, Eye, AlertCircle, AlertTriangle, Sparkles, Map, Skull, Activity, ScanEye, Swords as SwordsIcon, Timer } from 'lucide-react';
import MainLogo from '../assets/oracle_logo.png';
import obj_dragon from '../assets/obj_dragon.png';
import obj_herald from '../assets/obj_herald.png';
import obj_grubs from '../assets/obj_grubs.png';
import obj_nash from '../assets/obj_nash.png';
import obj_tower from '../assets/obj_tower.png';

const DraggableWidget = ({ id, defaultPosition, children, className }) => {
    const loadPos = () => {
        try {
            const saved = localStorage.getItem(`oracle_widget_pos_${id}`);
            if (saved) {
                const parsed = JSON.parse(saved);
                return {
                    x: Math.max(0, Math.min(window.innerWidth - 80, Number(parsed.x) || 0)),
                    y: Math.max(0, Math.min(window.innerHeight - 60, Number(parsed.y) || 0))
                };
            }
        } catch (e) { }
        return {
            x: Math.max(0, Math.min(window.innerWidth - 80, defaultPosition.x)),
            y: Math.max(0, Math.min(window.innerHeight - 60, defaultPosition.y))
        };
    };

    const loadScale = () => {
        try {
            const saved = localStorage.getItem(`oracle_widget_scale_${id}`);
            if (saved) {
                const num = parseFloat(saved);
                if (!isNaN(num)) return Math.max(0.5, Math.min(2.2, num));
            }
        } catch (e) { }
        return 1;
    };

    const [pos, setPos] = useState(loadPos);
    const [scale, setScale] = useState(loadScale);
    const [activeMode, setActiveMode] = useState(null); // null | 'drag' | 'resize'

    const posRef = useRef(pos);
    const scaleRef = useRef(scale);
    const modeRef = useRef(null);
    const hoverRef = useRef(false);
    const dragOffsetRef = useRef({ x: 0, y: 0 });
    const resizeOriginRef = useRef({ scale: 1, x: 0, y: 0 });

    posRef.current = pos;
    scaleRef.current = scale;

    useEffect(() => {
        const handleResize = () => {
            setPos(prev => {
                const clamped = {
                    x: Math.max(0, Math.min(window.innerWidth - 80, prev.x)),
                    y: Math.max(0, Math.min(window.innerHeight - 60, prev.y))
                };
                posRef.current = clamped;
                return clamped;
            });
        };
        window.addEventListener('resize', handleResize);
        const onResetPos = () => {
            try {
                localStorage.removeItem(`oracle_widget_pos_${id}`);
                localStorage.removeItem(`oracle_widget_scale_${id}`);
            } catch (e) { }
            const resetP = {
                x: Math.max(0, Math.min(window.innerWidth - 80, defaultPosition.x)),
                y: Math.max(0, Math.min(window.innerHeight - 60, defaultPosition.y))
            };
            posRef.current = resetP;
            scaleRef.current = 1;
            setPos(resetP);
            setScale(1);
        };
        if (window.ipcRenderer) window.ipcRenderer.on('overlay:reset-positions', onResetPos);
        return () => {
            window.removeEventListener('resize', handleResize);
            if (window.ipcRenderer) window.ipcRenderer.removeListener('overlay:reset-positions', onResetPos);
        };
    }, []);

    useEffect(() => {
        const onGlobalMove = (e) => {
            if (modeRef.current && typeof e.buttons === 'number' && e.buttons === 0) {
                endInteraction(e);
                return;
            }
            if (modeRef.current === 'drag') {
                const nextPos = {
                    x: Math.max(0, Math.min(window.innerWidth - 60, Math.round(e.clientX - dragOffsetRef.current.x))),
                    y: Math.max(0, Math.min(window.innerHeight - 40, Math.round(e.clientY - dragOffsetRef.current.y)))
                };
                posRef.current = nextPos;
                setPos(nextPos);
            } else if (modeRef.current === 'resize') {
                const deltaX = e.clientX - resizeOriginRef.current.x;
                const deltaY = e.clientY - resizeOriginRef.current.y;
                const factor = 1 + (deltaX + deltaY) / 320;
                const nextScale = Math.max(0.5, Math.min(2.2, Number((resizeOriginRef.current.scale * factor).toFixed(2))));
                scaleRef.current = nextScale;
                setScale(nextScale);
            }
        };

        const onMainDragPos = (_ev, payload) => {
            if (!payload || payload.id !== id || modeRef.current !== 'drag') return;
            const nextPos = { x: payload.x, y: payload.y };
            posRef.current = nextPos;
            setPos(nextPos);
        };

        const endInteraction = () => {
            const endedMode = modeRef.current;
            if (!endedMode) return;
            modeRef.current = null;
            setActiveMode(null);
            window.__oracleDragLock = false;
            if (window.ipcRenderer) {
                window.ipcRenderer.send('overlay:drag-lock', false);
                if (endedMode === 'drag') window.ipcRenderer.send('overlay:widget-drag-end');
            }
            if (endedMode === 'drag') {
                try { localStorage.setItem(`oracle_widget_pos_${id}`, JSON.stringify(posRef.current)); } catch (err) { }
            } else if (endedMode === 'resize') {
                try { localStorage.setItem(`oracle_widget_scale_${id}`, String(scaleRef.current)); } catch (err) { }
            }
        };

        window.addEventListener('pointermove', onGlobalMove, true);
        window.addEventListener('mousemove', onGlobalMove, true);
        window.addEventListener('pointerup', endInteraction, true);
        window.addEventListener('pointercancel', endInteraction, true);
        window.addEventListener('mouseup', endInteraction, true);
        window.addEventListener('blur', endInteraction);
        if (window.ipcRenderer) {
            window.ipcRenderer.on('overlay:force-end-drag', endInteraction);
            window.ipcRenderer.on('overlay:widget-drag-pos', onMainDragPos);
        }
        return () => {
            window.removeEventListener('pointermove', onGlobalMove, true);
            window.removeEventListener('mousemove', onGlobalMove, true);
            window.removeEventListener('pointerup', endInteraction, true);
            window.removeEventListener('pointercancel', endInteraction, true);
            window.removeEventListener('mouseup', endInteraction, true);
            window.removeEventListener('blur', endInteraction);
            if (window.ipcRenderer) {
                window.ipcRenderer.removeListener('overlay:force-end-drag', endInteraction);
                window.ipcRenderer.removeListener('overlay:widget-drag-pos', onMainDragPos);
            }
        };
    }, [id]);

    const handlePointerDown = (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('.resize-handle')) return;
        if (modeRef.current) return;
        e.preventDefault();
        window.__oracleDragLock = true;
        modeRef.current = 'drag';
        setActiveMode('drag');
        dragOffsetRef.current = { x: e.clientX - posRef.current.x, y: e.clientY - posRef.current.y };
        if (window.ipcRenderer) {
            window.ipcRenderer.send('overlay:drag-lock', true);
            window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
            window.ipcRenderer.send('overlay:widget-drag-start', { id, startX: posRef.current.x, startY: posRef.current.y });
        }
    };

    const handleResizeDown = (e) => {
        if (e.button !== 0) return;
        if (modeRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        window.__oracleDragLock = true;
        modeRef.current = 'resize';
        setActiveMode('resize');
        resizeOriginRef.current = { scale: scaleRef.current, x: e.clientX, y: e.clientY };
        if (window.ipcRenderer) {
            window.ipcRenderer.send('overlay:drag-lock', true);
            window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
        }
    };

    return (
        <div
            className={`oracle-interactive-widget ${className || ''} group/widget`}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onMouseDown={handlePointerDown}
            onPointerDown={handlePointerDown}
            style={{
                position: 'absolute',
                left: pos.x,
                top: pos.y,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                pointerEvents: 'auto',
                zIndex: activeMode ? 10050 : 9999,
                cursor: activeMode === 'drag' ? 'grabbing' : activeMode === 'resize' ? 'nwse-resize' : 'grab',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                touchAction: 'none',
                backgroundColor: 'rgba(255,255,255,0.001)'
            }}
        >
            {children}
            <div
                className="resize-handle absolute -bottom-1 -right-1 w-7 h-7 cursor-nwse-resize flex items-center justify-center group z-[10000] opacity-45 hover:opacity-100 group-hover/widget:opacity-100 transition-opacity"
                onMouseDown={handleResizeDown}
                onPointerDown={handleResizeDown}
                title="Redimensionner l'overlay"
                style={{ pointerEvents: 'auto' }}
            >
                <div className="w-3.5 h-3.5 bg-white/50 group-hover:bg-amber-400 rounded-full border border-black/60 transition-colors" />
            </div>
        </div>
    );
};

const pickHighestWinrateBuild = (build) => {
    if (!build || build.error || build.notFound || !build.items) return build;
    const sitBest = Array.isArray(build.items.situationalBuilds)
        ? build.items.situationalBuilds.find(b => b.key === 'best_wr')
        : null;
    const coreBest = Array.isArray(build.items.coreBuilds)
        ? [...build.items.coreBuilds]
            .filter(c => c && c.winRate && (c.ids?.length >= 2 || c.allIds?.length >= 2))
            .sort((a, b) => (parseFloat(b.winRate) || 0) - (parseFloat(a.winRate) || 0))[0]
        : null;

    const bestCore = sitBest?.coreIds?.length
        ? sitBest.coreIds.map(String)
        : (coreBest?.ids?.length ? coreBest.ids.map(String) : (build.items.core || []).map(String));
    const bestBoots = sitBest?.boots
        ? [String(sitBest.boots)]
        : (build.items.boots || []).map(String);
    const banned = new Set([...bestCore, ...bestBoots]);
    const mergedSit = [];
    for (const id of [...(sitBest?.extraIds || []), ...(build.items.situational || [])].map(String)) {
        if (!id || banned.has(id) || mergedSit.includes(id)) continue;
        mergedSit.push(id);
    }

    return {
        ...build,
        highestWrLabel: sitBest?.winRate || coreBest?.winRate || '',
        items: {
            ...build.items,
            boots: bestBoots,
            core: bestCore,
            situational: mergedSit
        }
    };
};

export function InGameHelper({ ddragonVersion }) {
    const [toasts, setToasts] = useState([]);
    const [champName, setChampName] = useState("");
    const [buildData, setBuildData] = useState(null);

    const [overlaySettings, setOverlaySettings] = useState({ skillLevelUp: true, wardTimer: true, objectiveTimer: true, inGameStats: true, testMode: false });
    const [liveData, setLiveData] = useState(null);

    // Using refs for properties that are accessed within the setInterval closure
    const stateRefs = useRef({
        isJungle: false,
        skillOrder: null,
        spellIcons: null,
        knownLevel: 0,
        wardNotified: false,
        testModeFired: false,
        objCamp1: false, // Jungle Buffs
        objCamp2: false, // Scuttle Crab
        notifiedSpawns: { drake: -1, baron: -1 },
        objVoidgrubs: false,
        isInitializingChamp: false,
        itemState: { notifiedStarting: false, toastScheduledFor: 0 },
        lastItemsStr: '',
        settings: { skillLevelUp: true, wardTimer: true, objectiveTimer: true, testMode: false },
        ddVersion: ddragonVersion || "16.23.1",
        champ: "",
        hasFetchedBuildForRole: false,
        acquiredItems: new Set(),
        liveData: null,
        lastWinrateTime: 0,
        winrateSpamTriggered: false,
        processedEventsCount: 0
    });

    useEffect(() => {
        if (ddragonVersion) stateRefs.current.ddVersion = ddragonVersion;
    }, [ddragonVersion]);

    // Report exact interactive bounding boxes to main process for reliable OS-level cursor hit-testing
    useEffect(() => {
        if (!window.ipcRenderer) return;
        let lastRectsJson = '';
        let rafId = null;
        const publishRects = () => {
            rafId = null;
            const nodes = Array.from(document.querySelectorAll('.oracle-interactive-widget'));
            const rects = nodes
                .map(el => el.getBoundingClientRect())
                .filter(r => r.width > 4 && r.height > 4)
                .map(r => ({ left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }));
            const nextJson = JSON.stringify(rects);
            if (nextJson !== lastRectsJson) {
                lastRectsJson = nextJson;
                window.ipcRenderer.send('overlay:set-hit-rects', rects);
            }
        };
        const schedulePublish = () => {
            if (!rafId) rafId = requestAnimationFrame(publishRects);
        };
        publishRects();
        const mo = new MutationObserver(schedulePublish);
        mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        window.addEventListener('resize', schedulePublish);
        return () => {
            mo.disconnect();
            if (rafId) cancelAnimationFrame(rafId);
            window.removeEventListener('resize', schedulePublish);
            window.ipcRenderer.send('overlay:set-hit-rects', []);
        };
    }, []);

    // Single authoritative transparent hit-test controller: keeps interactive widgets clickable & draggable reliably
    useEffect(() => {
        if (!window.ipcRenderer) return;
        let lastIgnoring = null;
        const onGlobalHoverSync = (e) => {
            if (window.__oracleDragLock || (typeof e.buttons === 'number' && e.buttons > 0)) {
                if (lastIgnoring !== false) {
                    lastIgnoring = false;
                    window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
                }
                return;
            }
            const el = document.elementFromPoint(e.clientX, e.clientY);
            const overWidget = Boolean(el && el.closest('.oracle-interactive-widget'));
            const nextIgnore = !overWidget;
            if (nextIgnore !== lastIgnoring) {
                lastIgnoring = nextIgnore;
                if (nextIgnore) {
                    window.ipcRenderer.send('window:set-ignore-mouse-events-sync', true, { forward: true });
                } else {
                    window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
                }
            }
        };
        const onDocLeave = () => {
            if (window.__oracleDragLock) return;
            lastIgnoring = true;
            window.ipcRenderer.send('window:set-ignore-mouse-events-sync', true, { forward: true });
        };
        window.addEventListener('pointermove', onGlobalHoverSync, true);
        window.addEventListener('mousemove', onGlobalHoverSync, true);
        window.addEventListener('pointerover', onGlobalHoverSync, true);
        window.addEventListener('pointerdown', onGlobalHoverSync, true);
        document.addEventListener('mouseleave', onDocLeave);
        return () => {
            window.removeEventListener('pointermove', onGlobalHoverSync, true);
            window.removeEventListener('mousemove', onGlobalHoverSync, true);
            window.removeEventListener('pointerover', onGlobalHoverSync, true);
            window.removeEventListener('pointerdown', onGlobalHoverSync, true);
            document.removeEventListener('mouseleave', onDocLeave);
        };
    }, []);

    const pushLocalToast = (toast) => {
        const id = Date.now() + Math.random().toString();
        const newToast = { ...toast, id };
        setToasts(prev => [...prev, newToast]);
        setTimeout(() => {
            setToasts(prev => prev.map(t => t.id === id ? { ...t, isLeaving: true } : t));
            setTimeout(() => {
                setToasts(prev => prev.filter(t => t.id !== id));
            }, 500);
        }, toast.duration || 8000);
    };

    const pushToast = (toast) => {
        pushLocalToast(toast);
    };

    useEffect(() => {
        document.body.style.backgroundColor = 'transparent';
        document.documentElement.style.backgroundColor = 'transparent';
        if (!window.ipcRenderer) return;

        // Load correct settings directly from shared localStorage if possible
        try {
            const saved = localStorage.getItem('oracle_overlay_settings');
            if (saved) {
                const parsed = JSON.parse(saved);
                setOverlaySettings(parsed);
                stateRefs.current.settings = parsed;
            }
        } catch (e) {
            console.error("Failed to parse settings", e);
        }

        const handleSync = (_, s) => {
            // "s" is the overlaySettings object sent by App.jsx
            const parsed = s || { skillLevelUp: true, wardTimer: true, objectiveTimer: true, testMode: false };
            setOverlaySettings(parsed);
            stateRefs.current.settings = parsed;
        };
        window.ipcRenderer.on('settings:sync', handleSync);

        const handleUpdate = async (_, data) => {
            let champ = "";
            if (typeof data === 'string') {
                champ = data;
                setChampName(data);
                stateRefs.current.champ = data;
            } else if (data) {
                champ = data.champName || data.championName || "";
                setChampName(champ);
                stateRefs.current.champ = champ;
                if (data.spells) {
                    const isJng = data.spells.spell1Id === 11 || data.spells.spell2Id === 11;
                    stateRefs.current.isJungle = isJng;
                }
            }

            if (champ) {
                try {
                    let v = stateRefs.current.ddVersion;
                    if (!v || v.startsWith("14.") || v.startsWith("15.")) {
                        try {
                            const vp = await fetch('https://ddragon.leagueoflegends.com/api/versions.json').then(r => r.json());
                            v = vp[0];
                            stateRefs.current.ddVersion = v;
                        } catch (e) { }
                    }

                    // Normalize id (e.g. Wukong -> MonkeyKing, LeBlanc -> Leblanc)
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

                    let ddId = normalizeChampName(champ);

                    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion/${ddId}.json`);
                    const json = await res.json();
                    if (json.data && json.data[ddId]) {
                        const spells = json.data[ddId].spells;
                        stateRefs.current.spellIcons = {
                            'Q': `https://ddragon.leagueoflegends.com/cdn/${v}/img/spell/${spells[0].image.full}`,
                            'W': `https://ddragon.leagueoflegends.com/cdn/${v}/img/spell/${spells[1].image.full}`,
                            'E': `https://ddragon.leagueoflegends.com/cdn/${v}/img/spell/${spells[2].image.full}`,
                            'R': `https://ddragon.leagueoflegends.com/cdn/${v}/img/spell/${spells[3].image.full}`,
                        };
                    }
                } catch (e) { console.error("Error fetching spells for", champ, e); }
            }

            try {
                const requestedRole = stateRefs.current.isJungle ? 'jungle' : '';
                const build = await window.ipcRenderer.invoke('scraper:get-champion-build', champ, requestedRole);
                if (build) {
                    const prioritized = pickHighestWinrateBuild(build);
                    setBuildData(prioritized);
                    if (prioritized.skillOrder) {
                        let order = prioritized.skillOrder;
                        // If U.GG gives a 3-item priority list (e.g., ["Q", "W", "E"]), expand it into an 18-level standard progression
                        if (order.length === 3 && typeof order[0] === 'string') {
                            const [first, second, third] = order;
                            order = [
                                first, second, third,
                                first, first, "R", first, second,
                                first, second, "R", second, second,
                                third, third, "R", third, third
                            ];
                        }
                        while (order.length < 18) order.push('P'); // pad remainder to avoid undefined index
                        stateRefs.current.skillOrder = order;
                    }
                }

                // Fallback for Practice Tool etc if scraper fails
                if (!stateRefs.current.skillOrder) {
                    stateRefs.current.skillOrder = ["Q", "W", "E", "Q", "Q", "R", "Q", "E", "Q", "E", "R", "E", "E", "W", "W", "R", "W", "W"];
                }
            } catch (e) {
                console.error(e);
                if (!stateRefs.current.skillOrder) {
                    stateRefs.current.skillOrder = ["Q", "W", "E", "Q", "Q", "R", "Q", "E", "Q", "E", "R", "E", "E", "W", "W", "R", "W", "W"];
                }
            }
        };

        window.ipcRenderer.on('ingame:update', handleUpdate);
        window.ipcRenderer.on('skills:update', handleUpdate);

        const calculateWinProbability = (data) => {
            if (!data || !data.allPlayers || !data.activePlayer) return 50;
            const activeName = (data.activePlayer.summonerName || data.activePlayer.riotIdGameName || data.activePlayer.rawPlayerName || "").split('#')[0].toLowerCase();
            let me = data.allPlayers.find(p => (p.summonerName || "").toLowerCase().includes(activeName) || (p.riotIdGameName || "").toLowerCase().includes(activeName));
            if (!me && data.allPlayers.length > 0) me = data.allPlayers[0];
            if (!me) return 50;

            const myTeam = me.team;
            let myTeamScore = 0;
            let enemyTeamScore = 0;

            data.allPlayers.forEach(p => {
                const kills = p.scores?.kills || 0;
                const cs = p.scores?.creepScore || 0;
                const assists = p.scores?.assists || 0;
                const score = (kills * 2) + Math.floor(cs / 10) + assists;
                if (p.team === myTeam) myTeamScore += score;
                else enemyTeamScore += score;
            });

            if (data.events && data.events.Events) {
                data.events.Events.forEach(e => {
                    const killer = data.allPlayers.find(p => p.summonerName === e.KillerName || p.riotIdGameName === e.KillerName);
                    if (killer) {
                        const pts = e.EventName === 'DragonKill' ? 15 : e.EventName === 'BaronKill' ? 50 : e.EventName === 'TurretKilled' ? 25 : e.EventName === 'InhibKilled' ? 40 : e.EventName === 'HeraldKill' ? 20 : 0;
                        if (killer.team === myTeam) myTeamScore += pts;
                        else enemyTeamScore += pts;
                    }
                });
            }

            if (myTeamScore === 0 && enemyTeamScore === 0) return 50;

            let ratio = (myTeamScore - enemyTeamScore) / Math.max(10, myTeamScore + enemyTeamScore);
            let sign = ratio < 0 ? -1 : 1;
            let impact = Math.pow(Math.abs(ratio), 0.75) * 45;
            let probability = 50 + (sign * impact);

            return Math.min(Math.max(probability, 1), 99).toFixed(1);
        };

        const triggerWinrateOverlay = async (isForced = false) => {
            const now = Date.now();
            if (isForced && now - stateRefs.current.lastWinrateTime < 1200) {
                return;
            }
            stateRefs.current.lastWinrateTime = now;
            if (isForced) {
                stateRefs.current.lastManualWinrateAt = now;
                const curGt = stateRefs.current.liveData?.gameData?.gameTime || 0;
                stateRefs.current.nextAutoWinrateGameSec = Math.max(
                    stateRefs.current.nextAutoWinrateGameSec || 600,
                    curGt + 600
                );
            }

            // Toggle behavior if currently shown
            let currentlyShown = false;
            setToasts(prev => {
                if (prev.some(t => t.type === 'winrate' && !t.isLeaving)) {
                    currentlyShown = true;
                    return prev.filter(t => t.type !== 'winrate');
                }
                return prev;
            });
            if (currentlyShown) return;

            let latestData = stateRefs.current.liveData;
            if (!latestData && window.ipcRenderer) {
                latestData = await window.ipcRenderer.invoke('live:get-all-data').catch(() => null);
                if (latestData) stateRefs.current.liveData = latestData;
            }

            const prob = calculateWinProbability(latestData);
            const isWinning = parseFloat(prob) >= 50;
            pushToast({
                type: 'winrate',
                title: 'ORACLE PREDICTION',
                name: `Probabilité : ${prob}%`,
                status: isWinning ? 'Votre équipe mène la danse ! Maintenez la pression.' : 'Avantage ennemi. Concentrez-vous sur les objectifs.',
                iconColor: isWinning ? 'bg-cyan-500' : 'bg-rose-500',
                icon: Activity,
                duration: 4500,
                prob: prob
            });
        };

        const handleShortcut = () => {
            if (stateRefs.current.settings?.winProbability !== false && (stateRefs.current.liveData?.allPlayers?.length > 0 || stateRefs.current.settings?.testMode)) {
                triggerWinrateOverlay(true);
            }
        };
        // Nuke any ghost listeners from hot reloads without a previous cleanup
        window.ipcRenderer.removeAllListeners('shortcut:force-winrate');
        window.ipcRenderer.on('shortcut:force-winrate', handleShortcut);

        // Initial Test Mode Trigger
        const testInterval = setInterval(() => {
            if (stateRefs.current.settings?.testMode && !stateRefs.current.testModeFired) {
                stateRefs.current.testModeFired = true;
                pushToast({
                    type: 'test',
                    title: 'ORACLE SYSTEM',
                    name: 'Interface InGame Active',
                    status: 'Vos notifications apparaîtront ici.',
                    iconColor: 'bg-indigo-500',
                    borderColor: 'bg-indigo-500 shadow-indigo-500/50',
                    icon: Sparkles
                });
            }
        }, 3000);

        let overlayVisible = true;
        const onVisChanged = (_e, visible) => {
            overlayVisible = Boolean(visible);
        };
        window.ipcRenderer.on('overlay:visibility-changed', onVisChanged);

        // Live API loop (paused automatically when overlay is hidden outside a game)
        const interval = setInterval(async () => {
            if (!overlayVisible && !stateRefs.current.settings?.testMode) return;
            if (stateRefs.current.isFetching) return;
            stateRefs.current.isFetching = true;
            try {
                const data = await window.ipcRenderer.invoke('live:get-all-data');
                if (!data) return;

                setLiveData(data);
                stateRefs.current.liveData = data;

                const gameTime = data.gameData?.gameTime || 0; // en secondes
                const refs = stateRefs.current;

                // --- 0. INITIALISATION CONTINUE (Update isJungle live) ---
                if (data.activePlayer) {
                    let isJungleLive = false;
                    const allP = data.allPlayers || [];
                    const rawActiveName = data.activePlayer.summonerName || data.activePlayer.riotIdGameName || data.activePlayer.rawPlayerName || "";
                    const activeName = rawActiveName.split('#')[0].toLowerCase();

                    let me = activeName ? allP.find(p => (p.summonerName || "").toLowerCase().includes(activeName) || (p.riotIdGameName || "").toLowerCase().includes(activeName) || (p.rawPlayerName || "").toLowerCase().includes(activeName)) : null;
                    if (!me && allP.length > 0) me = allP[0];

                    if (me && me.summonerSpells) {
                        const s1Name = (me.summonerSpells.summonerSpellOne?.displayName || '').toLowerCase();
                        const s2Name = (me.summonerSpells.summonerSpellTwo?.displayName || '').toLowerCase();
                        const s1Raw = (me.summonerSpells.summonerSpellOne?.rawDescription || '').toLowerCase();
                        const s2Raw = (me.summonerSpells.summonerSpellTwo?.rawDescription || '').toLowerCase();
                        if (s1Name.includes('smite') || s2Name.includes('smite') || s1Name.includes('châtiment') || s2Name.includes('châtiment') || s1Raw.includes('summonersmite') || s2Raw.includes('summonersmite')) {
                            isJungleLive = true;
                        }
                    }

                    if (isJungleLive) refs.isJungle = true;

                    if (!champName && !refs.isInitializingChamp) {
                        let resolvedChampName = me ? me.championName : undefined;
                        if (!resolvedChampName && data.activePlayer.abilities) {
                            resolvedChampName = Object.keys(data.activePlayer.abilities)[0];
                        }

                        if (resolvedChampName) {
                            refs.isInitializingChamp = true;
                            handleUpdate(null, {
                                champName: resolvedChampName,
                                spells: { spell1Id: isJungleLive ? 11 : 0, spell2Id: 0 }
                            });
                        }
                    }

                    // Dynamic Build Fetching when Position is known (prefer Smite -> jungle)
                    const sp1Low = String(me?.summonerSpells?.summonerSpellOne?.displayName || me?.summonerSpells?.summonerSpellOne?.rawDisplayName || '').toLowerCase();
                    const sp2Low = String(me?.summonerSpells?.summonerSpellTwo?.displayName || me?.summonerSpells?.summonerSpellTwo?.rawDisplayName || '').toLowerCase();
                    const meHasSmite = sp1Low.includes('smite') || sp2Low.includes('smite') || sp1Low.includes('châtiment') || sp2Low.includes('châtiment');
                    const resolvedPosRaw = meHasSmite ? 'JUNGLE' : me?.position;
                    if (me && resolvedPosRaw && resolvedPosRaw !== 'UNKNOWN' && resolvedPosRaw !== '' && !refs.hasFetchedBuildForRole && refs.champ) {
                        refs.hasFetchedBuildForRole = true;
                        let posStr = resolvedPosRaw.toLowerCase();
                        if (posStr === 'middle') posStr = 'mid';
                        if (posStr === 'bottom') posStr = 'adc';
                        if (posStr === 'utility') posStr = 'support';

                        window.ipcRenderer.invoke('scraper:get-champion-build', refs.champ, posStr).then(build => {
                            if (build) {
                                const prioritized = pickHighestWinrateBuild(build);
                                setBuildData(prioritized);
                                if (prioritized.skillOrder && !refs.skillOrder) {
                                    let order = prioritized.skillOrder;
                                    if (order.length === 3 && typeof order[0] === 'string') {
                                        const [first, second, third] = order;
                                        order = [first, second, third, first, first, "R", first, second, first, second, "R", second, second, third, third, "R", third, third];
                                    }
                                    while (order.length < 18) order.push('P');
                                    refs.skillOrder = order;
                                }
                            }
                        }).catch(e => console.error("Error fetching build for role:", e));
                    }
                }

                // --- 1. OBJECTIFS (Saison 2026: Monstres Jungle & Buffs 0:55, Gromp/Krugs 1:07, Carapateur 2:55, Drake 5:00, Larves 5:00, Héraut 14:00, Baron 20:00) ---
                const showObjectives = refs.settings.objectiveTimer !== false && refs.settings.jungleTimers !== false;
                if (showObjectives) {
                    // Premiers Monstres Jungle & Buffs (Spawn à 0:55 -> Notif dès 0:30)
                    if (gameTime >= 30 && gameTime < 65 && !refs.objCamp1) {
                        refs.objCamp1 = true;
                        pushToast({
                            type: 'objective',
                            title: `JUNGLE (${Math.max(1, Math.round(55 - gameTime))}s)`,
                            name: 'Premiers Camps Jungle (0:55)',
                            status: refs.isJungle ? 'Red/Blue Buff, Raptors & Loups apparaissent à 0:55 (Gromp/Golems 1:07).' : 'Attention au début de clear jungler à 0:55 (Gromp/Krugs 1:07).',
                            iconColor: 'bg-green-600',
                            borderColor: 'bg-green-600',
                            icon: Target,
                            duration: 12000
                        });
                    }

                    // Carapateur (Spawn à 2:55 -> Notif à 2:35 = 155s)
                    if (gameTime >= 155 && gameTime < 220 && !refs.objCamp2) {
                        refs.objCamp2 = true;
                        pushToast({
                            type: 'objective',
                            title: `CARAPATEUR (${Math.max(1, Math.round(175 - gameTime))}s)`,
                            name: 'Carapateur (2:55)',
                            status: refs.isJungle ? 'Contrôlez la rivière Top/Bot pour la vision.' : 'Prio lane recommandée pour aider votre jungler au carapateur.',
                            iconColor: 'bg-teal-500',
                            borderColor: 'bg-teal-500',
                            icon: Target,
                            duration: 10000
                        });
                    }
                    // --- DRAGONS ET BARONS DYNAMIQUES (Saison 2026) ---
                    let drakeSpawnTime = 300; // 5:00
                    let baronSpawnTime = 1200; // 20:00
                    let heraldSpawnTime = 840; // 14:00
                    let grubsSpawnTime = 480; // 8:00

                    if (data.events && data.events.Events) {
                        const dragons = data.events.Events.filter(e => e.EventName === 'DragonKill');
                        if (dragons.length > 0) drakeSpawnTime = dragons[dragons.length - 1].EventTime + 300; // 5 min respawn

                        const barons = data.events.Events.filter(e => e.EventName === 'BaronKill');
                        if (barons.length > 0) baronSpawnTime = barons[barons.length - 1].EventTime + 360; // 6 min respawn

                        const hordes = data.events.Events.filter(e => e.EventName === 'HordeKill');
                        if (hordes.length >= 3) grubsSpawnTime = 99999;

                        const heralds = data.events.Events.filter(e => e.EventName === 'HeraldKill');
                        if (heralds.length > 0) heraldSpawnTime = 99999;
                    }

                    if (!refs.notifiedSpawns) refs.notifiedSpawns = {};

                    // Drake
                    if (gameTime >= drakeSpawnTime - 30 && gameTime < drakeSpawnTime + 90 && refs.notifiedSpawns.drake !== drakeSpawnTime) {
                        refs.notifiedSpawns.drake = drakeSpawnTime;
                        pushToast({
                            type: 'objective', title: 'OBJECTIF (30s)', name: 'Dragon', status: 'Le prochain Dragon apparaît dans 30s.', iconColor: 'bg-red-500', imageUrl: obj_dragon, duration: 12000
                        });
                    }

                    // Baron
                    if (gameTime >= baronSpawnTime - 30 && gameTime < baronSpawnTime + 90 && refs.notifiedSpawns.baron !== baronSpawnTime) {
                        refs.notifiedSpawns.baron = baronSpawnTime;
                        pushToast({
                            type: 'objective', title: 'OBJECTIF MAJEUR (30s)', name: 'Baron Nashor', status: 'Le Baron Nashor apparaît bientôt.', iconColor: 'bg-fuchsia-600', imageUrl: obj_nash, duration: 12000
                        });
                    }

                    // Larves (8:00, despawn avant Héraut 14:00)
                    if (gameTime >= grubsSpawnTime - 30 && gameTime < grubsSpawnTime + 60 && refs.notifiedSpawns.grubs !== grubsSpawnTime && gameTime < 820) {
                        refs.notifiedSpawns.grubs = grubsSpawnTime;
                        pushToast({
                            type: 'objective', title: 'OBJECTIF (30s)', name: 'Larves du Néant (8:00)', status: 'Prenez la prio top/mid pour sécuriser les larves.', iconColor: 'bg-purple-700', imageUrl: obj_grubs, duration: 12000
                        });
                    }

                    // Héraut (14:00)
                    if (gameTime >= heraldSpawnTime - 30 && gameTime < heraldSpawnTime + 90 && refs.notifiedSpawns.herald !== heraldSpawnTime) {
                        refs.notifiedSpawns.herald = heraldSpawnTime;
                        pushToast({
                            type: 'objective', title: 'OBJECTIF (30s)', name: 'Héraut de la Faille', status: 'Le Héraut apparaît dans 30s.', iconColor: 'bg-indigo-600', imageUrl: obj_herald, duration: 12000
                        });
                    }
                }

                // --- 2. JOUEUR (Skills & Wards) ---
                if (data.activePlayer && data.allPlayers) {
                    const active = data.activePlayer;
                    const rawActiveName = active.summonerName || active.riotIdGameName || active.rawPlayerName || "";
                    const activeName = rawActiveName.split('#')[0].toLowerCase();

                    let current = activeName ? data.allPlayers.find(p => (p.summonerName || "").toLowerCase().includes(activeName) || (p.riotIdGameName || "").toLowerCase().includes(activeName) || (p.rawPlayerName || "").toLowerCase().includes(activeName)) : null;
                    if (!current && data.allPlayers.length > 0) current = data.allPlayers[0];

                    const level = current?.level || Math.max(refs.knownLevel, 1);

                    // A) SKILLS UPGRADE
                    if (refs.settings.skillLevelUp !== false) {
                        // We extract skill letter from order or fallback safely to 'P'
                        const getSkillProps = (lvl) => {
                            let skillLetter = 'P';
                            if (refs.skillOrder && refs.skillOrder.length >= lvl) {
                                skillLetter = refs.skillOrder[lvl - 1];
                            }

                            // If we exceeded 18 for some bug? Provide 'P'
                            if (!skillLetter) skillLetter = 'P';

                            const skillColors = {
                                'Q': 'bg-blue-500 shadow-blue-500/50',
                                'W': 'bg-green-500 shadow-green-500/50',
                                'E': 'bg-yellow-500 shadow-yellow-500/50',
                                'R': 'bg-purple-500 shadow-purple-500/50',
                                'P': 'bg-gray-500 shadow-gray-500/50'
                            };

                            let imageUrl = null;
                            if (refs.spellIcons && refs.spellIcons[skillLetter]) {
                                imageUrl = refs.spellIcons[skillLetter];
                            }

                            return {
                                letter: skillLetter,
                                color: skillColors[skillLetter] || 'bg-blue-400',
                                imageUrl
                            };
                        };

                        const showNotification = (lvl) => {
                            const { letter, color, imageUrl } = getSkillProps(lvl);

                            pushToast({
                                type: 'skill',
                                title: lvl === 1 ? 'STARTING SKILL' : 'LEVEL UP',
                                name: `Améliorez le sort ${letter}`,
                                status: lvl === 1 ? 'Sort à débloquer en premier' : `Vous avez atteint le niveau ${lvl}.`,
                                iconColor: color,
                                borderColor: color,
                                letter: letter,
                                imageUrl: imageUrl,
                                duration: 5000
                            });
                        };

                        if (refs.knownLevel === 0 && level >= 1 && refs.skillOrder) {
                            refs.knownLevel = level;
                            // Show immediately on first track, especially useful if joining mid-game or fast level up
                            showNotification(level);
                        } else if (refs.knownLevel === 0 && level >= 1 && !refs.skillOrder) {
                            // If we don't have skill order yet, allow it to remain 0 so it pops when we fetch it
                        } else if (refs.knownLevel > 0 && level > refs.knownLevel && refs.skillOrder) {
                            refs.knownLevel = level;
                            showNotification(level);
                        }
                    }

                    // B) WARDING REMINDER (Niveau 6 => Souvent le moment du premier gros back)
                    if (refs.settings.wardTimer !== false && level === 6 && !refs.wardNotified) {
                        refs.wardNotified = true;

                        const wardId = refs.isJungle ? '3364' : '2055'; // Oracle Lens or Control Ward

                        pushToast({
                            type: 'ward',
                            title: 'VISION MAP',
                            name: 'Changement de Trinket',
                            status: refs.isJungle ? 'Prenez le Brouilleur Oracle pour gank.' : 'Achetez des Wards de Contrôle au prochain back.',
                            iconColor: 'bg-emerald-500',
                            borderColor: 'bg-emerald-500 shadow-emerald-500/50',
                            imageUrl: `https://ddragon.leagueoflegends.com/cdn/${refs.ddVersion}/img/item/${wardId}.png`,
                            duration: 10000
                        });
                    }

                    // C) PERIODIC WINRATE PREDICTION (Every 10 min unless recently triggered manually by shortcut)
                    if (refs.settings.winProbability !== false && gameTime >= 15) {
                        if (!refs.nextAutoWinrateGameSec) {
                            refs.nextAutoWinrateGameSec = Math.max(600, Math.floor(gameTime / 600 + 1) * 600);
                        }
                        if (gameTime >= refs.nextAutoWinrateGameSec) {
                            while (refs.nextAutoWinrateGameSec <= gameTime) {
                                refs.nextAutoWinrateGameSec += 600;
                            }
                            const sinceManual = Date.now() - (refs.lastManualWinrateAt || 0);
                            if (sinceManual > 120000) {
                                triggerWinrateOverlay(false);
                            }
                        }
                        if (data.events && data.events.Events) {
                            refs.processedEventsCount = data.events.Events.length;
                        }
                    }

                    // D) ITEM RECOMMENDATIONS REMOVED FROM TOASTS - NOW PERSISTENT
                }
            } catch (e) {
                // Ignore API errors gracefully
            } finally {
                stateRefs.current.isFetching = false;
            }
        }, 1000);

        return () => {
            clearInterval(interval);
            clearInterval(testInterval);
            window.ipcRenderer.removeListener('settings:sync', handleSync);
            window.ipcRenderer.removeListener('ingame:update', handleUpdate);
            window.ipcRenderer.removeListener('skills:update', handleUpdate);
            window.ipcRenderer.removeListener('shortcut:force-winrate', handleShortcut);
            window.ipcRenderer.removeListener('overlay:visibility-changed', onVisChanged);
        };
    }, []);

    const computeStats = () => {
        if (!liveData || !liveData.gameData || liveData.gameData.gameTime < 5) {
            return null;
        }
        if (!liveData.activePlayer || !liveData.allPlayers) return null;

        const activeName = (liveData.activePlayer.summonerName || liveData.activePlayer.riotIdGameName || liveData.activePlayer.rawPlayerName || "").split('#')[0].toLowerCase();

        let me = liveData.allPlayers.find(p => (p.summonerName || "").toLowerCase().includes(activeName) || (p.riotIdGameName || "").toLowerCase().includes(activeName) || (p.rawPlayerName || "").toLowerCase().includes(activeName));

        // Fallback for practice tool if name logic fails totally
        if (!me && liveData.allPlayers.length > 0) me = liveData.allPlayers[0];

        if (!me || !me.scores) {
            return null;
        }

        const myTeam = me.team;
        let opp = null;
        if (me.position && me.position !== 'UNKNOWN' && me.position !== '') {
            opp = liveData.allPlayers.find(p => p.team !== myTeam && p.position === me.position);
        }
        if (!opp) {
            opp = liveData.allPlayers.filter(p => p.team !== myTeam).sort((a, b) => (b.scores?.creepScore || 0) - (a.scores?.creepScore || 0))[0];
        }

        const gameTimeMin = Math.max(1, liveData.gameData.gameTime / 60);

        // Calculate user stats
        const myCSM = (me.scores.creepScore / gameTimeMin).toFixed(1);
        const myTeamKills = liveData.allPlayers.filter(p => p.team === myTeam).reduce((sum, p) => sum + (p.scores?.kills || 0), 0);
        const myKP = myTeamKills === 0 ? 0 : Math.round(((me.scores.kills + me.scores.assists) / myTeamKills) * 100);
        const myVision = ((me.scores.wardScore || 0) / gameTimeMin).toFixed(1);
        const myGPM = Math.round((me.scores.creepScore * 20 + me.scores.kills * 300 + me.scores.assists * 150) / gameTimeMin);

        // Calculate opp stats
        let refCSM = '7.0';
        let refKP = 50;
        let refVision = '1.5';
        let refGPM = 400;
        let refLvl = me.level;

        if (opp && opp.scores) {
            const oppTeamKills = liveData.allPlayers.filter(p => p.team === opp.team).reduce((sum, p) => sum + (p.scores?.kills || 0), 0);
            refCSM = (opp.scores.creepScore / gameTimeMin).toFixed(1);
            refKP = oppTeamKills === 0 ? 0 : Math.round(((opp.scores.kills + opp.scores.assists) / oppTeamKills) * 100);
            refVision = ((opp.scores.wardScore || 0) / gameTimeMin).toFixed(1);
            refGPM = Math.round((opp.scores.creepScore * 20 + opp.scores.kills * 300 + opp.scores.assists * 150) / gameTimeMin);
            refLvl = opp.level;
        }

        return {
            me: { gpm: myGPM, csm: myCSM, kp: `${myKP}%`, vision: myVision, lvl: me.level },
            ref: { gpm: refGPM, csm: refCSM, kp: `${refKP}%`, vision: refVision, lvl: refLvl }
        };
    };

    const computeNextItem = () => {
        if (stateRefs.current.settings.itemBuild === false || !buildData || buildData.error || buildData.notFound || !buildData.items || !liveData || !liveData.activePlayer || !liveData.allPlayers) return null;

        const activeName = (liveData.activePlayer.summonerName || liveData.activePlayer.riotIdGameName || liveData.activePlayer.rawPlayerName || "").split('#')[0].toLowerCase();
        let me = liveData.allPlayers.find(p => (p.summonerName || "").toLowerCase().includes(activeName) || (p.riotIdGameName || "").toLowerCase().includes(activeName) || (p.rawPlayerName || "").toLowerCase().includes(activeName));

        if (!me && liveData.allPlayers.length > 0) me = liveData.allPlayers[0];
        if (!me) return null;

        const playerItems = me.items || [];
        const validItems = playerItems.filter(i => i.itemID !== 0);

        if (!stateRefs.current.acquiredItems) stateRefs.current.acquiredItems = new Set();
        if (!stateRefs.current.completedItemIds && !stateRefs.current.fetchingItemsJson) {
            stateRefs.current.fetchingItemsJson = true;
            fetch(`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion || '16.23.1'}/data/en_US/item.json`)
                .then(r => r.json())
                .then(json => {
                    const comp = new Set();
                    Object.entries(json?.data || {}).forEach(([id, v]) => {
                        if ((v?.gold?.total || 0) >= 2000 && (!v.into || v.into.length === 0) && !(v.tags || []).includes('Boots')) {
                            comp.add(String(id));
                        }
                    });
                    stateRefs.current.completedItemIds = comp;
                })
                .catch(() => { })
                .finally(() => { stateRefs.current.fetchingItemsJson = false; });
        }
        const acquired = stateRefs.current.acquiredItems;
        validItems.forEach(pi => acquired.add(String(pi.itemID)));

        const coreItems = buildData.items.core || [];
        const bootsRec = buildData.items.boots?.[0];
        const starting = buildData.items.starting || [];
        const situational = buildData.items.situational || [];

        const gameTime = liveData.gameData?.gameTime || 0; // en secondes
        const bootIds = ["1001", "3006", "3047", "3111", "3158", "3020", "3117", "3009", "3119", "2422", "4401"];
        const upgradedBootsIds = ["3006", "3047", "3111", "3158", "3020", "3117", "3009", "3119", "4401"];
        const starterItemIds = ["1054", "1055", "1056", "1082", "1083", "3070", "3865", "1101", "1102", "1103", "1190", "1540", "2003"];
        const consumableOrComponentIds = new Set([
            ...bootIds, ...starterItemIds, "2010", "2031", "2033", "2055", "2138", "2139", "2140",
            "3340", "3363", "3364", "1004", "1006", "1011", "1018", "1026", "1027", "1028", "1029",
            "1031", "1033", "1036", "1037", "1038", "1042", "1043", "1052", "1053", "1057", "1058",
            "2420", "2421", "2508", "3024", "3044", "3051", "3057", "3066", "3067", "3076", "3077",
            "3082", "3086", "3101", "3105", "3108", "3113", "3114", "3123", "3133", "3134", "3145",
            "3147", "3155", "3177", "3191", "3211", "3801", "3802", "3803", "3916", "4630", "4632", "4642", "6660", "6670"
        ]);

        const hasUpgradedBoots = Array.from(acquired).some(id => upgradedBootsIds.includes(String(id)));
        const compSet = stateRefs.current.completedItemIds;
        const mainItems = [...new Set([...coreItems, ...situational].map(String))].filter(id => id && !bootIds.includes(id));

        const completedOwnedCount = validItems.filter(it => {
            const id = String(it.itemID);
            if (bootIds.includes(id) || starterItemIds.includes(id)) return false;
            if (compSet && compSet.size > 0) return compSet.has(id);
            return mainItems.includes(id) || (!consumableOrComponentIds.has(id) && (it.price || 0) >= 2000);
        }).length;

        let highestMainAcquiredIndex = -1;
        for (let i = 0; i < mainItems.length; i++) {
            if (acquired.has(String(mainItems[i]))) {
                highestMainAcquiredIndex = Math.max(highestMainAcquiredIndex, i);
            }
        }

        // Advance cleanly past BOTH matched recommended slots AND any custom legendary items the player chose instead
        const effectiveProgressIdx = Math.max(highestMainAcquiredIndex + 1, completedOwnedCount);
        let nextMainItem = null;
        for (let i = effectiveProgressIdx; i < mainItems.length; i++) {
            if (!acquired.has(mainItems[i])) {
                nextMainItem = mainItems[i];
                break;
            }
        }

        const hasNoMainItems = highestMainAcquiredIndex === -1 && completedOwnedCount === 0;
        const hasAStarter = Array.from(acquired).some(id => starterItemIds.includes(String(id)));

        // 1. Starting Items (Only early game, if no main/custom item finished)
        if (gameTime < 420 && hasNoMainItems && !hasAStarter) {
            let robustStarting = starting;
            if (!robustStarting || robustStarting.length === 0) {
                if (stateRefs.current.isJungle) robustStarting = ["1102"];
                else if (me.position === 'UTILITY' || me.position === 'support') robustStarting = ["3865"];
                else robustStarting = ["1055"];
            }
            for (const id of robustStarting) {
                if (!acquired.has(String(id))) return id;
            }
        }

        // 2. First Core Item Priority (recommended or adaptive progression)
        if (completedOwnedCount === 0 && nextMainItem) {
            return nextMainItem;
        }

        // 3. Upgraded Boots Priority after first item
        if (!hasUpgradedBoots) {
            const bootToSuggest = bootsRec || "1001";
            if (!acquired.has(String(bootToSuggest))) return bootToSuggest;
        }

        // 4. Remaining Main Items
        if (nextMainItem) {
            return nextMainItem;
        }

        return null; // Full build or no suggestion available
    };

    const hasValidBuild = Boolean(
        buildData && !buildData.error && !buildData.notFound && buildData.items &&
        ((buildData.items.core && buildData.items.core.length > 0) || (buildData.items.starting && buildData.items.starting.length > 0))
    );
    const showBuild = stateRefs.current.settings.itemBuild !== false && Boolean(buildData || champName);
    const stats = computeStats();

    // Adaptive surface opacity (protects legibility on bright winter/Snowdown maps and ARAM while honoring user slider)
    const userOpacity = Math.max(0.35, Math.min(0.98, Number(overlaySettings?.overlayOpacity ?? 0.85)));
    const mapStr = `${liveData?.gameData?.mapName || ''} ${liveData?.gameData?.mapMode || ''}`.toLowerCase();
    const isBrightMap = mapStr.includes('snow') || mapStr.includes('winter') || mapStr.includes('frost') || mapStr.includes('howling') || mapStr.includes('aram') || liveData?.gameData?.mapNumber === 12;
    const isWinterSeason = [10, 11, 0, 1].includes(new Date().getMonth());
    const effectiveOpacity = overlaySettings?.adaptiveOpacity !== false
        ? (isBrightMap ? Math.max(userOpacity, 0.90) : (isWinterSeason ? Math.max(userOpacity, 0.84) : Math.max(userOpacity, 0.72)))
        : userOpacity;
    const cardSurfaceStyle = { backgroundColor: `rgba(11, 14, 21, ${effectiveOpacity.toFixed(2)})` };

    const showObjTimersBar = Boolean(liveData?.gameData && stateRefs.current.settings.objectiveTimer !== false && stateRefs.current.settings.jungleTimers !== false);
    const objectiveTimers = (() => {
        if (!liveData?.gameData) return [];
        const gt = liveData.gameData.gameTime || 0;
        const evts = liveData.events?.Events || [];
        const fmt = (sec) => {
            const s = Math.max(0, Math.ceil(sec));
            const m = Math.floor(s / 60);
            const r = s % 60;
            return `${m}:${r < 10 ? '0' : ''}${r}`;
        };
        const items = [];
        if (gt < 75) {
            items.push({ label: 'Buffs/Camps', rem: Math.max(0, 55 - gt), readyText: 'UP (0:55)', accent: 'text-emerald-400' });
            items.push({ label: 'Gromp/Krugs', rem: Math.max(0, 67 - gt), readyText: 'UP (1:07)', accent: 'text-emerald-300' });
        }
        if (gt < 200) {
            items.push({ label: 'Carapateur', rem: Math.max(0, 175 - gt), readyText: 'UP (2:55)', accent: 'text-cyan-400' });
        }
        const dragons = evts.filter(e => e.EventName === 'DragonKill');
        const nextDrake = dragons.length > 0 ? dragons[dragons.length - 1].EventTime + 300 : 300;
        items.push({ label: 'Drake', rem: Math.max(0, nextDrake - gt), readyText: 'DISPO', accent: 'text-orange-400' });

        const hordes = evts.filter(e => e.EventName === 'HordeKill');
        if (gt < 840 && hordes.length < 3) {
            items.push({ label: 'Larves', rem: Math.max(0, 480 - gt), readyText: 'DISPO', accent: 'text-purple-400' });
        }
        const heralds = evts.filter(e => e.EventName === 'HeraldKill');
        if (gt < 1200 && heralds.length === 0) {
            items.push({ label: 'Héraut', rem: Math.max(0, 840 - gt), readyText: 'DISPO', accent: 'text-indigo-400' });
        }
        const barons = evts.filter(e => e.EventName === 'BaronKill');
        const nextBaron = barons.length > 0 ? barons[barons.length - 1].EventTime + 360 : 1200;
        items.push({ label: 'Baron', rem: Math.max(0, nextBaron - gt), readyText: 'DISPO', accent: 'text-fuchsia-400' });
        return items.slice(0, 4);
    })();

    if ((!toasts || toasts.length === 0) && stats === null && !showBuild && !showObjTimersBar) return null;

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none'
        }}>
            {showObjTimersBar && objectiveTimers.length > 0 && (
                <DraggableWidget id="timers_hud_v1" defaultPosition={{ x: Math.max(24, Math.round(window.innerWidth / 2 - 220)), y: 16 }} className="pointer-events-auto">
                    <div
                        style={cardSurfaceStyle}
                        className="border border-white/15 rounded-2xl px-4 py-2 flex items-center gap-4 shadow-none"
                    >
                        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-white/60">
                            <Timer className="w-3.5 h-3.5 text-amber-400" />
                            Objectifs
                        </div>
                        <div className="h-3.5 w-px bg-white/15" />
                        <div className="flex items-center gap-3.5">
                            {objectiveTimers.map(tm => {
                                const min = Math.floor(tm.rem / 60);
                                const sec = Math.floor(tm.rem % 60);
                                const str = tm.rem <= 0 ? tm.readyText : `${min}:${sec < 10 ? '0' : ''}${sec}`;
                                return (
                                    <div key={tm.label} className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-bold text-white/65 uppercase">{tm.label}</span>
                                        <span className={`text-[11px] font-black tabular-nums ${tm.rem <= 0 ? tm.accent : (tm.rem <= 30 ? 'text-amber-300' : 'text-white')}`}>
                                            {str}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </DraggableWidget>
            )}

            <DraggableWidget id="build_hud" defaultPosition={{ x: 24, y: 24 }} className="flex flex-col gap-4 items-start transition-opacity pointer-events-auto">
                {showBuild && (
                    <div
                        style={cardSurfaceStyle}
                        className="w-[360px] border border-white/15 rounded-[28px] p-5 flex flex-col gap-4 shadow-none relative overflow-hidden animate-in slide-in-from-left-8 fade-in duration-500"
                    >
                        {/* Light Reflections */}
                        <div className="absolute top-0 left-[10%] right-[10%] h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent" />

                        <div className="flex flex-col gap-3 relative z-10">
                            <div className="text-[11px] font-black text-amber-50/80 uppercase tracking-[0.25em] flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2">
                                    <Sparkles className="w-3 h-3 text-amber-400" />
                                    Build ({champName || buildData?.champion || '...'})
                                </span>
                                {buildData?.highestWrLabel && (
                                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 tracking-wider">
                                        {buildData.highestWrLabel} WR
                                    </span>
                                )}
                            </div>

                            {!hasValidBuild ? (
                                <div className="flex items-center gap-3 bg-rose-500/15 border border-rose-500/30 rounded-2xl p-3.5 text-rose-200">
                                    <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-bold text-white">Aucun build trouvé</span>
                                        <span className="text-[11px] text-rose-200/80 leading-snug">
                                            {buildData ? 'Aucun build trouvé ou une erreur est survenue pour ce champion/rôle.' : 'Chargement des données méta en cours...'}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="flex flex-col gap-2.5 bg-black/30 p-3 rounded-[20px] ring-1 ring-white/10">
                                        <div className="flex flex-wrap gap-2 items-center">
                                            {/* Starting Items */}
                                            {(buildData.items.starting || []).map((id, idx) => (
                                                <div key={'start-' + id + '-' + idx} className="w-9 h-9 rounded-xl border border-white/25 overflow-hidden" title="Starter">
                                                    <img src={`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion}/img/item/${id}.png`} className="w-[115%] h-[115%] object-cover -translate-x-[7.5%] -translate-y-[7.5%]" onError={(e) => { e.target.style.display = 'none'; }} />
                                                </div>
                                            ))}

                                            {buildData.items.core?.length > 0 && <span className="text-white/40 text-[10px] font-black mx-1">►</span>}

                                            {/* Core Items */}
                                            {(buildData.items.core || []).map((id, idx) => (
                                                <div key={'core-' + id + '-' + idx} className="w-9 h-9 rounded-xl border border-amber-400/70 overflow-hidden relative" title="Core Item">
                                                    <div className="absolute inset-0 ring-1 ring-inset ring-white/20 rounded-xl pointer-events-none" />
                                                    <img src={`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion}/img/item/${id}.png`} className="w-[115%] h-[115%] object-cover -translate-x-[7.5%] -translate-y-[7.5%]" onError={(e) => { e.target.style.display = 'none'; }} />
                                                </div>
                                            ))}

                                            {buildData.items.boots?.length > 0 && <span className="text-white/40 text-[10px] font-black mx-1">►</span>}

                                            {/* Boots */}
                                            {(buildData.items.boots || []).map((id, idx) => (
                                                <div key={'boot-' + id + '-' + idx} className="w-9 h-9 rounded-xl border border-cyan-400/70 overflow-hidden relative" title="Boots">
                                                    <div className="absolute inset-0 ring-1 ring-inset ring-white/20 rounded-xl pointer-events-none" />
                                                    <img src={`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion}/img/item/${id}.png`} className="w-[115%] h-[115%] object-cover -translate-x-[7.5%] -translate-y-[7.5%]" onError={(e) => { e.target.style.display = 'none'; }} />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {buildData.items.situational && buildData.items.situational.length > 0 && (
                                        <div className="flex flex-col gap-1.5 mt-1 px-1">
                                            <div className="text-[9px] font-bold text-white/55 uppercase tracking-widest">Situations / Late Game</div>
                                            <div className="flex flex-wrap gap-2 opacity-95">
                                                {buildData.items.situational.slice(0, 5).map((id, idx) => (
                                                    <div key={'sit-' + id + '-' + idx} className="w-7 h-7 rounded-[10px] border border-white/15 overflow-hidden" title="Situational Item">
                                                        <img src={`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion}/img/item/${id}.png`} className="w-[115%] h-[115%] object-cover -translate-x-[7.5%] -translate-y-[7.5%]" onError={(e) => { e.target.style.display = 'none'; }} />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {(() => {
                                        const nextRecId = computeNextItem();
                                        if (!nextRecId) return null;
                                        return (
                                            <div className="flex flex-col gap-1.5 mt-2 px-1">
                                                <div className="text-[10px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                                                    <Sparkles className="w-3 h-3" />
                                                    Prochain Achat Recommandé
                                                </div>
                                                <div className="flex items-center gap-3 bg-gradient-to-r from-amber-500/20 to-transparent p-2 rounded-xl ring-1 ring-amber-500/40">
                                                    <div className="w-11 h-11 rounded-xl border-2 border-amber-400 overflow-hidden relative">
                                                        <div className="absolute inset-0 ring-1 ring-inset ring-white/30 rounded-xl" />
                                                        <img src={`https://ddragon.leagueoflegends.com/cdn/${stateRefs.current.ddVersion}/img/item/${nextRecId}.png`} className="w-[115%] h-[115%] object-cover -translate-x-[7.5%] -translate-y-[7.5%]" onError={(e) => { e.target.style.display = 'none'; }} />
                                                    </div>
                                                    <span className="text-white/95 text-[11px] font-bold">Concentrez vos golds sur cet objet</span>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </>
                            )}
                        </div>
                    </div>
                )}

                {toasts && toasts.some(t => t.type !== 'skill' && t.type !== 'ward' && t.type !== 'objective') && (
                    <div className="flex flex-col gap-4 items-start pb-4">
                        {toasts.filter(toast => toast.type !== 'skill' && toast.type !== 'ward' && toast.type !== 'objective').map(toast => {
                            const Icon = toast.icon || AlertCircle;

                            if (toast.type === 'winrate') {
                                const isWinning = parseFloat(toast.prob) >= 50;
                                return (
                                    <div
                                        key={toast.id}
                                        style={cardSurfaceStyle}
                                        className={`w-[380px] border border-white/15 rounded-[28px] p-6 flex flex-col gap-5 relative overflow-hidden shadow-none transition-all duration-500 ease-out ${toast.isLeaving ? 'opacity-0 -translate-x-8 scale-95' : 'animate-in slide-in-from-left-8 fade-in'}`}
                                    >
                                        <div className="absolute top-0 left-[20%] right-[20%] h-[1px] bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                                        <img src={MainLogo} alt="Background Logo" className="absolute -top-6 -left-6 w-48 h-48 object-contain opacity-20 pointer-events-none" />

                                        <div className="flex items-center relative z-10 pl-6">
                                            <div className="flex-1 min-w-0">
                                                <div className="text-[11px] font-black text-white/60 uppercase tracking-[0.28em] mb-1.5">
                                                    {toast.title}
                                                </div>
                                                <div className="flex items-baseline gap-2 mb-1">
                                                    <div className="text-[17px] font-black text-white truncate leading-tight">
                                                        Chance de Victoire
                                                    </div>
                                                </div>
                                                <div className="text-[13px] text-white/80 font-medium leading-snug">
                                                    {toast.status}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="w-full relative z-10 flex flex-col gap-2">
                                            <div className="flex justify-between items-end px-1">
                                                <div className="flex flex-col">
                                                    <span className={`text-[11px] font-black uppercase tracking-[0.2em] mb-1.5 opacity-85 ${isWinning ? 'text-cyan-300' : 'text-white'}`}>Alliés</span>
                                                    <span className={`text-[20px] font-black leading-none ${isWinning ? 'text-cyan-400' : 'text-white'}`}>{toast.prob}%</span>
                                                </div>
                                                <div className="flex flex-col items-end">
                                                    <span className={`text-[11px] font-black uppercase tracking-[0.2em] mb-1.5 opacity-85 ${!isWinning ? 'text-rose-300' : 'text-white'}`}>Ennemis</span>
                                                    <span className={`text-[20px] font-black leading-none ${!isWinning ? 'text-rose-400' : 'text-white'}`}>{(100 - parseFloat(toast.prob)).toFixed(1)}%</span>
                                                </div>
                                            </div>
                                            <div className="w-full h-5 bg-black/60 rounded-full overflow-hidden ring-1 ring-white/15 relative">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-[1500ms] ease-out relative ${isWinning ? 'bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-400' : 'bg-gradient-to-r from-orange-700 via-orange-500 to-rose-400'}`}
                                                    style={{ width: `${toast.prob}%` }}
                                                >
                                                    <div className="absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white/50 to-transparent rounded-r-full" />
                                                </div>
                                                <div className="absolute top-0 bottom-0 left-1/2 w-[2px] bg-white/50 -translate-x-1/2 z-10" />
                                            </div>
                                        </div>

                                        <div className="absolute bottom-0 left-0 h-[3px] bg-white/10 w-full">
                                            <div
                                                className={`h-full ${isWinning ? 'bg-cyan-400' : 'bg-rose-400'}`}
                                                style={{ width: '100%', animation: `toastProgress ${toast.duration || 8000}ms linear forwards` }}
                                            />
                                        </div>
                                    </div>
                                );
                            }

                            // Standard Premium Toast
                            return (
                                <div
                                    key={toast.id}
                                    style={cardSurfaceStyle}
                                    className={`w-[320px] border border-white/15 rounded-[22px] p-4 flex items-center gap-4 relative overflow-hidden shadow-none transition-all duration-500 ease-out ${toast.isLeaving ? 'opacity-0 -translate-x-8 scale-95' : 'animate-in slide-in-from-left-8 fade-in'}`}
                                >
                                    <div className={`relative shrink-0 w-12 h-12 rounded-[16px] flex items-center justify-center ring-1 ring-white/15 overflow-hidden ${toast.imageUrl ? 'bg-transparent' : toast.iconColor}`}>
                                        {toast.imageUrl ? (
                                            <img src={toast.imageUrl} alt="" className="w-[115%] h-[115%] object-cover absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" onError={(e) => { e.target.style.display = 'none'; }} />
                                        ) : toast.letter ? (
                                            <span className="text-white font-black text-xl">{toast.letter}</span>
                                        ) : (
                                            <Icon className="w-6 h-6 text-white" />
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0 pr-2 z-10">
                                        <div className="text-[9px] font-black text-white/55 uppercase tracking-[0.25em] mb-1">
                                            {toast.title || "SYSTEM"}
                                        </div>
                                        <div className="text-[14px] font-bold text-white truncate leading-tight mb-0.5">
                                            {toast.name}
                                        </div>
                                        <div className="text-[11px] text-white/75 font-medium leading-snug">
                                            {toast.status}
                                        </div>
                                    </div>

                                    <div className="absolute bottom-0 left-0 h-[3px] bg-transparent w-full">
                                        <div
                                            className={`h-full opacity-55 rounded-full ${toast.iconColor ? toast.iconColor.replace('bg-', 'text-') : 'text-white'}`}
                                            style={{ width: '100%', animation: `toastProgress ${toast.duration || 8000}ms linear forwards`, backgroundColor: 'currentColor' }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </DraggableWidget>

            {/* OBJECTIF TOASTS */}
            {toasts && toasts.some(t => t.type === 'objective') && (
                <DraggableWidget id="objective_hud_v2" defaultPosition={{ x: 24, y: 300 }} className="flex flex-col gap-3 items-start transition-opacity pointer-events-auto">
                    {toasts.filter(toast => toast.type === 'objective').map(toast => (
                        <div
                            key={toast.id}
                            style={cardSurfaceStyle}
                            className={`w-[320px] border border-white/15 rounded-[22px] p-4 pt-5 pl-14 flex flex-col relative overflow-hidden shadow-none transition-all duration-500 ease-out ${toast.isLeaving ? 'opacity-0 -translate-x-8 scale-95' : 'animate-in slide-in-from-left-8 fade-in'}`}
                        >
                            {toast.imageUrl && (
                                <img src={toast.imageUrl} alt="Objective" className="absolute -top-3 -left-3 w-20 h-20 object-contain opacity-45 pointer-events-none" />
                            )}

                            <div className="relative z-10 pl-2 pointer-events-none">
                                <div className="text-[10px] font-black text-white/60 uppercase tracking-[0.25em] mb-1 pointer-events-none">
                                    {toast.title}
                                </div>
                                <div className="text-[16px] font-black text-white truncate leading-tight mb-1 pointer-events-none">
                                    {toast.name}
                                </div>
                                <div className="text-[13px] text-white/80 font-medium leading-snug break-words pointer-events-none">
                                    {toast.status}
                                </div>
                            </div>

                            <div className="absolute bottom-0 left-0 h-[3px] bg-transparent w-full pointer-events-none">
                                <div
                                    className={`h-full opacity-55 rounded-full pointer-events-none ${toast.iconColor ? toast.iconColor.replace('bg-', 'text-') : 'text-white'}`}
                                    style={{ width: '100%', animation: `toastProgress ${toast.duration || 12000}ms linear forwards`, backgroundColor: 'currentColor' }}
                                />
                            </div>
                        </div>
                    ))}
                </DraggableWidget>
            )}

            {/* SKILL & WARD TOASTS */}
            {toasts && toasts.some(t => t.type === 'skill' || t.type === 'ward') && (
                <DraggableWidget id="notifs_hud_v7" defaultPosition={{ x: window.innerWidth - 670 > 0 ? window.innerWidth - 670 : 800, y: window.innerHeight - 480 > 0 ? window.innerHeight - 480 : 300 }} className="flex flex-col gap-3 items-end mb-2 transition-opacity pointer-events-auto">
                    {toasts.filter(toast => toast.type === 'skill' || toast.type === 'ward').map(toast => {
                        const Icon = toast.icon || AlertCircle;
                        return (
                            <div
                                key={toast.id}
                                style={cardSurfaceStyle}
                                className={`w-[320px] border border-white/15 rounded-[22px] p-4 flex items-center gap-4 relative overflow-hidden shadow-none flex-row-reverse transition-all duration-500 ease-out ${toast.isLeaving ? 'opacity-0 translate-x-8 scale-95' : 'animate-in slide-in-from-right-8 fade-in'}`}
                            >
                                <div className={`relative shrink-0 w-12 h-12 rounded-[16px] flex items-center justify-center ring-1 ring-white/15 overflow-hidden pointer-events-none ${toast.imageUrl ? 'bg-transparent' : toast.iconColor}`}>
                                    {toast.imageUrl ? (
                                        <img src={toast.imageUrl} alt="Skill/Ward" className="w-full h-full object-cover pointer-events-none" onError={(e) => { e.target.style.opacity = 0; }} />
                                    ) : toast.letter ? (
                                        <span className="text-white font-black text-xl pointer-events-none">{toast.letter}</span>
                                    ) : (
                                        <Icon className="w-6 h-6 text-white pointer-events-none" />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0 pl-2 z-10 text-right pointer-events-none">
                                    <div className="text-[9px] font-black text-white/55 uppercase tracking-[0.25em] mb-1 pointer-events-none">
                                        {toast.title || "SYSTEM"}
                                    </div>
                                    <div className="text-[14px] font-bold text-white truncate leading-tight mb-0.5 pointer-events-none">
                                        {toast.name}
                                    </div>
                                    <div className="text-[11px] text-white/75 font-medium leading-snug break-words whitespace-normal text-right pointer-events-none">
                                        {toast.status}
                                    </div>
                                </div>

                                <div className="absolute bottom-0 right-0 h-[3px] bg-transparent w-full pointer-events-none">
                                    <div
                                        className={`h-full opacity-55 rounded-full pointer-events-none ${toast.iconColor ? toast.iconColor.replace('bg-', 'text-') : 'text-white'}`}
                                        style={{ width: '100%', animation: `toastProgress ${toast.duration || 8000}ms linear forwards`, backgroundColor: 'currentColor', float: 'right' }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </DraggableWidget>
            )}

            {stats && (
                <DraggableWidget id="stats_hud_v8" defaultPosition={{ x: window.innerWidth - 570 > 0 ? window.innerWidth - 570 : 800, y: window.innerHeight - 350 > 0 ? window.innerHeight - 350 : 500 }} className="flex flex-col items-end gap-5 transition-opacity pointer-events-auto">
                    <div
                        style={cardSurfaceStyle}
                        className="border border-white/15 shadow-none rounded-[26px] p-5 flex flex-col gap-3.5 select-none relative overflow-hidden w-[220px]"
                    >
                        <div className="absolute top-0 left-[20%] right-[20%] h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                        <div className="absolute bottom-0 left-[20%] right-[20%] h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent pointer-events-none" />

                        {[
                            { label: 'GPM', me: stats.me.gpm, ref: stats.ref.gpm, isHigherBetter: true },
                            { label: 'CSM', me: stats.me.csm, ref: stats.ref.csm, isHigherBetter: true },
                            { label: 'KP', me: stats.me.kp, ref: stats.ref.kp, isHigherBetter: true },
                            { label: 'VISION', me: stats.me.vision, ref: stats.ref.vision, isHigherBetter: true }
                        ].map(stat => {
                            const meVal = parseFloat(stat.me);
                            const refVal = parseFloat(stat.ref);
                            const isWinning = stat.isHigherBetter ? meVal >= refVal : meVal <= refVal;
                            return (
                                <div key={stat.label} className="flex justify-between items-center w-full relative z-10 px-1 pointer-events-none">
                                    <span className="font-black text-white/65 text-[13px] tracking-widest uppercase pointer-events-none">{stat.label}</span>
                                    <div className="text-[16px] tabular-nums text-right ml-4 font-black pointer-events-none">
                                        <span className={isWinning ? 'text-white pointer-events-none' : 'text-rose-400 pointer-events-none'}>{stat.me}</span>
                                    </div>
                                </div>
                            )
                        })}

                        <div className="h-px w-full bg-gradient-to-r from-transparent via-white/25 to-transparent my-1 pointer-events-none" />

                        {/* LVL */}
                        <div className="flex justify-between items-center w-full relative z-10 px-1 pointer-events-none">
                            <div className="absolute -left-5 top-1/2 -translate-y-1/2 w-[5px] h-6 bg-indigo-500 rounded-r-full pointer-events-none" />
                            <span className="font-black text-indigo-300 text-[13px] tracking-widest leading-none pointer-events-none">LVL</span>
                            <div className="text-[18px] tabular-nums text-right ml-4 font-black leading-none pointer-events-none">
                                <span className={stats.me.lvl >= stats.ref.lvl ? 'text-white pointer-events-none' : 'text-rose-400 pointer-events-none'}>{stats.me.lvl}</span>
                            </div>
                        </div>
                    </div>
                </DraggableWidget>
            )}
        </div>
    );
}
