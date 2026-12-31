let BrowserWindow = null;
let app = null;
try {
    const electron = require('electron');
    if (electron && typeof electron === 'object') {
        BrowserWindow = electron.BrowserWindow;
        app = electron.app;
    }
} catch (e) { }

const cheerio = require('cheerio');

const DEEP_PLATFORM_MAP = {
    EUW: 'EUW1', EUW1: 'EUW1', NA: 'NA1', NA1: 'NA1', KR: 'KR',
    EUNE: 'EUN1', EUN1: 'EUN1', BR: 'BR1', BR1: 'BR1', TR: 'TR1', TR1: 'TR1',
    JP: 'JP1', JP1: 'JP1', TW: 'TW2', TW2: 'TW2', SG: 'SG2', SG2: 'SG2',
    VN: 'VN2', VN2: 'VN2', LAN: 'LA1', LA1: 'LA1', LAS: 'LA2', LA2: 'LA2',
    OCE: 'OC1', OC1: 'OC1', OC: 'OC1', RU: 'RU', PH: 'PH2', PH2: 'PH2',
    TH: 'TH2', TH2: 'TH2', ME: 'ME1', ME1: 'ME1'
};

const OPGG_REGION_MAP = {
    EUW: 'euw', EUW1: 'euw', NA: 'na', NA1: 'na', KR: 'kr',
    EUNE: 'eune', EUN1: 'eune', BR: 'br', BR1: 'br', TR: 'tr', TR1: 'tr',
    JP: 'jp', JP1: 'jp', TW: 'tw', TW2: 'tw', SG: 'sg', SG2: 'sg',
    VN: 'vn', VN2: 'vn', LAN: 'lan', LA1: 'lan', LAS: 'las', LA2: 'las',
    OCE: 'oce', OC1: 'oce', OC: 'oce', RU: 'ru', PH: 'ph', PH2: 'ph',
    TH: 'th', TH2: 'th', ME: 'me', ME1: 'me'
};

const REGION_DISPLAY_MAP = {
    EUW1: 'EUW', NA1: 'NA', EUN1: 'EUNE', BR1: 'BR', TR1: 'TR',
    JP1: 'JP', TW2: 'TW', SG2: 'SG', VN2: 'VN', LA1: 'LAN',
    LA2: 'LAS', OC1: 'OCE', PH2: 'PH', TH2: 'TH', ME1: 'ME'
};

const BOOT_IDS = ['1001', '3006', '3047', '3111', '3158', '3020', '3117', '3009', '3119', '2422', '4401'];
const CLEAR_SHEET_CSV = 'https://docs.google.com/spreadsheets/d/1jE8bnlnIJnmWv9pnVW9veMKRXJNaaJf5tneQB3xUkbI/export?format=csv';
const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

class Scraper {
    constructor() {
        this.taskQueue = [];
        this.processing = false;
        this.statsCache = new Map();
        this.dataCache = new Map();
        this.memCache = new Map();
        this.browserTaskPromises = new Map();
        this.searchPromises = new Map();
        this.deepResolvePromises = new Map();
        this.deepPuuidCache = new Map();
        this.proDeepPuuidFallback = new Map();
        this._lolEsportsKeyPromise = null;
        this.opggHtmlCache = new Map();
        this.opggHtmlPromises = new Map();
        this.rankHistPromises = new Map();
        this.lpGainsPromises = new Map();
        this.rawMatchTimelineCache = new Map();
        this._saveTimer = null;

        this.fs = require('fs');
        this.path = require('path');
        const baseDir = (app && app.isPackaged) ? app.getPath('userData') : process.cwd();
        this.cacheFile = this.path.join(baseDir, 'scraper_cache_v2.json');
        this.globalDataCacheFile = this.path.join(baseDir, 'global_data_cache_v2.json');

        this.loadCache();
        this.loadGlobalDataCache();

        this.workerWindow = null;
    }

    normalizeRegion(region = 'EUW') {
        const up = String(region || 'EUW').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return REGION_DISPLAY_MAP[up] || up || 'EUW';
    }

    toDeepPlatform(region = 'EUW') {
        const up = String(region || 'EUW').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return DEEP_PLATFORM_MAP[up] || 'EUW1';
    }

    toOpggRegion(region = 'EUW') {
        const up = String(region || 'EUW').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return OPGG_REGION_MAP[up] || 'euw';
    }

    toRomanDivision(div) {
        const map = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', '1': 'I', '2': 'II', '3': 'III', '4': 'IV' };
        if (map[div]) return map[div];
        const s = String(div || '').toUpperCase().trim();
        return ['I', 'II', 'III', 'IV'].includes(s) ? s : '';
    }

    normalizeRankObj(tier, division, lp = 0, wins = 0, losses = 0) {
        const cleanTier = String(tier || 'UNRANKED').toUpperCase().trim() || 'UNRANKED';
        const isApex = ['MASTER', 'GRANDMASTER', 'CHALLENGER', 'UNRANKED'].includes(cleanTier);
        return {
            tier: cleanTier,
            division: isApex ? '' : this.toRomanDivision(division),
            lp: parseInt(lp, 10) || 0,
            wins: parseInt(wins, 10) || 0,
            losses: parseInt(losses, 10) || 0
        };
    }

    async fetchWithTimeout(url, opts = {}, timeoutMs = 10000) {
        const headers = { 'User-Agent': DEFAULT_UA, ...(opts.headers || {}) };
        if (url.startsWith('https://b2c-api-cdn.deeplol.gg')) {
            headers.Origin = 'https://www.deeplol.gg';
            headers.Referer = 'https://www.deeplol.gg/';
        }
        return fetch(url, { ...opts, headers, signal: AbortSignal.timeout(timeoutMs) });
    }

    async fetchJson(url, opts = {}, timeoutMs = 10000) {
        const res = await this.fetchWithTimeout(url, opts, timeoutMs);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        return res.json();
    }

    async fetchText(url, opts = {}, timeoutMs = 10000) {
        const res = await this.fetchWithTimeout(url, opts, timeoutMs);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        return res.text();
    }

    /** Format DDragon/API short patch (e.g. "16.23") into Riot Season display notation ("26.23"). */
    formatDisplayPatch(sv) {
        const parts = String(sv || '16.23').split('.');
        const maj = parseInt(parts[0], 10);
        if (!isNaN(maj) && maj >= 15 && maj < 25) return `${maj + 10}.${parts[1] || '1'}`;
        return String(sv || '26.23');
    }

    async getLatestPatch() {
        const cacheKey = 'latest_patch_info_v2';
        const cached = this.getCachedData(cacheKey, 1800000);
        if (cached) return cached;

        let ddVersion = '16.23.1';
        let shortVersion = '16.23';
        try {
            const [versions, deepVer] = await Promise.all([
                this.fetchJson('https://ddragon.leagueoflegends.com/api/versions.json', {}, 6000).catch(() => null),
                this.fetchJson('https://b2c-api-cdn.deeplol.gg/champion/version?cnt=3', {}, 6000).catch(() => null)
            ]);
            if (Array.isArray(versions) && versions[0]) {
                ddVersion = versions[0];
                const parts = ddVersion.split('.');
                if (parts.length >= 2) shortVersion = `${parts[0]}.${parts[1]}`;
            }
            if (deepVer?.recent_version) {
                shortVersion = String(deepVer.recent_version);
            }
        } catch (e) { }
        const info = { ddVersion, shortVersion, displayPatch: this.formatDisplayPatch(shortVersion) };
        this.setCachedData(cacheKey, info);
        return info;
    }

    async getDDragonMaps() {
        const cacheKey = 'ddragon_maps_v2';
        const cached = this.getCachedData(cacheKey, 21600000);
        if (cached) return cached;

        const { ddVersion } = await this.getLatestPatch();
        const [champRes, spellRes, runeRes] = await Promise.all([
            this.fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/champion.json`).catch(() => null),
            this.fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/summoner.json`).catch(() => null),
            this.fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/runesReforged.json`).catch(() => null)
        ]);

        const idToChamp = {};
        const slugToChamp = {};
        if (champRes?.data) {
            for (const c of Object.values(champRes.data)) {
                const entry = { key: String(c.key), id: c.id, name: c.name, tags: c.tags || [] };
                idToChamp[String(c.key)] = entry;
                slugToChamp[c.id.toLowerCase()] = entry;
                slugToChamp[c.name.toLowerCase().replace(/[^a-z0-9]/g, '')] = entry;
                slugToChamp[c.name.toLowerCase()] = entry;
            }
        }
        // Common OP.GG / URL aliases
        if (slugToChamp['monkeyking']) slugToChamp['wukong'] = slugToChamp['monkeyking'];
        if (slugToChamp['nunu']) slugToChamp['nunuwillump'] = slugToChamp['nunu'];
        if (slugToChamp['renata']) slugToChamp['renataglasc'] = slugToChamp['renata'];

        const spellNameToId = {
            summonerflash: '4', flash: '4',
            summonerdot: '14', ignite: '14',
            summonerteleport: '12', teleport: '12',
            summonerheal: '7', heal: '7',
            summonerboost: '1', cleanse: '1',
            summonerexhaust: '3', exhaust: '3',
            summonerhaste: '6', ghost: '6',
            summonersmite: '11', smite: '11',
            summonerbarrier: '21', barrier: '21'
        };
        if (spellRes?.data) {
            for (const sp of Object.values(spellRes.data)) {
                spellNameToId[sp.id.toLowerCase()] = String(sp.key);
                spellNameToId[sp.name.toLowerCase()] = String(sp.key);
            }
        }

        const runeMap = {};
        if (Array.isArray(runeRes)) {
            runeRes.forEach(tree => {
                const treeId = String(tree.id);
                tree.slots.forEach((slot, rowIdx) => {
                    slot.runes.forEach(r => {
                        runeMap[String(r.id)] = { tree: treeId, row: rowIdx, name: r.name, icon: r.icon };
                    });
                });
            });
        }

        const maps = { ddVersion, idToChamp, slugToChamp, spellNameToId, runeMap };
        if (Object.keys(idToChamp).length > 50) {
            this.setCachedData(cacheKey, maps);
        }
        return maps;
    }

    resolveChampionSlug(input, maps) {
        const raw = String(input || '').trim();
        const lower = raw.toLowerCase();
        const compact = lower.replace(/[^a-z0-9]/g, '');
        if (maps?.idToChamp?.[raw]) return maps.idToChamp[raw];
        if (maps?.slugToChamp?.[lower]) return maps.slugToChamp[lower];
        if (maps?.slugToChamp?.[compact]) return maps.slugToChamp[compact];
        const aliasMap = {
            wukong: 'MonkeyKing', nunuwillump: 'Nunu', renataglasc: 'Renata',
            belveth: 'Belveth', chogath: 'Chogath', drmundo: 'DrMundo',
            kaisa: 'Kaisa', khazix: 'Khazix', kogmaw: 'KogMaw',
            leblanc: 'Leblanc', leesin: 'LeeSin', masteryi: 'MasterYi',
            reksai: 'RekSai', tahmkench: 'TahmKench', twistedfate: 'TwistedFate',
            velkoz: 'Velkoz', xinzhao: 'XinZhao', aurelionsol: 'AurelionSol',
            jarvaniv: 'JarvanIV', missfortune: 'MissFortune', ksante: 'KSante'
        };
        const id = aliasMap[compact] || (raw.charAt(0).toUpperCase() + raw.slice(1));
        return { key: maps?.slugToChamp?.[id.toLowerCase()]?.key || '0', id, name: raw || id };
    }

    loadGlobalDataCache() {
        try {
            if (this.fs.existsSync(this.globalDataCacheFile)) {
                const raw = this.fs.readFileSync(this.globalDataCacheFile, 'utf8');
                const data = JSON.parse(raw);
                const now = Date.now();
                for (const [key, val] of Object.entries(data)) {
                    // Skip legacy heavy match histories if any remained on disk
                    if (key.startsWith('match_hist_')) continue;
                    if (now - (val?.timestamp || 0) < 6 * 60 * 60 * 1000) {
                        this.dataCache.set(key, val);
                    }
                }
                console.log(`[Scraper] Loaded global data cache with ${this.dataCache.size} items.`);
            }
        } catch (e) {
            console.error("[Scraper] Failed to load global cache", e);
        }
    }

    saveGlobalDataCache() {
        if (this._saveTimer) clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            try {
                // Keep persistent cache bounded to <= 90 lightweight entries
                while (this.dataCache.size > 90) {
                    const oldestKey = this.dataCache.keys().next().value;
                    this.dataCache.delete(oldestKey);
                }
                const data = {};
                for (const [key, val] of this.dataCache.entries()) {
                    data[key] = val;
                }
                this.fs.promises.writeFile(this.globalDataCacheFile, JSON.stringify(data)).catch(() => {});
            } catch (e) { }
        }, 2000);
    }

    getCachedData(key, maxAgeMs = 1800000) { // Default 30 min
        const memHit = this.memCache.get(key);
        if (memHit && (Date.now() - memHit.timestamp < maxAgeMs)) {
            return memHit.data;
        }
        const cached = this.dataCache.get(key);
        if (cached && (Date.now() - cached.timestamp < maxAgeMs)) {
            return cached.data;
        }
        return null;
    }

    setCachedData(key, data, { persist = !String(key).startsWith('match_hist_') } = {}) {
        const entry = { timestamp: Date.now(), data };
        if (!persist) {
            if (this.memCache.size >= 24) {
                const oldestKey = this.memCache.keys().next().value;
                this.memCache.delete(oldestKey);
            }
            this.memCache.set(key, entry);
            return;
        }
        this.dataCache.set(key, entry);
        this.saveGlobalDataCache();
    }

    extractJsonArrayAfterMarker(text, marker) {
        if (!text) return null;
        const idx = text.indexOf(marker);
        if (idx === -1) return null;
        const bracketStart = text.indexOf('[', idx);
        if (bracketStart === -1) return null;
        let depth = 0, inStr = false, escaped = false, end = -1;
        for (let i = bracketStart; i < Math.min(text.length, bracketStart + 120000); i++) {
            const ch = text[i];
            if (escaped) { escaped = false; continue; }
            if (ch === '\\') { escaped = true; continue; }
            if (ch === '"') { inStr = !inStr; continue; }
            if (!inStr) {
                if (ch === '[') depth++;
                else if (ch === ']') {
                    depth--;
                    if (depth === 0) { end = i; break; }
                }
            }
        }
        if (end === -1) return null;
        const rawSlice = text.slice(bracketStart, end + 1);
        const cleanSlice = rawSlice.includes('\\"') ? rawSlice.replace(/\\"/g, '"') : rawSlice;
        try { return JSON.parse(cleanSlice); } catch { return null; }
    }

    async fetchOpggHtmlCached(nameQuery, region = 'EUW', timeoutMs = 7000) {
        const normRegion = this.normalizeRegion(region);
        const opRegion = this.toOpggRegion(normRegion);
        const { gameName, tagLine } = this.parseName(nameQuery, normRegion);
        if (!gameName) return '';
        const slug = `${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine || normRegion)}`;
        const key = `${opRegion}:${slug}`.toLowerCase();
        const hit = this.opggHtmlCache.get(key);
        if (hit && Date.now() - hit.ts < 300000) return hit.html;
        if (this.opggHtmlPromises.has(key)) return this.opggHtmlPromises.get(key);

        const p = this.fetchText(`https://www.op.gg/lol/summoners/${opRegion}/${slug}`, {}, timeoutMs)
            .then(html => {
                if (this.opggHtmlCache.size >= 20) {
                    const first = this.opggHtmlCache.keys().next().value;
                    this.opggHtmlCache.delete(first);
                }
                if (html) this.opggHtmlCache.set(key, { ts: Date.now(), html });
                return html || '';
            })
            .catch(() => '')
            .finally(() => this.opggHtmlPromises.delete(key));
        this.opggHtmlPromises.set(key, p);
        return p;
    }

    loadCache() {
        try {
            if (this.fs.existsSync(this.cacheFile)) {
                const raw = this.fs.readFileSync(this.cacheFile, 'utf8');
                const data = JSON.parse(raw);
                // Convert object back to Map, checking expiry (24h)
                for (const [key, val] of Object.entries(data)) {
                    if (Date.now() - (val.timestamp || 0) < 24 * 60 * 60 * 1000) {
                        this.statsCache.set(key, val.data);
                    }
                }
                console.log(`[Scraper] Loaded ${this.statsCache.size} cached profiles.`);
            }
        } catch (e) {
            console.error("[Scraper] Failed to load cache", e);
        }
    }

    saveCache() {
        try {
            const data = {};
            for (const [key, val] of this.statsCache.entries()) {
                data[key] = { timestamp: Date.now(), data: val };
            }
            this.fs.writeFileSync(this.cacheFile, JSON.stringify(data));
        } catch (e) { }
    }

    enqueue(task) {
        return new Promise((resolve, reject) => {
            this.taskQueue.push({ task, resolve, reject });
            this.processQueue();
        });
    }

    async processQueue() {
        if (this.taskQueue.length === 0) return;
        // Keep a single shared hidden browser window to avoid parallel offscreen software-rasterized Chromium spikes
        const maxConcurrent = 1;
        if ((this.currentConcurrent || 0) >= maxConcurrent) return;

        this.currentConcurrent = (this.currentConcurrent || 0) + 1;
        const { task, resolve, reject } = this.taskQueue.shift();
        try {
            const result = await task();
            resolve(result);
        } catch (e) {
            reject(e);
        } finally {
            this.currentConcurrent--;
            this.processQueue();
        }
    }

    logToFile(msg) {
        const time = new Date().toISOString();
        const logMsg = `[${time}] ${msg}\n`;
        try {
            const fs = require('fs');
            const path = require('path');
            const baseDir = (app && app.isPackaged) ? app.getPath('userData') : process.cwd();
            const logPath = this.path.join(baseDir, 'scraper_debug.log');
            this.fs.appendFileSync(logPath, logMsg);
        } catch (e) { console.error("Log failed", e); }
    }

    parseExtPuuid(rawInput, fallbackRegion = 'EUW') {
        const str = String(rawInput || '').trim();
        if (!str.startsWith('ext~')) {
            return { name: str, region: fallbackRegion, isExt: false };
        }
        const parts = str.split('~');
        const region = parts.length >= 3 ? (parts[parts.length - 1] || fallbackRegion) : fallbackRegion;
        const rawName = parts.length >= 3 ? parts.slice(1, -1).join('~') : (parts[1] || '');
        let name = rawName;
        try { name = decodeURIComponent(rawName); } catch { name = rawName; }
        return { name: String(name || '').trim(), region, isExt: true };
    }

    buildExtPuuid(name, region = 'EUW') {
        const normRegion = this.normalizeRegion(region);
        return `ext~${encodeURIComponent(String(name || '').trim()).replace(/~/g, '%7E')}~${normRegion}`;
    }

    async getLoLEsportsHeaders() {
        const envKey = String(process.env.LOLESPORTS_API_KEY || '').trim();
        if (!envKey) return null;
        return {
            'x-api-key': envKey,
            Origin: 'https://lolesports.com',
            Referer: 'https://lolesports.com/'
        };
    }

    async searchSummoner(nameQuery, region = 'EUW') {
        const parsedExt = this.parseExtPuuid(nameQuery, region);
        const query = parsedExt.name;
        const normRegion = this.normalizeRegion(parsedExt.region);
        const profileCacheKey = `profile_v2_${normRegion}_${query.toLowerCase().replace(/\s+/g, '')}`;
        const cachedProfile = this.getCachedData(profileCacheKey, 600000); // 10 min instant cache
        if (cachedProfile) return cachedProfile;

        const cacheKey = `${query.toLowerCase()}-${normRegion}`;
        if (this.searchPromises.has(cacheKey)) {
            this.logToFile(`[SuperScraper] Joining existing search for ${query} [${normRegion}]`);
            return this.searchPromises.get(cacheKey);
        }

        const runSearch = async () => {
            this.logToFile(`[SuperScraper] Starting HTTP search for ${query} [${normRegion}]`);
            console.log(`[SuperScraper] Starting HTTP search for ${query} [${normRegion}]`);

            // Primary: DeepLoL B2C FastAPI (fast, accurate live rank + full match stats across major/SEA servers)
            let result = await this.tryProvider(this.scrapeDeepLol.bind(this), query, normRegion, 'DeepLoL');
            if (result) {
                this.setCachedData(profileCacheKey, result);
                return result;
            }

            // Secondary: OP.GG ai.json + SSR profile HTML (covers all 16 servers incl. LAN/LAS/OCE/RU)
            result = await this.tryProvider(this.scrapeOPGG.bind(this), query, normRegion, 'OP.GG');
            if (result) {
                this.setCachedData(profileCacheKey, result);
                return result;
            }

            this.logToFile('[SuperScraper] All providers failed');
            return null;
        };

        const promise = runSearch();
        this.searchPromises.set(cacheKey, promise);

        try {
            return await promise;
        } finally {
            this.searchPromises.delete(cacheKey);
        }
    }

    async scrapeOPGG(nameQuery, region) {
        const normRegion = this.normalizeRegion(region);
        const opRegion = this.toOpggRegion(normRegion);
        const { gameName, tagLine } = this.parseName(nameQuery, normRegion);
        const slug = `${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine || normRegion)}`;
        const aiUrl = `https://op.gg/lol/summoners/${opRegion}/${slug}/ai.json`;
        const pageUrl = `https://www.op.gg/lol/summoners/${opRegion}/${slug}`;

        const [aiRes, pageHtml] = await Promise.all([
            this.fetchJson(aiUrl, {}, 8000).catch(() => null),
            this.fetchOpggHtmlCached(nameQuery, normRegion, 7000)
        ]);
        if (!aiRes?.identity?.gameName) {
            if (!pageHtml) return null;
            const isNotFound = /summoner is not registered|not registered at op\.gg|summoner not found|404\s*not\s*found/i.test(pageHtml);
            const hasRealSummoner = /"summoner_id"\s*:|"puuid"\s*:\s*"[A-Za-z0-9_-]{20,}"/.test(pageHtml)
                || (/profileIcon\d+\./i.test(pageHtml) && /"level"\s*:\s*[1-9]\d*/.test(pageHtml));
            if (isNotFound || !hasRealSummoner) return null;
        }

        let iconId = 29;
        let level = 0;
        if (pageHtml) {
            const iconMatch = pageHtml.match(/profileIcon(\d+)\./i);
            if (iconMatch) iconId = parseInt(iconMatch[1], 10) || 29;
            const lvlMatch = pageHtml.match(/"level"\s*:\s*(\d+)/);
            if (lvlMatch) level = parseInt(lvlMatch[1], 10) || 0;
        }

        const entries = Array.isArray(aiRes?.rank?.entries) ? aiRes.rank.entries : [];
        const soloEntry = entries.find(e => e.queueType === 'SOLORANKED');
        const flexEntry = entries.find(e => e.queueType === 'FLEXRANKED');
        const parseEntry = (entry) => {
            if (!entry || !entry.tier) return this.normalizeRankObj('UNRANKED', '', 0, 0, 0);
            const parts = String(entry.tier).trim().split(/\s+/);
            return this.normalizeRankObj(parts[0], entry.division || parts[1] || '', entry.lp, entry.wins, entry.losses);
        };

        const resolvedName = aiRes?.identity?.gameName || gameName;
        const resolvedTag = aiRes?.identity?.tagLine || tagLine || normRegion;

        if (Array.isArray(aiRes?.recentGames) && aiRes.recentGames.length > 0) {
            this.setCachedData(`opgg_recent_${normRegion}_${resolvedName}#${resolvedTag}`.toLowerCase(), aiRes.recentGames);
        }

        return this.formatResult({
            name: resolvedName,
            tag: resolvedTag,
            level,
            iconId,
            ranks: { solo: parseEntry(soloEntry), flex: parseEntry(flexEntry) },
            provider: 'OP.GG'
        }, normRegion);
    }

    async tryProvider(providerFn, name, region, providerName) {
        this.logToFile(`[SuperScraper] Attempting ${providerName}...`);
        console.log(`[SuperScraper] Attempting ${providerName}...`);
        try {
            const res = await providerFn(name, region);
            if (res) {
                this.logToFile(`[SuperScraper] Success with ${providerName}`);
                console.log(`[SuperScraper] Success with ${providerName}`);
                return res;
            }
        } catch (e) {
            this.logToFile(`[SuperScraper] ${providerName} failed: ${e.message}`);
            console.error(`[SuperScraper] ${providerName} failed:`, e.message);
        }
        return null;
    }

    // --- U.GG IMPLEMENTATION ---
    async scrapeUGG(nameQuery, region) {
        const REGION_MAP = {
            'EUW': 'euw1', 'NA': 'na1', 'KR': 'kr', 'EUNE': 'eun1', 'BR': 'br1',
            'TR': 'tr1', 'LAS': 'la2', 'LAN': 'la1', 'OCE': 'oc1', 'RU': 'ru',
            'JP': 'jp1', 'PH': 'ph2', 'SG': 'sg2', 'TH': 'th2', 'TW': 'tw2', 'VN': 'vn2'
        };
        // Fallback for regions not mapped
        const regionKey = REGION_MAP[region.toUpperCase()] || region.toLowerCase() + '1';
        const { gameName, tagLine, slug } = this.parseName(nameQuery, region);
        // U.GG URL format
        const url = `https://u.gg/lol/profile/${regionKey}/${slug}/overview`;

        console.log(`[SuperScraper] U.GG Target: ${url}`);

        return this.runBrowserTask(url, async (win) => {
            // Wait for ANY content or 404
            // U.GG uses "gem-profile-page" or "summoner-name"
            const status = await this.waitForSelector(win, 'div[class*="summonerName"], h1.summoner-name, .gem-profile-page');

            if (status !== 'READY') {
                console.log(`[SuperScraper] U.GG Status: ${status}`);
                throw new Error(`Status: ${status}`);
            }

            // Click Update if possible
            await win.webContents.executeJavaScript(`
                (() => {
                    const btns = Array.from(document.querySelectorAll('button'));
                    const upBtn = btns.find(b => b.innerText.includes('Update'));
                    if(upBtn) upBtn.click();
                })()
            `).catch(() => { });

            // Wait for update (optional)
            await new Promise(r => setTimeout(r, 2000));

            // Extract Data
            const data = await win.webContents.executeJavaScript(`
                (() => {
                    try {
                        const clean = t => t ? t.innerText.trim() : "";
                        // Fallback elements for U.GG's changing DOM
                        const nameEl = document.querySelector('.summoner-name') || document.querySelector('[class*="summonerName"]');
                        const name = nameEl ? clean(nameEl).split('#')[0] : "${gameName}";
                        
                        const tagEl = document.querySelector('.tag-line') || document.querySelector('.tag');
                        const tag = tagEl ? clean(tagEl).replace('#','') : "${tagLine}";
                        
                        const levelEl = document.querySelector('.summoner-level') || document.querySelector('.level');
                        const level = levelEl ? parseInt(clean(levelEl)) : 0;
                        
                        // Icon
                        const iconImg = document.querySelector('.profile-icon-image img') || document.querySelector('.profile-icon img') || document.querySelector('img[src*="profileicon"]');
                        let iconId = 29;
                        if(iconImg && iconImg.src) {
                            const m = iconImg.src.match(/\\/(\\d+)\\.(png|jpg)/i) || iconImg.src.match(/profileicon\\/(\\d+)/i);
                            if(m) iconId = parseInt(m[1]);
                        }

                        // Ranks
                        const scrapeRank = (type) => { // 'Solo' or 'Flex'
                            // Find tile
                            const tiles = Array.from(document.querySelectorAll('.rank-tile, .rank-card'));
                            const tile = tiles.find(t => t.innerText && t.innerText.toUpperCase().includes(type.toUpperCase()));
                            
                            if(!tile) return { tier: 'UNRANKED', division: '', lp: 0, wins: 0, losses: 0 };
                            
                            const tierEl = tile.querySelector('.rank-text strong') || tile.querySelector('.tier');
                            const tierText = clean(tierEl);
                            
                            const parts = tierText.split(' ');
                            const tier = parts[0] ? parts[0].toUpperCase() : 'UNRANKED';
                            const division = parts[1] || '';
                            
                            const lpEl = tile.querySelector('.lp') || tile.querySelector('.rank-lp');
                            const lp = parseInt(clean(lpEl)) || 0;
                            
                            const wEl = tile.querySelector('.wins');
                            const lEl = tile.querySelector('.losses');
                            const wins = wEl ? parseInt(clean(wEl)) : 0;
                            const losses = lEl ? parseInt(clean(lEl)) : 0;
                            
                            return { tier, division, lp, wins, losses };
                        };

                        return {
                            name, tag, level, iconId,
                            ranks: { solo: scrapeRank('Solo'), flex: scrapeRank('Flex') }
                        };
                    } catch(e) { return { error: e.toString() }; }
                })()
            `);

            if (!data || data.error) throw new Error(data ? data.error : "Unknown JS Error");
            return this.formatResult(data, region);
        });
    }

    // --- LEAGUEOFGRAPHS IMPLEMENTATION ---
    async scrapeLOG(nameQuery, region) {
        const REGION_MAP = {
            'EUW': 'euw', 'NA': 'na', 'KR': 'kr', 'EUNE': 'eune', 'BR': 'br',
            'TR': 'tr', 'LAS': 'las', 'LAN': 'lan', 'OCE': 'oce', 'RU': 'ru',
            'JP': 'jp', 'PH': 'ph', 'SG': 'sg', 'TH': 'th', 'TW': 'tw', 'VN': 'vn'
        };
        const regionKey = REGION_MAP[region.toUpperCase()] || region.toLowerCase();
        const { gameName, tagLine, dashSlug } = this.parseName(nameQuery, region);
        let slug = dashSlug;

        // Ensure slug is clean for URL
        const url = `https://www.leagueofgraphs.com/summoner/${regionKey}/${slug}`;

        return this.runBrowserTask(url, async (win) => {
            // Wait for header name OR 404 text
            const status = await this.waitForSelector(win, '.summoner_name, #headerSummonerName, .best-league, .pageBanner h2');

            if (status !== 'READY') {
                // Check if it's a 404 / Not Found page
                const is404 = await win.webContents.executeJavaScript(`document.body.innerText.includes('Not Found') || document.body.innerText.includes('does not exist')`).catch(() => false);
                if (is404) {
                    this.logToFile(`[LOG] Profile not found (404) for ${url}`);
                    return null;
                }
                throw new Error(`Status: ${status} loading ${url}`);
            }

            // Click Update if possible
            await win.webContents.executeJavaScript(`
                const b = document.querySelector('.button_refresh');
                if(b && !b.className.includes('disabled')) b.click();
            `).catch(() => { });

            await new Promise(r => setTimeout(r, 500)); // Short wait

            const data = await win.webContents.executeJavaScript(`
                (() => {
                    try {
                        const clean = t => t ? t.innerText.trim() : "";
                        let nameEl = document.querySelector('.summoner_name') || document.querySelector('#headerSummonerName') || document.querySelector('.pageBanner h2') || document.querySelector('h2');
                        
                        let nameFull = nameEl ? clean(nameEl) : "";
                        let name = nameFull.split('#')[0] || nameFull; 
                        let tag = nameFull.includes('#') ? nameFull.split('#')[1] : "";
                        
                        if (!nameEl || !name || name.includes("Your Use of Our Content") || document.title.includes("Your Use of Our Content")) {
                            // Fallback to title: "SummonerName#Tag (Region) - LeagueOfGraphs"
                            if (document.title.includes(" LeagueOfGraphs") || document.title.includes("League of Graphs")) {
                                const titleMatch = document.title.match(/^(.*?)(?:\\s*\\((?:.*?)\\))?\\s*-/);
                                if (titleMatch && !titleMatch[1].includes("Your Use of Our Content")) {
                                    nameFull = titleMatch[1].trim();
                                    name = nameFull.split('#')[0] || nameFull;
                                    tag = nameFull.includes('#') ? nameFull.split('#')[1] : "";
                                } else {
                                    return { error: "GDPR or Challenge page blocked extraction: " + document.title };
                                }
                            } else {
                                return { error: "GDPR or Challenge page blocked extraction: " + document.title };
                            }
                        }

                        if (!tag && nameEl) {
                             // Try getting tag from sub-span if structure differs
                             const tagSpan = nameEl.querySelector('.tag, .produce-tag') || document.querySelector('.pageBanner .tag'); 
                             if(tagSpan) tag = clean(tagSpan).replace('#','');
                        }
                        
                        // Level
                        let level = parseInt(clean(document.querySelector('.summonerLevel'))) || 0;
                        if (!level) {
                            const subSpan = document.querySelector('.bannerSubtitle');
                            if (subSpan && clean(subSpan).includes('Level')) {
                                const m = clean(subSpan).match(/Level\\s*(\\d+)/i);
                                if (m) level = parseInt(m[1]);
                            }
                        }
                        
                        // Icon
                        const iconImg = document.querySelector('.img-profile-icon img') || document.querySelector('link[rel="apple-touch-icon"]') || document.querySelector('img[src*="summonerIcons"]');
                        let iconId = 29;
                        if(iconImg && (iconImg.src || iconImg.href)) {
                             const urlStr = iconImg.src || iconImg.href;
                             const m = urlStr.match(/\\/(\\d+)\\.(jpg|png)/i);
                             if(m) iconId = parseInt(m[1]);
                        }

                        const scrapeRank = (label) => {
                             const headers = Array.from(document.querySelectorAll('h3, .medium-24'));
                             const h = headers.find(x => x.innerText && x.innerText.toUpperCase().includes(label.toUpperCase()));
                             if(!h) return { tier: 'UNRANKED', division: '', lp: 0 };
                             
                             const container = h.closest('.box') || h.parentElement;
                             if(!container) return { tier: 'UNRANKED', division: '', lp: 0 };

                             const tierEl = container.querySelector('.leagueTier') || container.querySelector('.league-tier-name');
                             const tierTxt = tierEl ? clean(tierEl) : "UNRANKED";
                             const lpEl = container.querySelector('.leaguePoints') || container.querySelector('.league-points');
                             const lpTxt = lpEl ? clean(lpEl).replace(/[^0-9]/g, '') : "0";
                             const lp = lpTxt ? parseInt(lpTxt) : 0;
                             
                             const parts = tierTxt.split(' ');
                             
                             const wEl = container.querySelector('.winsNumber');
                             const lEl = container.querySelector('.lossesNumber');
                             const wins = wEl ? parseInt(clean(wEl)) : 0;
                             const losses = lEl ? parseInt(clean(lEl)) : 0;

                             return { tier: parts[0] || 'UNRANKED', division: parts[1] || '', lp, wins, losses };
                        };

                        return {
                            name, tag, level, iconId,
                            ranks: { solo: scrapeRank('Solo'), flex: scrapeRank('Flex') }
                        };
                    } catch(e) { return { error: e.toString() }; }
                })()
            `);

            if (!data) throw new Error("Extraction returned null");
            if (data.error) throw new Error(`Extraction Logic Error: ${data.error}`);

            return this.formatResult(data, region);
        });
    }

    // --- DEEPLOL B2C API IMPLEMENTATION ---
    async resolveDeepSummoner(nameQuery, region = 'EUW') {
        const parsedExt = this.parseExtPuuid(nameQuery, region);
        const rawQuery = parsedExt.name;
        const normRegion = this.normalizeRegion(parsedExt.region);
        const platformId = this.toDeepPlatform(normRegion);
        const { gameName, tagLine, hasExplicitTag } = this.parseName(rawQuery, null);
        if (!gameName) return null;

        const cacheKey = `${platformId}:${gameName.replace(/\s+/g, '').toLowerCase()}#${(tagLine || '').toLowerCase()}`;
        if (this.deepPuuidCache.has(cacheKey)) {
            return this.deepPuuidCache.get(cacheKey);
        }
        if (this.deepResolvePromises.has(cacheKey)) {
            return this.deepResolvePromises.get(cacheKey);
        }

        const task = (async () => {
            let targetName = gameName;
            let targetTag = hasExplicitTag ? tagLine : '';

            if (!targetTag) {
                try {
                    const acUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-search-auto-complete?riot_id_name=${encodeURIComponent(gameName)}&riot_id_tag_line=&platform_id=${platformId}`;
                    const ac = await this.fetchJson(acUrl, {}, 5000).catch(() => null);
                    const list = ac?.summoners || [];
                    const cleanTarget = gameName.replace(/\s+/g, '').toLowerCase();
                    const exact = list.find(s => (s.riot_id_name || '').replace(/\s+/g, '').toLowerCase() === cleanTarget) || list[0];
                    if (exact?.riot_id_name && exact?.riot_id_tag_line) {
                        targetName = exact.riot_id_name;
                        targetTag = exact.riot_id_tag_line;
                    }
                } catch (e) { }
                if (!targetTag) targetTag = normRegion;
            }

            const fetchSum = (n, t) => {
                const sumUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner?riot_id_name=${encodeURIComponent(n)}&riot_id_tag_line=${encodeURIComponent(t)}&platform_id=${platformId}`;
                return this.fetchJson(sumUrl, {}, 6500).catch(() => null);
            };

            let sumData = await fetchSum(targetName, targetTag);
            let info = sumData?.summoner_basic_info_dict;

            // Fallback via autocomplete if tag/spelling differed slightly
            if (!info?.puu_id) {
                const acUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-search-auto-complete?riot_id_name=${encodeURIComponent(gameName)}&riot_id_tag_line=${encodeURIComponent(targetTag)}&platform_id=${platformId}`;
                const ac = await this.fetchJson(acUrl, {}, 5000).catch(() => null);
                const list = ac?.summoners || [];
                const cleanTarget = gameName.replace(/\s+/g, '').toLowerCase();
                const hit = list.find(s => (s.riot_id_name || '').replace(/\s+/g, '').toLowerCase() === cleanTarget && (!targetTag || (s.riot_id_tag_line || '').toLowerCase() === targetTag.toLowerCase()))
                    || list.find(s => (s.riot_id_name || '').replace(/\s+/g, '').toLowerCase() === cleanTarget)
                    || list[0];
                if (hit?.riot_id_name && hit?.riot_id_tag_line) {
                    sumData = await fetchSum(hit.riot_id_name, hit.riot_id_tag_line);
                    info = sumData?.summoner_basic_info_dict;
                }
            }

            if (!info?.puu_id) {
                const proFallback = this.proDeepPuuidFallback.get(cacheKey);
                if (proFallback?.puuid) {
                    this.deepPuuidCache.set(cacheKey, proFallback);
                    return proFallback;
                }
                return null;
            }

            const resolved = {
                puuid: info.puu_id,
                platformId,
                region: normRegion,
                name: info.riot_id_name || targetName,
                tag: info.riot_id_tag_line || targetTag,
                level: info.level || 0,
                iconId: info.profile_id || 29
            };
            this.deepPuuidCache.set(cacheKey, resolved);
            this.deepPuuidCache.set(`${platformId}:${resolved.name.replace(/\s+/g, '').toLowerCase()}#${resolved.tag.toLowerCase()}`, resolved);
            return resolved;
        })();

        this.deepResolvePromises.set(cacheKey, task);
        try {
            return await task;
        } finally {
            this.deepResolvePromises.delete(cacheKey);
        }
    }

    async autocompleteSummoners(query, region = 'EUW', limit = 8) {
        const raw = String(query || '').trim();
        if (raw.length < 2) return [];

        const normRegion = this.normalizeRegion(region || 'EUW');
        const platformId = this.toDeepPlatform(normRegion);
        const hashIdx = raw.indexOf('#');
        const gamePart = (hashIdx >= 0 ? raw.slice(0, hashIdx) : raw).replace(/\s+/g, ' ').trim();
        const tagPart = (hashIdx >= 0 ? raw.slice(hashIdx + 1) : '').trim();
        if (gamePart.length < 1) return [];

        if (!this._acCache) this._acCache = new Map();
        const cacheKey = `${platformId}:${gamePart.toLowerCase()}#${tagPart.toLowerCase()}`;
        const hit = this._acCache.get(cacheKey);
        if (hit && Date.now() - hit.ts < 90000) {
            return hit.data;
        }

        const acUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-search-auto-complete?riot_id_name=${encodeURIComponent(gamePart)}&riot_id_tag_line=${encodeURIComponent(tagPart)}&platform_id=${platformId}`;
        const res = await this.fetchJson(acUrl, {}, 3800).catch(() => null);
        const list = Array.isArray(res?.summoners) ? res.summoners : [];

        const apexTiers = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER', 'UNRANKED', '']);
        const seen = new Set();
        const cleanQueryNoSpace = gamePart.replace(/\s+/g, '').toLowerCase();
        const formatted = [];

        for (const item of list) {
            const name = String(item.riot_id_name || item.summoner_name || '').trim();
            const tag = String(item.riot_id_tag_line || normRegion).trim();
            if (!name) continue;
            const dedupeKey = `${name.toLowerCase()}#${tag.toLowerCase()}@${normRegion}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);

            const tier = String(item.tier || 'UNRANKED').toUpperCase();
            const division = apexTiers.has(tier) ? '' : this.toRomanDivision(item.division);
            formatted.push({
                name,
                tag,
                fullName: `${name}#${tag}`,
                region: normRegion,
                iconId: item.profile_id || 29,
                tier,
                division,
                level: item.level || 0
            });
        }

        // Exact Name#Tag fallback if autocomplete returned no hits yet
        if (formatted.length === 0 && tagPart.length >= 2) {
            const resolved = await this.resolveDeepSummoner(`${gamePart}#${tagPart}`, normRegion).catch(() => null);
            if (resolved?.name && resolved?.tag) {
                formatted.push({
                    name: resolved.name,
                    tag: resolved.tag,
                    fullName: `${resolved.name}#${resolved.tag}`,
                    region: normRegion,
                    iconId: resolved.iconId || 29,
                    tier: 'UNRANKED',
                    division: '',
                    level: resolved.level || 0
                });
            }
        }

        // Sort: exact Riot ID match -> starts with -> shorter/closer match
        formatted.sort((a, b) => {
            const na = a.name.replace(/\s+/g, '').toLowerCase();
            const nb = b.name.replace(/\s+/g, '').toLowerCase();
            const exactA = na === cleanQueryNoSpace ? 1 : 0;
            const exactB = nb === cleanQueryNoSpace ? 1 : 0;
            if (exactA !== exactB) return exactB - exactA;
            const startsA = na.startsWith(cleanQueryNoSpace) ? 1 : 0;
            const startsB = nb.startsWith(cleanQueryNoSpace) ? 1 : 0;
            if (startsA !== startsB) return startsB - startsA;
            return na.length - nb.length;
        });

        const finalData = formatted.slice(0, limit);
        if (this._acCache.size > 80) this._acCache.clear();
        this._acCache.set(cacheKey, { ts: Date.now(), data: finalData });
        return finalData;
    }

    async scrapeDeepLol(nameQuery, region = 'EUW') {
        const resolved = await this.resolveDeepSummoner(nameQuery, region);
        if (!resolved?.puuid) return null;

        const rtUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?puu_id=${encodeURIComponent(resolved.puuid)}&summoner_id=-&platform_id=${resolved.platformId}`;
        const rt = await this.fetchJson(rtUrl, {}, 8000).catch(() => null);
        const tierDict = rt?.season_tier_info_dict || {};
        const parseDeepTier = (entry) => {
            if (!entry || !entry.tier || String(entry.tier).toUpperCase() === 'UNRANKED') {
                return this.normalizeRankObj('UNRANKED', '', 0, 0, 0);
            }
            return this.normalizeRankObj(entry.tier, entry.division, entry.league_points, entry.wins, entry.losses);
        };

        return this.formatResult({
            name: resolved.name,
            tag: resolved.tag,
            level: resolved.level,
            iconId: resolved.iconId,
            deepPuuId: resolved.puuid,
            platformId: resolved.platformId,
            provider: 'DeepLoL',
            ranks: {
                solo: parseDeepTier(tierDict.ranked_solo_5x5),
                flex: parseDeepTier(tierDict.ranked_flex_sr)
            }
        }, resolved.region);
    }

    // --- HELPERS ---

    parseName(nameQuery, region = null) {
        let gameName = (nameQuery || '').trim();
        let tagLine = '';
        let hasExplicitTag = false;
        if (gameName.includes('#')) {
            const parts = gameName.split('#');
            gameName = parts[0].trim();
            tagLine = parts[1].trim();
            if (tagLine.toLowerCase() === 'undefined') tagLine = '';
            hasExplicitTag = !!tagLine;
        }

        if (!tagLine && region) {
            tagLine = region;
        }

        let slug = encodeURIComponent(gameName);
        let dashSlug = gameName.replace(/\s+/g, '-');
        if (tagLine) {
            slug += `-${encodeURIComponent(tagLine)}`;
            dashSlug += `-${tagLine.replace(/\s+/g, '-')}`;
        }
        return { gameName, tagLine, hasExplicitTag, slug, dashSlug };
    }

    async initWorker() {
        if (this.workerWindow && !this.workerWindow.isDestroyed()) {
            return;
        }
        try {
            this.workerWindow = new BrowserWindow({
                show: false,
                webPreferences: {
                    offscreen: false,
                    contextIsolation: true,
                    webSecurity: false,
                    images: true,
                    nodeIntegration: false,
                    sandbox: false
                }
            });

            // Block common ads and trackers
            const ses = this.workerWindow.webContents.session;
            ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (d, cb) => {
                const u = d.url.toLowerCase();
                const b = ['google-analytics', 'doubleclick', 'amazon-adsystem', 'adnxs', 'googleads', 'analytics', 'tracking', 'ads-api', 'taboola', 'outbrain', '.mp4', '.woff', '.ttf'];
                if (b.some(x => u.includes(x))) return cb({ cancel: true });
                cb({ cancel: false });
            });

            // Removed cache clearing to allow faster site loading
            this.workerWindow.on('closed', () => { this.workerWindow = null; });
            console.log("[Scraper] Worker window initialized with optimizations.");
        } catch (e) {
            console.error("[Scraper] Failed to init worker", e);
        }
    }

    async runBrowserTask(url, callback, options = {}) {
        const dedupeKey = url;
        if (this.browserTaskPromises.has(dedupeKey)) {
            console.log(`[Scraper] Joining existing BrowserTask for ${url}`);
            return this.browserTaskPromises.get(dedupeKey);
        }

        const taskPromise = this.enqueue(async () => {
            let attempts = 0;
            const maxRetries = options.retries !== undefined ? options.retries : 1;

            while (attempts <= maxRetries) {
                // Create a temporary window for this task if we need more concurrency
                let win = this.workerWindow;
                let isTempWin = false;
                if (this.currentConcurrent > 1) {
                    const { BrowserWindow } = require('electron');
                    win = new BrowserWindow({
                        show: false,
                        webPreferences: {
                            offscreen: true,
                            contextIsolation: false,
                            webSecurity: false,
                            backgroundThrottling: false
                        }
                    });
                    isTempWin = true;
                } else {
                    await this.initWorker();
                    win = this.workerWindow;
                }

                const finalTimeout = options.timeout || 25000; // Increased to 25s for reliability with Cloudflare/slow loads
                const timeoutPromise = new Promise((_, reject) => {
                    setTimeout(() => reject(new Error(`Status: TIMEOUT loading ${url}`)), finalTimeout);
                });

                try {
                    const result = await Promise.race([
                        (async () => {
                            await win.loadURL(url, {
                                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                                httpReferrer: 'https://www.leagueofgraphs.com/'
                            });

                            // Auto-handle consent popups (GDPR)
                            await win.webContents.executeJavaScript(`
                                (async () => {
                                    await new Promise(r => setTimeout(r, 1500));
                                    const selectors = [
                                        'button[aria-label="Consent"]', 
                                        'button[aria-label="Agree"]',
                                        'button[aria-label="Accept All"]',
                                        '.ncmp__btn-accept',
                                        '#ncmp-consent-link',
                                        '.qc-cmp2-footer button[mode="primary"]',
                                        '.css-47qzth',
                                        'button.accept-all',
                                        '#accept-choices',
                                        '.fc-cta-consent',
                                        '.ncmp__btn-accept'
                                    ];
                                    for (const sel of selectors) {
                                        try {
                                            const btn = document.querySelector(sel);
                                            if (btn && typeof btn.click === 'function') {
                                                btn.click();
                                            }
                                        } catch(e){}
                                    }
                                })();
                            `).catch(() => { });

                            return await callback(win);
                        })(),
                        timeoutPromise
                    ]);
                    if (isTempWin && win) {
                        win.destroy();
                    }
                    return result;
                } catch (e) {
                    if (isTempWin && win) win.destroy();
                    // Log more info if executeJavaScript failed
                    if (e.message.includes('Script failed to execute')) {
                        console.error("[Scraper] Payload error! Likely syntax issue in jsPayload.");
                    }
                    console.error(`[Scraper] Task failed on worker (Attempt ${attempts + 1}): ${e.message}`);
                    if (win && !win.isDestroyed() && !isTempWin) {
                        try { win.webContents.stop(); } catch (err) { }
                    }
                    attempts++;
                    if (attempts > maxRetries) {
                        console.error(`[Scraper] Task for ${url} failed after ${attempts} attempts.`);
                        return null;
                    }
                    await new Promise(r => setTimeout(r, 1000));
                }
            }
        }).finally(() => {
            this.browserTaskPromises.delete(dedupeKey);
            if (this._workerIdleTimer) clearTimeout(this._workerIdleTimer);
            this._workerIdleTimer = setTimeout(() => {
                if (this.browserTaskPromises.size === 0 && this.currentConcurrent === 0 && this.workerWindow && !this.workerWindow.isDestroyed()) {
                    try { this.workerWindow.destroy(); } catch (e) {}
                    this.workerWindow = null;
                }
            }, 6000);
        });

        this.browserTaskPromises.set(dedupeKey, taskPromise);
        return taskPromise;
    }

    async waitForSelector(win, selector, customAttempts = 100) {
        let attempts = 0;
        while (attempts < customAttempts) {
            if (win.isDestroyed()) return 'DESTROYED';
            const res = await win.webContents.executeJavaScript(`
                (() => {
                    try {
                        const txt = document.body ? document.body.innerText : "";
                        const title = document.title || "";
                        if(title.includes('Not Found') || (txt && txt.includes('Summoner not found'))) return 'NOT_FOUND';
                        if(title.includes('Just a moment') || title.includes('Verify you are human') || txt.includes('Cloudflare')) return 'BLOCKED';
                        if(document.querySelector('${selector}')) return 'READY';
                        return 'WAITING';
                    } catch(e) { return 'ERROR'; }
                })()
            `).catch(e => {
                return 'ERROR';
            });

            if (res === 'READY' || res === 'NOT_FOUND' || res === 'BLOCKED') return res;
            await new Promise(r => setTimeout(r, 150));
            attempts++;
        }
        return 'TIMEOUT';
    }

    formatResult(data, region) {
        const normRegion = this.normalizeRegion(region);
        const fullIdentifier = data.tag ? `${data.name}#${data.tag}` : data.name;
        const fakePuuid = this.buildExtPuuid(fullIdentifier, normRegion);

        const final = {
            displayName: fullIdentifier,
            tagLine: data.tag,
            gameName: data.name,
            puuid: fakePuuid,
            deepPuuId: data.deepPuuId || null,
            summonerLevel: data.level || 0,
            profileIconId: data.iconId || 29,
            region: normRegion,
            accountId: 'external',
            isExternal: true,
            provider: data.provider || 'DeepLoL',
            ranks: data.ranks,
            topChamps: data.topChamps || []
        };

        this.statsCache.set(fakePuuid, {
            queueMap: {
                'RANKED_SOLO_5x5': { tier: data.ranks.solo.tier, division: data.ranks.solo.division, leaguePoints: data.ranks.solo.lp, wins: data.ranks.solo.wins, losses: data.ranks.solo.losses, queueType: 'RANKED_SOLO_5x5' },
                'RANKED_FLEX_SR': { tier: data.ranks.flex.tier, division: data.ranks.flex.division, leaguePoints: data.ranks.flex.lp, wins: data.ranks.flex.wins, losses: data.ranks.flex.losses, queueType: 'RANKED_FLEX_SR' }
            },
            topChamps: data.topChamps || []
        });

        this.saveCache();

        return final;
    }

    // Interface stubs
    async getRankedStats(puuid) { return this.statsCache.get(puuid) || { queueMap: {} }; }

    async getMeta() { return []; }
    async getPatchNotes() {
        const cacheKey = 'patch_notes';
        const cached = this.getCachedData(cacheKey);
        if (cached) return cached;

        const url = 'https://www.leagueoflegends.com/fr-fr/news/game-updates/';
        console.log(`[Scraper] Fetching latest patch notes from ${url}`);

        const results = await this.runBrowserTask(url, async (win) => {
            try {
                await this.waitForSelector(win, 'a[href*="/news/"]', 50);
                return await win.webContents.executeJavaScript(`
                    (() => {
                        const items = Array.from(document.querySelectorAll('a[href*="/news/game-updates/"]')).slice(0, 4);
                        return items.map(el => {
                            const titleEl = el.querySelector('h2, h3, [class*="title"], [data-testid="card-title"]');
                            const imgEl = el.querySelector('img');
                            let imgSrc = imgEl ? imgEl.src : null;
                            
                            if (!imgSrc) {
                                const styleDiv = el.querySelector('[style*="background-image"]');
                                if (styleDiv) {
                                    const match = styleDiv.getAttribute('style').match(/url\\(["']?(.*?)["']?\\)/);
                                    if (match) imgSrc = match[1];
                                }
                            }

                            const dateEl = el.querySelector('time, [class*="date"], [data-testid="card-date"]');
                            const summaryEl = el.querySelector('p, [class*="description"], [data-testid="card-description"]');
                            
                            return {
                                title: titleEl ? titleEl.innerText.trim() : "Oracle Update",
                                url: el.href,
                                image: imgSrc || "https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Azir_0.jpg",
                                date: dateEl ? dateEl.innerText.trim() : "Recent",
                                summary: summaryEl ? summaryEl.innerText.trim().split('.')[0] + '.' : "Discover the latest changes on the Rift."
                            };
                        }).filter(i => i.title && i.title.length > 3);
                    })()
                `);
            } catch (e) {
                console.error("[Scraper] Patch notes scraping failed:", e);
                return [];
            }
        }, { timeout: 40000 });

        if (results && results.length > 0) {
            this.setCachedData(cacheKey, results);
        }
        return results || [];
    }
    async getChampionMeta(role) {
        const list = await this.getTierlist({ role: role || 'jungle', region: 'kr', tier: 'emerald_plus' });
        return (list || []).slice(0, 8).map(item => ({
            id: item.id,
            name: item.name,
            championId: item.championId,
            tier: item.tier,
            wr: item.winRateStr,
            pr: item.pickRateStr,
            br: item.banRateStr,
            clearTime: item.clearTime || null
        }));
    }

    parseCsvLine(line) {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (c === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (c === ',' && !inQuotes) {
                out.push(cur.trim());
                cur = '';
            } else {
                cur += c;
            }
        }
        out.push(cur.trim());
        return out;
    }

    parseTimeToSec(timeStr) {
        const m = String(timeStr || '').match(/(\d+):(\d{2})/);
        if (!m) return 9999;
        return (parseInt(m[1], 10) * 60) + parseInt(m[2], 10);
    }

    async getJungleClearTimes() {
        const cacheKey = 'jungle_clear_times_s16_v1';
        const cached = this.getCachedData(cacheKey, 7200000); // 2 hours
        if (cached) return cached;

        const map = {};
        try {
            const csv = await this.fetchText(CLEAR_SHEET_CSV, {}, 10000);
            const rawLines = csv.split(/\r?\n/);
            // Re-join multi-line quoted CSV rows cleanly
            const rows = [];
            let buf = '';
            for (const ln of rawLines) {
                buf = buf ? `${buf}\n${ln}` : ln;
                const quotes = (buf.match(/"/g) || []).length;
                if (quotes % 2 === 0) {
                    rows.push(buf);
                    buf = '';
                }
            }
            if (buf) rows.push(buf);

            const maps = await this.getDDragonMaps().catch(() => null);
            let started = false;
            for (const row of rows) {
                const cols = this.parseCsvLine(row);
                if (!started) {
                    if (cols[0] === 'Champion' && cols[4] === 'Time') started = true;
                    continue;
                }
                const champRaw = cols[0];
                const time = cols[4];
                if (!champRaw || !time || !/\d+:\d{2}/.test(time)) continue;
                const sec = this.parseTimeToSec(time);
                const resolved = this.resolveChampionSlug(champRaw, maps);
                const keys = new Set([
                    champRaw.toLowerCase().replace(/[^a-z0-9]/g, ''),
                    resolved.id.toLowerCase(),
                    resolved.name.toLowerCase().replace(/[^a-z0-9]/g, '')
                ]);
                const entry = {
                    champion: resolved.name || champRaw,
                    id: resolved.id,
                    patch: cols[1] || 'S16',
                    camps: parseInt(cols[2], 10) || 6,
                    smites: parseInt(cols[3], 10) || 1,
                    time,
                    timeSeconds: sec,
                    path: cols[5] || '',
                    video: cols[6] || '',
                    player: cols[7] || '',
                    notes: cols[8] || ''
                };
                for (const k of keys) {
                    if (!k) continue;
                    if (!map[k]) map[k] = [];
                    map[k].push(entry);
                }
            }

            // Sort each champion's clears: 6-camp full clears first, then fastest time
            for (const k of Object.keys(map)) {
                map[k].sort((a, b) => {
                    const aFull = a.camps >= 6 ? 0 : 1;
                    const bFull = b.camps >= 6 ? 0 : 1;
                    if (aFull !== bFull) return aFull - bFull;
                    return a.timeSeconds - b.timeSeconds;
                });
            }

            if (Object.keys(map).length > 10) {
                this.setCachedData(cacheKey, map);
            }
        } catch (e) {
            console.error('[Scraper] Failed fetching Jungle Clear Times CSV:', e.message);
        }
        return map;
    }

    computeMetaTier({ lolTier, opTierNum, winRate, pickRate, banRate }) {
        if (lolTier && /^(S\+|S-|S|A\+|A-|A|B|C|D)$/i.test(lolTier)) {
            const norm = lolTier.toUpperCase();
            if (norm === 'S-' || norm === 'A+') return norm === 'S-' ? 'S' : 'A';
            return norm.replace(/[-+]/g, m => (norm === 'S+' ? '+' : ''));
        }
        const score = (winRate - 50) * 1.6 + Math.min(pickRate, 20) * 0.25 + Math.min(banRate, 30) * 0.12;
        if (opTierNum === 1) return score >= 3.2 || pickRate >= 10 || winRate >= 52.3 ? 'S+' : 'S';
        if (opTierNum === 2) return score >= 3.5 ? 'S' : 'A';
        if (opTierNum === 3) return 'B';
        if (opTierNum === 4) return 'C';
        if (opTierNum === 5) return 'D';
        if (score >= 4.0) return 'S+';
        if (score >= 2.0) return 'S';
        if (score >= 0.4) return 'A';
        if (score >= -1.2) return 'B';
        if (score >= -2.8) return 'C';
        return 'D';
    }

    async getTierlist(opts = 'jungle', regionArg = 'kr', tierArg = 'emerald_plus') {
        const isObj = opts && typeof opts === 'object';
        const rawRole = isObj ? (opts.role || 'jungle') : (opts || 'jungle');
        const region = String(isObj ? (opts.region || 'kr') : regionArg).toLowerCase();
        const tierBracket = String(isObj ? (opts.tier || 'emerald_plus') : tierArg).toLowerCase();

        const roleNorm = String(rawRole).toLowerCase();
        const rolesToFetch = roleNorm === 'all' ? ['top', 'jungle', 'mid', 'adc', 'support'] : [roleNorm];

        const cacheKey = `tierlist_v4_${roleNorm}_${region}_${tierBracket}`;
        const cached = this.getCachedData(cacheKey, 900000); // 15 min
        if (cached) return cached;

        const [maps, clearMap, patchInfo] = await Promise.all([
            this.getDDragonMaps(),
            this.getJungleClearTimes(),
            this.getLatestPatch()
        ]);

        const lolLaneMap = { top: 'top', jungle: 'jungle', mid: 'middle', adc: 'bottom', support: 'support' };
        const opPosMap = { top: 'top', jungle: 'jungle', mid: 'mid', adc: 'adc', support: 'support' };
        const deepLaneMap = { top: 'Top', jungle: 'Jungle', mid: 'Middle', adc: 'Bot', support: 'Supporter' };
        const deepTierMap = {
            emerald_plus: 'Emerald%2B', diamond_plus: 'Diamond%2B',
            master_plus: 'Master%2B', platinum_plus: 'Platinum%2B', all: 'All'
        };
        const tierColorMap = {
            '#0093FF': 1, '#00BBA3': 2, '#FFB900': 3, '#9AA4AF': 4, '#A88A67': 5
        };

        const fetchSingleRole = async (r) => {
            const lolLane = lolLaneMap[r] || 'jungle';
            const opPos = opPosMap[r] || 'jungle';
            const deepLane = deepLaneMap[r] || 'Jungle';
            const opReg = this.toOpggRegion(region);
            const deepPlat = region === 'world' ? 'KR' : this.toDeepPlatform(region);
            const deepTier = deepTierMap[tierBracket] || 'Emerald%2B';

            const [opHtml, lolHtml, deepRank] = await Promise.all([
                this.fetchText(`https://www.op.gg/lol/champions?position=${opPos}&region=${opReg}&tier=${tierBracket}`, {}, 9000).catch(() => null),
                this.fetchText(`https://lolalytics.com/lol/tierlist/?lane=${lolLane}&tier=${tierBracket}&region=${opReg === 'global' ? 'world' : opReg}`, {}, 9000).catch(() => null),
                this.fetchJson(`https://b2c-api-cdn.deeplol.gg/champion/rank?platform_id=${deepPlat}&tier=${deepTier}&game_version=${patchInfo.shortVersion}`, {}, 9000).catch(() => null)
            ]);

            // Parse LoLalytics top rows for authentic S+/S/A/B grades
            const lolBySlug = {};
            if (lolHtml) {
                try {
                    const $l = cheerio.load(lolHtml);
                    const seen = new Set();
                    $l('a[href*="/build/"]').each((_, a) => {
                        const href = $l(a).attr('href') || '';
                        const m = href.match(/^\/lol\/([a-z0-9]+)\/build\//i);
                        if (!m || seen.has(m[1])) return;
                        let p = $l(a).parent();
                        for (let k = 0; k < 5; k++) {
                            const cells = p.children().map((__, c) => $l(c).text().replace(/\s+/g, ' ').trim()).get();
                            const tierIdx = cells.findIndex(c => /^(S\+|S-|S|A\+|A-|A|B\+|B-|B|C\+|C-|C|D)$/i.test(c));
                            if (cells.length >= 8 && tierIdx !== -1) {
                                seen.add(m[1]);
                                const wrMatch = (cells[tierIdx + 2] || '').match(/^([\d.]+)/);
                                const wrVal = wrMatch ? parseFloat(wrMatch[1]) : 50;
                                const prVal = parseFloat(cells[tierIdx + 3]) || 0;
                                const brVal = parseFloat(cells[tierIdx + 4]) || 0;
                                const gamesStr = String(cells.find((c, idx) => idx > tierIdx + 4 && /^[\d,]{3,}$/.test(c)) || '0').replace(/,/g, '');
                                lolBySlug[m[1].toLowerCase()] = {
                                    tier: cells[tierIdx].toUpperCase(),
                                    winRate: wrVal,
                                    pickRate: prVal,
                                    banRate: brVal,
                                    games: parseInt(gamesStr, 10) || 0
                                };
                                break;
                            }
                            p = p.parent();
                        }
                    });
                } catch (e) { }
            }

            // DeepLoL index for counters & backup
            const deepById = {};
            const deepList = deepRank?.champion_data_list || [];
            for (const c of deepList) {
                const perf = c.performance_dict?.[deepLane];
                if (perf && perf.pick_rate > 0) {
                    deepById[String(c.champion_id)] = {
                        winRate: +(perf.win_rate * 100).toFixed(2),
                        pickRate: +(perf.pick_rate * 100).toFixed(2),
                        banRate: +(perf.ban_rate * 100).toFixed(2),
                        tierNum: perf.tier || 3,
                        op: !!perf.op,
                        counters: (perf.counter || []).map(cid => maps.idToChamp[String(cid)]?.id).filter(Boolean)
                    };
                }
            }

            const entries = [];
            const seenChamp = new Set();

            if (opHtml) {
                const $ = cheerio.load(opHtml);
                $('table tbody tr').each((idx, tr) => {
                    const tds = $(tr).find('td');
                    if (tds.length < 7) return;
                    const link = $(tds[1]).find('a').first();
                    const href = link.attr('href') || '';
                    const hrefSlug = href.match(/\/champions\/([^/]+)/)?.[1] || '';
                    const rawName = link.text().trim() || hrefSlug;
                    const resolved = this.resolveChampionSlug(hrefSlug || rawName, maps);
                    if (!resolved.id || seenChamp.has(resolved.id)) return;
                    seenChamp.add(resolved.id);

                    const fillColor = ($(tds[2]).find('path').attr('fill') || '').toUpperCase();
                    const tierText = $(tds[2]).text().trim();
                    const opTierNum = tierColorMap[fillColor] || (parseInt(tierText, 10) || 3);

                    const winRate = parseFloat($(tds[4]).text().replace('%', '')) || 50;
                    const pickRate = parseFloat($(tds[5]).text().replace('%', '')) || 0;
                    const banRate = parseFloat($(tds[6]).text().replace('%', '')) || 0;

                    const lolInfo = lolBySlug[resolved.id.toLowerCase()] || lolBySlug[hrefSlug.toLowerCase()] || null;
                    const deepInfo = deepById[resolved.key] || null;

                    const tier = this.computeMetaTier({
                        lolTier: lolInfo?.tier,
                        opTierNum,
                        winRate,
                        pickRate,
                        banRate
                    });

                    const clearList = clearMap[resolved.id.toLowerCase()] || clearMap[resolved.name.toLowerCase().replace(/[^a-z0-9]/g, '')] || [];
                    const fullClear = clearList[0] || null;

                    entries.push({
                        rank: entries.length + 1,
                        role: r,
                        id: resolved.id,
                        name: resolved.name || rawName,
                        championId: parseInt(resolved.key, 10) || 0,
                        tier,
                        winRate,
                        pickRate,
                        banRate,
                        winRateStr: `${winRate.toFixed(2)}%`,
                        pickRateStr: `${pickRate.toFixed(2)}%`,
                        banRateStr: `${banRate.toFixed(2)}%`,
                        games: lolInfo?.games || 0,
                        counters: deepInfo?.counters || [],
                        clearTime: r === 'jungle' && fullClear ? fullClear.time : (fullClear?.time || null),
                        jungleClear: fullClear || null,
                        patch: patchInfo.displayPatch || patchInfo.shortVersion,
                        internalPatch: patchInfo.shortVersion,
                        region: region.toUpperCase(),
                        tierBracket
                    });
                });
            }

            // Fallback to DeepLoL if OP.GG tierlist returned empty
            if (entries.length === 0) {
                for (const c of deepList) {
                    const perf = c.performance_dict?.[deepLane];
                    if (!perf || perf.pick_rate < 0.004) continue;
                    const champInfo = maps.idToChamp[String(c.champion_id)];
                    if (!champInfo) continue;
                    const wr = +(perf.win_rate * 100).toFixed(2);
                    const pr = +(perf.pick_rate * 100).toFixed(2);
                    const br = +(perf.ban_rate * 100).toFixed(2);
                    const tier = this.computeMetaTier({ opTierNum: perf.tier || 3, winRate: wr, pickRate: pr, banRate: br });
                    const clearList = clearMap[champInfo.id.toLowerCase()] || [];
                    entries.push({
                        rank: perf.rank || entries.length + 1,
                        role: r,
                        id: champInfo.id,
                        name: champInfo.name,
                        championId: parseInt(champInfo.key, 10) || 0,
                        tier,
                        winRate: wr,
                        pickRate: pr,
                        banRate: br,
                        winRateStr: `${wr.toFixed(2)}%`,
                        pickRateStr: `${pr.toFixed(2)}%`,
                        banRateStr: `${br.toFixed(2)}%`,
                        games: perf.games || 0,
                        counters: (perf.counter || []).map(cid => maps.idToChamp[String(cid)]?.id).filter(Boolean),
                        clearTime: clearList[0]?.time || null,
                        jungleClear: clearList[0] || null,
                        patch: patchInfo.displayPatch || patchInfo.shortVersion,
                        internalPatch: patchInfo.shortVersion,
                        region: region.toUpperCase(),
                        tierBracket
                    });
                }
                entries.sort((a, b) => a.rank - b.rank);
            }

            return entries;
        };

        const perRole = await Promise.all(rolesToFetch.map(fetchSingleRole));
        const tierOrder = { 'S+': 0, S: 1, A: 2, B: 3, C: 4, D: 5 };
        let combined = perRole.flat();
        if (roleNorm === 'all') {
            combined.sort((a, b) => {
                const ta = tierOrder[a.tier] ?? 9;
                const tb = tierOrder[b.tier] ?? 9;
                if (ta !== tb) return ta - tb;
                return b.winRate - a.winRate;
            });
            combined = combined.map((item, idx) => ({ ...item, rank: idx + 1 }));
        }

        if (combined.length > 0) {
            this.setCachedData(cacheKey, combined);
        }
        return combined;
    }

    async getGlobalLadder(region = 'KR') {
        const normRegion = this.normalizeRegion(region);
        const cacheKey = `ladder_v2_${normRegion}`;
        const cached = this.getCachedData(cacheKey, 600000); // 10 min
        if (cached) return cached;

        const platformId = this.toDeepPlatform(normRegion);
        const deepSupported = ['EUW1', 'KR', 'NA1', 'EUN1', 'BR1', 'TR1', 'JP1', 'TW2', 'SG2', 'VN2'];

        if (deepSupported.includes(platformId)) {
            try {
                const rkUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner_rank?platform_id=${platformId}&lane=All&page=1`;
                const data = await this.fetchJson(rkUrl, {}, 9000);
                const rawList = data?.summoner_rank_list || [];
                if (rawList.length > 0) {
                    const sorted = [...rawList].sort((a, b) => (a.rank || 9999) - (b.rank || 9999) || (b.lp || 0) - (a.lp || 0));
                    const mapped = sorted.map((p, idx) => {
                        const rName = p.riot_id_name || p.summoner_name || 'Unknown';
                        const fullName = p.riot_id_tag_line ? `${rName}#${p.riot_id_tag_line}` : rName;
                        return {
                            rank: p.rank || (idx + 1),
                            summonerName: fullName,
                            summonerId: fullName,
                            tier: String(p.tier || 'CHALLENGER').toUpperCase(),
                            leaguePoints: parseInt(p.lp, 10) || 0,
                            wins: parseInt(p.win_cnt, 10) || 0,
                            losses: parseInt(p.loss_cnt, 10) || 0,
                            iconId: parseInt(p.icon_id, 10) || 29,
                            mostRole: p.most_role || '',
                            mostChampion: Array.isArray(p.most_champion) ? p.most_champion : [],
                            region: normRegion
                        };
                    });
                    this.setCachedData(cacheKey, mapped);
                    return mapped;
                }
            } catch (e) {
                console.warn(`[Scraper] DeepLoL ladder failed for ${normRegion}: ${e.message}`);
            }
        }

        // OP.GG HTTP Leaderboard (fallback + LAN/LAS/OCE/RU/PH/TH)
        try {
            const opReg = this.toOpggRegion(normRegion);
            const html = await this.fetchText(`https://www.op.gg/lol/leaderboards/tier?region=${opReg}`, {}, 10000);
            const $ = cheerio.load(html);
            const rows = [];
            $('table tbody tr').slice(0, 100).each((idx, tr) => {
                const tds = $(tr).find('td');
                if (tds.length < 4) return;
                const spans = $(tds[1]).find('a span').map((_, s) => $(s).text().trim()).get().filter(Boolean);
                let name = spans[0] || '';
                let tag = (spans[1] || '').replace(/^#/, '');
                if (!name) {
                    const raw = $(tds[1]).find('a').text().trim();
                    const parts = raw.split('#');
                    name = parts[0]?.trim() || '';
                    tag = parts[1]?.trim() || '';
                }
                if (!name) return;
                const searchName = tag ? `${name}#${tag}` : name;
                const tierRaw = $(tds[2]).text().replace(/(Challenger|Grandmaster|Master)[A-Z0-9]*/i, '$1').trim();
                const lp = parseInt($(tds[3]).text().replace(/[^0-9]/g, ''), 10) || 0;

                let statsText = $(tds[6]).text().trim() || $(tds[tds.length - 1]).text().trim();
                const wMatch = statsText.match(/(\d+)\s*[WV]/i);
                const lMatch = statsText.match(/(\d+)\s*[LD]/i);
                const wins = wMatch ? parseInt(wMatch[1], 10) : 0;
                const losses = lMatch ? parseInt(lMatch[1], 10) : 0;

                let iconId = 29;
                const iconSrc = $(tds[1]).find('img[src*="profileIcon"], img[src*="profile_icon"]').attr('src') || '';
                const iconMatch = iconSrc.match(/profileIcon(\d+)/i) || iconSrc.match(/\/(\d+)\.(png|jpg)/i);
                if (iconMatch) iconId = parseInt(iconMatch[1], 10) || 29;

                rows.push({
                    rank: idx + 1,
                    summonerName: searchName,
                    summonerId: searchName,
                    tier: (tierRaw || 'CHALLENGER').toUpperCase(),
                    leaguePoints: lp,
                    wins,
                    losses,
                    iconId,
                    region: normRegion
                });
            });
            if (rows.length > 0) this.setCachedData(cacheKey, rows);
            return rows;
        } catch (e) {
            console.error('[Scraper] OP.GG ladder HTTP failed:', e.message);
            return [];
        }
    }

    async getChampionTopPlayers(champSlug, opReg = 'kr', rawRegion = 'kr') {
        const cacheKey = `champ_top_v1_${champSlug}_${opReg}`;
        const cached = this.getCachedData(cacheKey, 1800000); // 30 min
        if (cached) return cached;

        const parseLbHtml = (html, defaultReg) => {
            if (!html) return [];
            const $ = cheerio.load(html);
            const list = [];
            $('table tbody tr').slice(0, 5).each((_, tr) => {
                const tds = $(tr).find('td');
                if (tds.length < 6) return;
                const rank = parseInt($(tds[0]).text().trim(), 10) || (list.length + 1);
                const link = $(tr).find('a[href*="/lol/summoners/"]').first();
                const href = link.attr('href') || '';
                const regM = href.match(/\/lol\/summoners\/([a-z0-9]+)\//i);
                const playerReg = regM ? this.normalizeRegion(regM[1]) : this.normalizeRegion(defaultReg);
                const rawName = (link.text() || $(tds[1]).text()).replace(/\s+/g, ' ').trim();
                const tierRaw = $(tds[2]).text().replace(/\s+/g, ' ').trim();
                const tierM = tierRaw.match(/(Challenger|Grandmaster|Master|Diamond|Emerald|Platinum|Gold|Silver|Bronze|Iron)\s*([1-4IV]+)?/i);
                const tier = tierM ? tierM[1].toUpperCase() : 'DIAMOND';
                const division = tierM?.[2] ? this.toRomanDivision(tierM[2]) : '';
                const lp = parseInt($(tds[3]).text().replace(/[^0-9]/g, ''), 10) || 0;
                const kda = $(tds[4]).text().replace(/\s+/g, '').trim();
                const games = parseInt($(tds[5]).text().replace(/[^0-9]/g, ''), 10) || 0;
                const wlRaw = $(tds[6]).text().replace(/\s+/g, ' ').trim();
                const wrM = wlRaw.match(/(\d+%)/);
                const winRate = wrM ? wrM[1] : '';
                if (rawName) {
                    list.push({ rank, summonerName: rawName, region: playerReg, tier, division, lp, kda, games, winRate });
                }
            });
            return list;
        };

        const worldUrl = `https://www.op.gg/lol/leaderboards/champions/${champSlug}`;
        const regUrl = rawRegion && rawRegion !== 'world' ? `https://www.op.gg/lol/leaderboards/champions/${champSlug}?region=${opReg}` : null;
        const [worldHtml, regHtml] = await Promise.all([
            this.fetchText(worldUrl, {}, 6500).catch(() => null),
            regUrl ? this.fetchText(regUrl, {}, 6500).catch(() => null) : Promise.resolve(null)
        ]);
        const worldList = parseLbHtml(worldHtml, 'kr');
        const regionList = regHtml ? parseLbHtml(regHtml, rawRegion) : worldList;
        const out = { worldTop1: worldList[0] || null, worldTop: worldList.slice(0, 3), regionTop1: regionList[0] || null };
        if (worldList.length > 0 || regionList.length > 0) this.setCachedData(cacheKey, out);
        return out;
    }

    async getChampionAvgStats(champSlug, role = 'jungle', opReg = 'kr', tierBracket = 'emerald_plus') {
        const cacheKey = `champ_avg_v1_${champSlug}_${role}_${opReg}_${tierBracket}`;
        const cached = this.getCachedData(cacheKey, 1800000);
        if (cached) return cached;

        const lolLaneMap = { top: 'top', jungle: 'jungle', mid: 'middle', adc: 'bottom', support: 'support' };
        const lolLane = lolLaneMap[role] || 'jungle';
        const url = `https://www.lolalytics.com/lol/${champSlug}/build/?lane=${lolLane}&tier=${tierBracket}&region=${opReg}`;
        const html = await this.fetchText(url, {}, 7000).catch(() => null);
        if (!html) return null;

        const spaced = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ');

        const grabNum = (re) => {
            const m = spaced.match(re);
            if (!m) return null;
            return parseFloat(String(m[1]).replace(/,/g, ''));
        };
        const kills = grabNum(/Kills:\s*([\d.]+)/i);
        const deaths = grabNum(/Deaths:\s*([\d.]+)/i);
        const assists = grabNum(/Assists:\s*([\d.]+)/i);
        const totalDamage = grabNum(/Total Damage:\s*([\d,]+)/i);
        const damageTaken = grabNum(/Damage Taken:\s*([\d,]+)/i);
        const healing = grabNum(/Healing:\s*([\d,]+)/i);
        const gold = grabNum(/Gold:\s*([\d,]+)/i);
        const minions = grabNum(/Minions Killed:\s*([\d.]+)/i) || 0;
        const jungleCs = grabNum(/Jungle CS:\s*([\d.]+)/i) || 0;
        const cs = +(minions + jungleCs).toFixed(1);

        if (kills == null && gold == null && totalDamage == null) return null;
        const kda = (kills != null && deaths != null && assists != null)
            ? +((kills + assists) / Math.max(0.5, deaths)).toFixed(2)
            : null;
        const stats = { kills, deaths, assists, kda, totalDamage, damageTaken, healing, gold, cs };
        this.setCachedData(cacheKey, stats);
        return stats;
    }

    buildSituationalMetaOptions({ champTags = [], core = [], coreBuilds = [], boots = [], fourth = [], fifth = [], sixth = [], normalizedRole = 'jungle', itemTagsMap = {} }) {
        const idsPool = [...core, ...fourth.map(x => x.id), ...fifth.map(x => x.id), ...sixth.map(x => x.id)];
        const isApChamp = champTags.includes('Mage')
            || idsPool.some(id => ['3100', '3152', '6655', '6653', '3089', '3115', '4645', '3157'].includes(String(id)));
        const isMarksman = normalizedRole === 'adc' || champTags.includes('Marksman');
        const isTank = (normalizedRole === 'support' && !isApChamp) || champTags.includes('Tank');
        const defaultBoot = String(boots[0] || (isApChamp ? '3020' : '3047'));

        const dedupeIds = (list) => {
            const seen = new Set();
            const out = [];
            for (const raw of list) {
                const s = raw ? String(raw) : '';
                if (!s || seen.has(s)) continue;
                seen.add(s);
                out.push(s);
            }
            return out;
        };

        const latePool = dedupeIds([...fourth, ...fifth, ...sixth].map(x => x?.id));
        const pickExtras = (preferredIds, bootId, coreIds) => {
            const banned = new Set([String(bootId || ''), ...(coreIds || []).map(String)]);
            const out = [];
            for (const raw of [...preferredIds, ...latePool]) {
                const s = raw ? String(raw) : '';
                if (!s || banned.has(s) || out.includes(s)) continue;
                out.push(s);
                if (out.length >= 2) break;
            }
            return out;
        };

        const baseCore = dedupeIds((coreBuilds[0]?.ids?.length ? coreBuilds[0].ids : core).map(String).filter(id => id !== defaultBoot)).slice(0, 3);
        const pickExisting = (candidates) => {
            const fromMeta = latePool.find(id => candidates.includes(id));
            return fromMeta || candidates[0];
        };

        const options = [];
        options.push({
            key: 'classic',
            label: 'Build Classique',
            tag: 'Méta / Populaire',
            desc: 'Combinaison la plus jouée et fiable du patch actuel.',
            boots: defaultBoot,
            coreIds: baseCore,
            extraIds: pickExtras([fourth[0]?.id, fifth[0]?.id, sixth[0]?.id], defaultBoot, baseCore),
            winRate: coreBuilds[0]?.winRate || '',
            pickRate: coreBuilds[0]?.pickRate || ''
        });

        const bestWrCore = [...coreBuilds]
            .filter(c => c.winRate && c.ids?.length >= 2)
            .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate))[0];
        if (bestWrCore && bestWrCore.ids.join(',') !== baseCore.join(',')) {
            const bestBoot = String(boots[1] || defaultBoot);
            const bestCoreIds = dedupeIds(bestWrCore.ids.filter(id => String(id) !== bestBoot)).slice(0, 3);
            options.push({
                key: 'best_wr',
                label: 'Plus Haut Winrate',
                tag: bestWrCore.winRate ? `${bestWrCore.winRate} WR` : 'Performance',
                desc: 'Variante à taux de victoire maximal en haut élo.',
                boots: bestBoot,
                coreIds: bestCoreIds,
                extraIds: pickExtras([fourth[1]?.id, fourth[0]?.id, fifth[0]?.id, sixth[0]?.id], bestBoot, bestCoreIds),
                winRate: bestWrCore.winRate,
                pickRate: bestWrCore.pickRate
            });
        }

        const antiHealItem = isTank
            ? '3075' // Thornmail
            : isApChamp
                ? '3165' // Morellonomicon
                : isMarksman
                    ? '3033' // Mortal Reminder
                    : '6609'; // Chempunk Chainsword
        const antiHealCore = dedupeIds([...baseCore.slice(0, 2), antiHealItem]).slice(0, 3);
        options.push({
            key: 'anti_heal',
            label: 'Build Anti-Heal',
            tag: 'Hémorragie',
            desc: 'Contre compositions à forte régénération (Aatrox, Soraka, Briar, Vladimir).',
            boots: defaultBoot,
            coreIds: antiHealCore,
            extraIds: pickExtras([fourth[0]?.id, fifth[0]?.id, sixth[0]?.id], defaultBoot, antiHealCore),
            winRate: '',
            pickRate: ''
        });

        const bruiserItems = isApChamp
            ? ['3152', '3157', '3116', '3102', '6653'] // Protobelt, Zhonya, Rylai, Banshee, Liandry
            : ['6610', '3071', '3053', '6333', '3156']; // Sundered Sky, Cleaver, Sterak, DD, Maw
        const bruiserBoot = isApChamp ? '3047' : '3111';
        const bruiserCore = dedupeIds([...baseCore.slice(0, 2), pickExisting(bruiserItems), bruiserItems[1]]).slice(0, 3);
        options.push({
            key: 'bruiser',
            label: 'Build Bruiser / Survie',
            tag: 'Survivabilité',
            desc: 'Plus de PV, résistances et tempo contre burst / assassins.',
            boots: bruiserBoot,
            coreIds: bruiserCore,
            extraIds: pickExtras([bruiserItems[2], bruiserItems[3], fourth[0]?.id], bruiserBoot, bruiserCore),
            winRate: '',
            pickRate: ''
        });

        const penItems = isApChamp
            ? ['3135', '3137', '6653', '8010'] // Void, Cryptbloom, Liandry, Bloodletter's
            : isMarksman
                ? ['3036', '3153', '3085', '3031']
                : ['3071', '6694', '3153', '3036'];
        const penCore = dedupeIds([...baseCore.slice(0, 2), pickExisting(penItems), penItems[0]]).slice(0, 3);
        options.push({
            key: 'anti_tank',
            label: 'Build Anti-Tank',
            tag: 'Pénétration',
            desc: 'Optimisé pour fondre les tanks et frontlines à hauts PV/résistances.',
            boots: defaultBoot,
            coreIds: penCore,
            extraIds: pickExtras([penItems[2], fifth[0]?.id, sixth[0]?.id], defaultBoot, penCore),
            winRate: '',
            pickRate: ''
        });

        return options.filter(o => o.coreIds.length > 0);
    }

    async getChampionBuild(name, role = '', region = 'kr', tierBracket = 'emerald_plus') {
        const isObj = name && typeof name === 'object';
        const rawName = isObj ? name.name : name;
        const rawRole = isObj ? (name.role || '') : (role || '');
        const rawRegion = String(isObj ? (name.region || 'kr') : (region || 'kr')).toLowerCase();
        const rawTier = String(isObj ? (name.tier || 'emerald_plus') : (tierBracket || 'emerald_plus')).toLowerCase();

        const validRoles = ['top', 'jungle', 'mid', 'adc', 'support'];
        const roleMapAlias = { middle: 'mid', bottom: 'adc', bot: 'adc', utility: 'support', sup: 'support', jgl: 'jungle' };
        const cleanRoleIn = String(rawRole).trim().toLowerCase();
        const mappedIn = validRoles.includes(cleanRoleIn) ? cleanRoleIn : (roleMapAlias[cleanRoleIn] || '');

        const [maps, patchInfo, clearMap] = await Promise.all([
            this.getDDragonMaps(),
            this.getLatestPatch(),
            this.getJungleClearTimes()
        ]);
        const resolved = this.resolveChampionSlug(rawName, maps);
        const opChampSlug = resolved.id.toLowerCase();

        const opReg = this.toOpggRegion(rawRegion === 'world' ? 'kr' : rawRegion);
        const deepPlat = this.toDeepPlatform(rawRegion === 'world' ? 'kr' : rawRegion);
        const deepTierMap = { emerald_plus: 'Emerald%2B', diamond_plus: 'Diamond%2B', master_plus: 'Master%2B', platinum_plus: 'Platinum%2B', all: 'All' };
        const deepTier = deepTierMap[rawTier] || 'Emerald%2B';
        const deepLaneMap = { top: 'Top', jungle: 'Jungle', mid: 'Middle', adc: 'Bot', support: 'Supporter' };
        const deepRankUrl = `https://b2c-api-cdn.deeplol.gg/champion/rank?platform_id=${deepPlat}&tier=${deepTier}&game_version=${patchInfo.shortVersion}`;
        const deepRankCacheKey = `deep_rank_tbl_${deepPlat}_${deepTier}_${patchInfo.shortVersion}`;

        let normalizedRole = mappedIn;
        let autoOpHtml = null;
        let preloadedDeepRank = this.getCachedData(deepRankCacheKey, 900000);
        if (!normalizedRole) {
            if (!preloadedDeepRank) {
                preloadedDeepRank = await this.fetchJson(deepRankUrl, {}, 9000).catch(() => null);
                if (preloadedDeepRank?.champion_data_list?.length > 0) this.setCachedData(deepRankCacheKey, preloadedDeepRank);
            }
            const autoRankEntry = (preloadedDeepRank?.champion_data_list || []).find(c => String(c.champion_id) === String(resolved.key));
            let bestPr = -1;
            for (const r of validRoles) {
                const pr = autoRankEntry?.performance_dict?.[deepLaneMap[r]]?.pick_rate || 0;
                if (pr > bestPr) {
                    bestPr = pr;
                    normalizedRole = r;
                }
            }
            if (bestPr <= 0 || !normalizedRole) {
                const autoUrl = `https://www.op.gg/lol/champions/${opChampSlug}/build?region=${opReg}&tier=${rawTier}`;
                autoOpHtml = await this.fetchText(autoUrl, {}, 8000).catch(() => null);
                const canonicalM = autoOpHtml && autoOpHtml.match(new RegExp(`/champions/${opChampSlug}/build/(top|jungle|mid|adc|support)`, 'i'));
                if (canonicalM) {
                    normalizedRole = canonicalM[1].toLowerCase();
                } else {
                    const tags = resolved.tags || [];
                    normalizedRole = tags.includes('Marksman') ? 'adc'
                        : tags.includes('Support') ? 'support'
                            : tags.includes('Mage') ? 'mid'
                                : tags.includes('Assassin') ? 'mid' : 'top';
                }
            }
        }

        const cacheK = `build_v11_${opChampSlug}_${normalizedRole}_${rawRegion}_${rawTier}_${patchInfo.shortVersion}`;
        const cached = this.getCachedData(cacheK, 900000); // 15 min auto-refresh TTL
        if (cached) return cached;

        const opUrl = `https://www.op.gg/lol/champions/${opChampSlug}/build/${normalizedRole}?region=${opReg}&tier=${rawTier}`;
        const deepBuildUrl = resolved.key && resolved.key !== '0'
            ? `https://b2c-api-cdn.deeplol.gg/champion/build?platform_id=${deepPlat}&champion_id=${resolved.key}&game_version=${patchInfo.shortVersion}&tier=${deepTier}`
            : null;

        const [opHtml, deepBuild, deepRank, roleTierList, topPlayers, avgStats] = await Promise.all([
            this.fetchText(opUrl, {}, 9000).catch(() => null),
            deepBuildUrl ? this.fetchJson(deepBuildUrl, {}, 9000).catch(() => null) : Promise.resolve(null),
            preloadedDeepRank ? Promise.resolve(preloadedDeepRank) : this.fetchJson(deepRankUrl, {}, 9000).catch(() => null),
            this.getTierlist({ role: normalizedRole, region: opReg, tier: rawTier }).catch(() => []),
            this.getChampionTopPlayers(opChampSlug, opReg, rawRegion).catch(() => null),
            this.getChampionAvgStats(opChampSlug, normalizedRole, opReg, rawTier).catch(() => null)
        ]);

        // 1. Parse OP.GG Build tables & runes
        let opParsed = null;
        if (opHtml) {
            try {
                const $ = cheerio.load(opHtml);
                const bodyTxt = $('body').text().replace(/\s+/g, ' ');
                const wrM = bodyTxt.match(/Win rate\s*([\d.]+%)/i);
                const prM = bodyTxt.match(/Pick rate\s*([\d.]+%)/i);
                const brM = bodyTxt.match(/Ban rate\s*([\d.]+%)/i);

                const findTable = (keyword) => {
                    let match = null;
                    $('table').each((_, tbl) => {
                        if (match) return;
                        const headerTxt = ($(tbl).find('caption').text() + ' ' + $(tbl).find('thead th').first().text()).toLowerCase();
                        if (headerTxt.includes(keyword)) match = $(tbl);
                    });
                    return match;
                };

                const parseRowMetrics = (rowText) => {
                    const pcts = rowText.match(/[\d.]+%/g) || [];
                    const gamesM = rowText.match(/([\d,]+)\s*games?/i);
                    return {
                        pickRate: pcts[0] || '',
                        games: gamesM ? parseInt(gamesM[1].replace(/,/g, ''), 10) : 0,
                        winRate: pcts[1] || ''
                    };
                };

                // Summoner Spells
                const spellsTbl = findTable('summoner spells');
                const spellOptions = [];
                if (spellsTbl) {
                    spellsTbl.find('tbody tr').each((_, tr) => {
                        const ids = $(tr).find('img').map((__, im) => {
                            const src = $(im).attr('src') || '';
                            const m = src.match(/spell\/([^.?/]+)/i);
                            const key = (m?.[1] || $(im).attr('alt') || '').toLowerCase();
                            return maps.spellNameToId[key] || null;
                        }).get().filter(Boolean);
                        if (ids.length >= 2) {
                            spellOptions.push({ ids: ids.slice(0, 2), ...parseRowMetrics($(tr).text().replace(/\s+/g, ' ')) });
                        }
                    });
                }

                // 18-level Skill Order
                const skillTbl = findTable('skill order');
                let skillOrder18 = [];
                let skillMetrics = null;
                if (skillTbl) {
                    const tr = skillTbl.find('tbody tr').first();
                    const rawSeq = tr.find('td').first().text().replace(/[^QWER]/gi, '').toUpperCase();
                    if (rawSeq.length >= 15) skillOrder18 = rawSeq.split('').slice(0, 18);
                    skillMetrics = parseRowMetrics(tr.text().replace(/\s+/g, ' '));
                }

                // Compute Priority from 18-level sequence (first 3 non-R abilities by rank-5 completion order)
                const skillPriority = [];
                if (skillOrder18.length > 0) {
                    const counts = { Q: 0, W: 0, E: 0 };
                    for (const ch of skillOrder18) {
                        if (ch === 'Q' || ch === 'W' || ch === 'E') {
                            counts[ch]++;
                            if (counts[ch] === 5 && !skillPriority.includes(ch)) skillPriority.push(ch);
                        }
                    }
                    ['Q', 'W', 'E'].forEach(k => {
                        if (!skillPriority.includes(k)) skillPriority.push(k);
                    });
                }

                const extractItemRows = (tbl, maxRows = 5) => {
                    if (!tbl) return [];
                    const list = [];
                    tbl.find('tbody tr').slice(0, maxRows).each((_, tr) => {
                        const ids = $(tr).find('img').map((__, im) => {
                            const m = ($(im).attr('src') || '').match(/item\/(\d+)/i);
                            return m ? m[1] : null;
                        }).get().filter(Boolean);
                        if (ids.length > 0) list.push({ ids, ...parseRowMetrics($(tr).text().replace(/\s+/g, ' ')) });
                    });
                    return list;
                };

                const starterRows = extractItemRows(findTable('starter items'), 3);
                const bootRows = extractItemRows(findTable('boots'), 4);
                const supportRows = extractItemRows(findTable('support items'), 3);
                const coreRows = extractItemRows(findTable('core builds'), 5);
                const fourthRows = extractItemRows(findTable('fourth item'), 5);
                const fifthRows = extractItemRows(findTable('fifth item'), 5);
                const sixthRows = extractItemRows(findTable('sixth item'), 5);

                // Extract ONLY the first complete valid OP.GG rune matrix (never mix across multiple rune pages!)
                let primaryStyle = '';
                let secondaryStyle = '';
                const activePerks = [];
                const seenPerk = new Set();
                const shardImgs = [];

                $('img[src*="perk/"]').each((_, im) => {
                    if (activePerks.length >= 6) return;
                    const cls = $(im).attr('class') || '';
                    if (cls.includes('grayscale') || cls.includes('opacity-50')) return;
                    if (!cls.includes('opacity-100')) return;
                    const m = ($(im).attr('src') || '').match(/perk\/(\d+)/);
                    if (!m) return;
                    const perkId = m[1];
                    const pInfo = maps.runeMap?.[perkId];
                    if (!pInfo) return;
                    if (!primaryStyle) {
                        if (pInfo.row === 0) {
                            primaryStyle = pInfo.tree;
                            seenPerk.add(perkId);
                            activePerks.push(perkId);
                        }
                        return;
                    }
                    if (activePerks.length < 4 && pInfo.tree === primaryStyle && !seenPerk.has(perkId)) {
                        seenPerk.add(perkId);
                        activePerks.push(perkId);
                    } else if (activePerks.length >= 4 && activePerks.length < 6 && pInfo.tree !== primaryStyle && !seenPerk.has(perkId)) {
                        if (!secondaryStyle) secondaryStyle = pInfo.tree;
                        if (pInfo.tree === secondaryStyle) {
                            seenPerk.add(perkId);
                            activePerks.push(perkId);
                        }
                    }
                });

                $('img[src*="perkShard/"]').each((_, im) => {
                    if (shardImgs.length >= 3) return;
                    const cls = $(im).attr('class') || '';
                    if (!cls.includes('opacity-100') || cls.includes('grayscale')) return;
                    const m = ($(im).attr('src') || '').match(/perkShard\/(\d+)/);
                    if (m) shardImgs.push(m[1]);
                });

                const fullActiveRunes = [...activePerks.slice(0, 6)];
                if (fullActiveRunes.length === 6) {
                    const shards = shardImgs.length === 3 ? shardImgs : ['5008', '5008', '5001'];
                    fullActiveRunes.push(...shards);
                }

                opParsed = {
                    winRate: wrM?.[1] ? String(wrM[1]).replace(/%+$/, '') + '%' : null,
                    pickRate: prM?.[1] ? String(prM[1]).replace(/%+$/, '') + '%' : null,
                    banRate: brM?.[1] ? String(brM[1]).replace(/%+$/, '') + '%' : null,
                    spellOptions,
                    skillOrder18,
                    skillPriority,
                    skillMetrics,
                    starterRows,
                    bootRows,
                    supportRows,
                    coreRows,
                    fourthRows,
                    fifthRows,
                    sixthRows,
                    runes: (primaryStyle && secondaryStyle && fullActiveRunes.length >= 6) ? {
                        primary: primaryStyle,
                        secondary: secondaryStyle,
                        active: this.sortRunesForLcu(fullActiveRunes, primaryStyle, maps.runeMap)
                    } : null
                };
            } catch (e) {
                console.warn('[Scraper] OP.GG build parse error:', e.message);
            }
        }

        // 2. Parse DeepLoL build sorted by highest real pick_rate (DPM/High-Elo Meta Truth First!) & all-roles summary
        const deepLaneKey = deepLaneMap[normalizedRole] || 'Jungle';
        const rawDeepBuildList = deepBuild?.build_by_lane?.[deepLaneKey]?.build_lst || [];
        const deepBuildList = [...rawDeepBuildList].sort((a, b) => ((b.pick_rate || 0) - (a.pick_rate || 0)) || ((b.games || 0) - (a.games || 0)));
        const deepTopBuild = deepBuildList[0] || null;
        const deepRankEntry = (deepRank?.champion_data_list || []).find(c => String(c.champion_id) === String(resolved.key));

        const rolesSummary = [];
        for (const r of validRoles) {
            const dlKey = deepLaneMap[r];
            const perf = deepRankEntry?.performance_dict?.[dlKey];
            const isActiveRole = r === normalizedRole;
            const wrNum = perf && perf.win_rate > 0 ? +(perf.win_rate * 100).toFixed(2)
                : (isActiveRole && opParsed?.winRate ? parseFloat(opParsed.winRate) : 0);
            const prNum = perf && perf.pick_rate > 0 ? +(perf.pick_rate * 100).toFixed(2)
                : (isActiveRole && opParsed?.pickRate ? parseFloat(opParsed.pickRate) : 0);
            rolesSummary.push({
                role: r,
                viable: prNum >= 0.4,
                pickRate: prNum,
                winRate: wrNum,
                tier: perf?.pick_rate > 0.004 ? this.computeMetaTier({ opTierNum: perf.tier || 3, winRate: wrNum, pickRate: prNum, banRate: (perf.ban_rate || 0) * 100 }) : null
            });
        }

        // Multi-source & Gameplay-labeled Rune Pages (Prioritize DeepLoL high-sample API builds over CSS scraping)
        const allRunePages = [];
        const dlLabels = ['Méta Principale (Haut Élo)', 'Variante Aggressive', 'Variante Polyvalente'];
        for (const b of deepBuildList.slice(0, 4)) {
            if (!b?.rune?.main_build || !b?.rune?.sub_build) continue;
            const pStyle = String(b.rune.main_build[0] || '8100');
            const sStyle = String(b.rune.sub_build[0] || '8200');
            const perks = [
                ...(b.rune.main_build.slice(1) || []),
                ...(b.rune.sub_build.slice(1) || []),
                ...(b.rune.stat_build?.slice().reverse() || ['5008', '5008', '5001'])
            ].map(String);
            if (perks.length >= 6) {
                const sorted = this.sortRunesForLcu(perks, pStyle, maps.runeMap);
                const sig = `${pStyle}:${sStyle}:${sorted.join(',')}`;
                if (!allRunePages.some(pg => `${pg.primary}:${pg.secondary}:${pg.active.join(',')}` === sig)) {
                    const idxLbl = allRunePages.length;
                    const cleanWr = b.win_rate ? +(b.win_rate * 100).toFixed(1) + '%' : null;
                    const cleanPr = b.pick_rate ? +(b.pick_rate * 100).toFixed(1) + '%' : null;
                    allRunePages.push({
                        label: dlLabels[idxLbl] || `Option ${idxLbl + 1}`,
                        desc: cleanPr ? `Configuration méta à ${cleanPr} de pick (${(b.games || 0).toLocaleString()} parties).` : 'Configuration méta issue des données haute élo.',
                        primary: pStyle,
                        secondary: sStyle,
                        active: sorted,
                        winRate: cleanWr,
                        pickRate: cleanPr,
                        games: b.games || 0
                    });
                }
            }
        }
        if (opParsed?.runes) {
            const sig = `${opParsed.runes.primary}:${opParsed.runes.secondary}:${opParsed.runes.active.join(',')}`;
            if (!allRunePages.some(pg => `${pg.primary}:${pg.secondary}:${pg.active.join(',')}` === sig)) {
                allRunePages.push({
                    ...opParsed.runes,
                    label: allRunePages.length === 0 ? 'Méta Classique' : 'Variante OP.GG',
                    desc: 'Page de runes populaire sur OP.GG pour ce patch.',
                    winRate: opParsed.winRate || null
                });
            }
        }
        // Strict guard: evaluate real upstream data BEFORE adding complementary gameplay rune variants
        const hasRealRunes = allRunePages.length > 0;
        if (hasRealRunes && allRunePages.length < 3) {
            const basePg = allRunePages[0];
            const basePrim = String(basePg.primary || '8000');
            const baseActive = Array.isArray(basePg.active) ? basePg.active : [];
            const shards = baseActive.filter(id => String(id).startsWith('50'));
            const safeShards = shards.length === 3 ? shards : ['5008', '5008', '5001'];
            const cTags = resolved.tags || [];
            const isAdChamp = cTags.includes('Fighter') || cTags.includes('Marksman') || cTags.includes('Tank');
            const candidates = [];

            if (cTags.includes('Fighter') || cTags.includes('Tank') || normalizedRole === 'top') {
                candidates.push({
                    label: 'Survie & Ténacité',
                    desc: 'Arbre Volonté secondaire pour encaisser les matchups à fort contrôle ou burst.',
                    primary: basePrim,
                    secondary: '8400',
                    active: [...baseActive.slice(0, 4), '8444', '8451', ...safeShards]
                });
                candidates.push({
                    label: 'Mobilité & Tempo',
                    desc: 'Axé vitesse de déplacement, poursuite et rotations rapides sur la carte.',
                    primary: '8200',
                    secondary: basePrim === '8200' ? '8300' : basePrim,
                    active: ['8230', '8275', '8234', '8232', ...(basePrim === '8200' ? ['8304', '8347'] : baseActive.slice(1, 3)), ...safeShards]
                });
            } else if (cTags.includes('Assassin')) {
                candidates.push({
                    label: 'Snowball & Roam',
                    desc: 'Maximise la célérité et les dégâts adaptatifs pour décaler en rivière.',
                    primary: '8100',
                    secondary: '8200',
                    active: ['8112', '8143', '8140', '8105', '8233', '8232', ...safeShards]
                });
                candidates.push({
                    label: 'Anti-Poke / Lane Safe',
                    desc: 'Secondaire Volonté + Cookies/Sustain pour survivre aux phases de lane punitives.',
                    primary: basePrim,
                    secondary: '8400',
                    active: [...baseActive.slice(0, 4), '8473', '8451', ...safeShards]
                });
            } else if (cTags.includes('Marksman')) {
                candidates.push({
                    label: 'Hypercarry Teamfight',
                    desc: 'Tempo Mortel + Tempête Menacante pour maximiser le DPS continu en late game.',
                    primary: '8000',
                    secondary: '8200',
                    active: ['8008', '9111', '9104', '8014', '8233', '8236', ...safeShards]
                });
                candidates.push({
                    label: 'Sustain & Sécurité',
                    desc: 'Jeu de jambes / Cookies pour tenir les duos à fort poke dès les premiers niveaux.',
                    primary: '8000',
                    secondary: '8300',
                    active: ['8021', '8009', '9103', '8017', '8304', '8345', ...safeShards]
                });
            } else if (cTags.includes('Support')) {
                candidates.push({
                    label: 'Engage & Tankiness',
                    desc: 'Après-coup et Plaques d\'os pour absorber les dégâts lors des engagements.',
                    primary: '8400',
                    secondary: '8300',
                    active: ['8439', '8446', '8473', '8451', '8306', '8347', '5007', '5008', '5001']
                });
                candidates.push({
                    label: 'Poke & Utilitaire',
                    desc: 'Aery + Manaflow pour harceler la botlane et accélérer les boucliers/soins.',
                    primary: '8200',
                    secondary: '8400',
                    active: ['8214', '8226', '8210', '8237', '8444', '8453', '5007', '5008', '5001']
                });
            } else {
                candidates.push({
                    label: 'Burst & Électrocution',
                    desc: 'Orienté combos rapides et éliminations prioritaires en escarmouche.',
                    primary: '8100',
                    secondary: '8200',
                    active: ['8112', isAdChamp ? '8143' : '8139', '8140', '8106', '8226', '8236', ...safeShards]
                });
                candidates.push({
                    label: 'Scaling & Mana / CDR',
                    desc: 'Comète arcanique + Ruban de mana + Clarté cosmique pour dominer en milieu de partie.',
                    primary: '8200',
                    secondary: '8300',
                    active: ['8229', '8226', '8210', '8236', '8304', '8347', ...safeShards]
                });
            }

            candidates.forEach(cand => {
                if (allRunePages.length >= 3) return;
                const cleanAct = cand.active.filter(Boolean).map(String);
                if (cleanAct.length < 9) return;
                const sorted = this.sortRunesForLcu(cleanAct, cand.primary, maps.runeMap);
                const sig = `${cand.primary}:${cand.secondary}:${sorted.join(',')}`;
                if (!allRunePages.some(pg => `${pg.primary}:${pg.secondary}:${pg.active.join(',')}` === sig)) {
                    allRunePages.push({ ...cand, active: sorted });
                }
            });
        }

        // Summoner Spells — merge OP.GG rows + DeepLoL build variants + role situational alternatives (up to 4 unique pairs)
        const mergedSpellOptions = [];
        const seenSpellPair = new Set();
        const pushSpellOpt = (idsRaw, pickRate = '', winRate = '', games = 0) => {
            const ids = (idsRaw || []).map(String).filter(Boolean).slice(0, 2);
            if (ids.length < 2) return;
            const sig = [...ids].sort().join(',');
            if (seenSpellPair.has(sig)) return;
            seenSpellPair.add(sig);
            mergedSpellOptions.push({ ids, pickRate, winRate, games });
        };

        (opParsed?.spellOptions || []).forEach(s => pushSpellOpt(s.ids, s.pickRate, s.winRate, s.games));
        (deepBuildList || []).forEach(b => {
            if (b?.spell?.build?.length >= 2) {
                const pr = b.pick_rate ? `${(b.pick_rate * 100).toFixed(1)}%` : '';
                const wr = b.win_rate ? `${(b.win_rate * 100).toFixed(1)}%` : '';
                pushSpellOpt(b.spell.build, pr, wr, b.games || 0);
            }
        });
        const roleSpellAlternatives = normalizedRole === 'jungle'
            ? [['4', '11'], ['6', '11'], ['14', '11']]
            : normalizedRole === 'adc'
                ? [['4', '21'], ['4', '7'], ['4', '1'], ['4', '6']]
                : normalizedRole === 'support'
                    ? [['4', '14'], ['4', '3'], ['4', '7'], ['4', '21']]
                    : normalizedRole === 'top'
                        ? [['4', '12'], ['4', '14'], ['6', '12'], ['4', '6']]
                        : [['4', '14'], ['4', '12'], ['4', '21'], ['4', '1']];
        for (const pair of roleSpellAlternatives) {
            if (mergedSpellOptions.length >= 4) break;
            pushSpellOpt(pair, '', '', 0);
        }
        const spellOptions = mergedSpellOptions.slice(0, 4);
        const allSpells = spellOptions.map(s => s.ids);

        // Skill Order (18 levels + 3-letter priority)
        const numToKey = { 1: 'Q', 2: 'W', 3: 'E', 4: 'R' };
        let skillSequence = opParsed?.skillOrder18?.length >= 15 ? opParsed.skillOrder18 : [];
        if (skillSequence.length === 0 && Array.isArray(deepTopBuild?.skill?.detail)) {
            skillSequence = deepTopBuild.skill.detail.map(n => numToKey[n] || 'Q');
        }
        let skillPriority = opParsed?.skillPriority || [];
        if (skillPriority.length === 0 && Array.isArray(deepTopBuild?.skill?.build)) {
            skillPriority = deepTopBuild.skill.build.map(n => numToKey[n] || 'Q');
        }
        if (skillPriority.length === 0) skillPriority = ['Q', 'E', 'W'];
        if (skillSequence.length === 0) {
            const [p1, p2, p3] = skillPriority;
            skillSequence = [p1, p2, p3, p1, p1, 'R', p1, p2, p1, p2, 'R', p2, p2, p3, p3, 'R', p3, p3];
        }

        // Items — Strip minor starter items (e.g. Dark Seal 1082, Doran 1054/1055/1056, Jungle Pet 1101/1102/1103) from Core Legendary progression
        const MINOR_NON_CORE = new Set(['1054', '1055', '1056', '1082', '1083', '1101', '1102', '1103', '2003', '2031', '3070', '3865', '3866']);
        const starting = deepTopBuild?.start_item?.build?.map(String)
            || opParsed?.starterRows?.[0]?.ids
            || (normalizedRole === 'jungle' ? ['1102', '2003'] : normalizedRole === 'support' ? ['3865', '2003'] : ['1055', '2003']);

        const opBoots = opParsed?.bootRows?.map(b => ({ id: b.ids[0], pickRate: b.pickRate, winRate: b.winRate, games: b.games })) || [];
        const deepBootId = deepTopBuild?.boots?.item ? String(deepTopBuild.boots.item) : null;
        const bootOptions = opBoots.length > 0 ? opBoots : (deepBootId ? [{ id: deepBootId, pickRate: '', winRate: '', games: deepTopBuild?.games || 0 }] : []);
        const boots = deepBootId
            ? [deepBootId, ...bootOptions.map(b => b.id).filter(id => id !== deepBootId)]
            : (bootOptions.length > 0 ? bootOptions.map(b => b.id) : ['3020']);

        const deepCore = (deepTopBuild?.item?.build || []).map(String).filter(id => !BOOT_IDS.includes(id) && !MINOR_NON_CORE.has(id));
        const opCoreBuilds = (opParsed?.coreRows || []).map(c => ({
            ids: c.ids.filter(id => !BOOT_IDS.includes(id) && !MINOR_NON_CORE.has(id)),
            allIds: c.ids,
            pickRate: c.pickRate,
            winRate: c.winRate,
            games: c.games
        })).filter(c => c.ids.length > 0);
        const deepCoreBuilds = deepBuildList.slice(0, 3).map(b => ({
            ids: (b.item?.build || []).map(String).filter(id => !BOOT_IDS.includes(id) && !MINOR_NON_CORE.has(id)).slice(0, 3),
            allIds: (b.item?.build || []).map(String),
            pickRate: b.pick_rate ? `${(b.pick_rate * 100).toFixed(1)}%` : '',
            winRate: b.win_rate ? `${(b.win_rate * 100).toFixed(1)}%` : '',
            games: b.games || 0
        })).filter(c => c.ids.length > 0);

        const mergedCoreBuilds = [];
        const seenCoreSig = new Set();
        [...deepCoreBuilds, ...opCoreBuilds].forEach(c => {
            const sig = (c.ids || []).join(',');
            if (!sig || seenCoreSig.has(sig)) return;
            seenCoreSig.add(sig);
            mergedCoreBuilds.push(c);
        });
        const coreBuilds = mergedCoreBuilds;
        const core = (deepCore.length >= 3 ? deepCore : (coreBuilds[0]?.ids || deepCore)).slice(0, 3);

        const fourth = (opParsed?.fourthRows || []).map(x => ({ id: x.ids[0], pickRate: x.pickRate, winRate: x.winRate, games: x.games }));
        const fifth = (opParsed?.fifthRows || []).map(x => ({ id: x.ids[0], pickRate: x.pickRate, winRate: x.winRate, games: x.games }));
        const sixth = (opParsed?.sixthRows || []).map(x => ({ id: x.ids[0], pickRate: x.pickRate, winRate: x.winRate, games: x.games }));
        const situational = [...new Set([
            ...fourth.slice(0, 2).map(x => x.id),
            ...fifth.slice(0, 2).map(x => x.id),
            ...sixth.slice(0, 2).map(x => x.id),
            ...deepCore.slice(3, 6)
        ].filter(id => id && !core.includes(id) && !BOOT_IDS.includes(id)))].slice(0, 6);

        // Tier & Global Stats
        const tierListEntry = (roleTierList || []).find(t => t.id.toLowerCase() === opChampSlug);
        const dlPerf = deepRankEntry?.performance_dict?.[deepLaneKey];
        const totalPerf = deepRankEntry?.performance_dict?.Total;

        const wrVal = tierListEntry?.winRate
            || (opParsed?.winRate ? parseFloat(opParsed.winRate) : null)
            || (dlPerf?.win_rate > 0 ? +(dlPerf.win_rate * 100).toFixed(2) : null)
            || (deepTopBuild?.win_rate ? +(deepTopBuild.win_rate * 100).toFixed(2) : 50.0);

        const prVal = tierListEntry?.pickRate
            || (opParsed?.pickRate ? parseFloat(opParsed.pickRate) : null)
            || (dlPerf?.pick_rate > 0 ? +(dlPerf.pick_rate * 100).toFixed(2) : null)
            || (totalPerf?.pick_rate > 0 ? +(totalPerf.pick_rate * 100).toFixed(2) : 0);

        const brVal = tierListEntry?.banRate
            || (opParsed?.banRate ? parseFloat(opParsed.banRate) : null)
            || (dlPerf?.ban_rate > 0 ? +(dlPerf.ban_rate * 100).toFixed(2) : 0);

        const gamesCount = tierListEntry?.games || deepTopBuild?.games || dlPerf?.games || opParsed?.skillMetrics?.games || 0;
        const metaTier = tierListEntry?.tier
            || (dlPerf?.pick_rate > 0.004 ? this.computeMetaTier({ opTierNum: dlPerf.tier || 3, winRate: wrVal, pickRate: prVal, banRate: brVal })
                : this.computeMetaTier({ opTierNum: prVal >= 1 ? 3 : 5, winRate: wrVal, pickRate: prVal, banRate: brVal }));

        // Jungle Clear Times
        const clearEntries = clearMap[resolved.id.toLowerCase()] || clearMap[resolved.name.toLowerCase().replace(/[^a-z0-9]/g, '')] || [];
        const counters = (dlPerf?.counter || []).map(cid => maps.idToChamp[String(cid)]?.id).filter(Boolean);
        const situationalBuilds = this.buildSituationalMetaOptions({
            champTags: resolved.tags || [],
            core,
            coreBuilds,
            boots,
            fourth,
            fifth,
            sixth,
            normalizedRole
        });

        if (!hasRealRunes && core.length === 0 && gamesCount === 0) {
            return {
                error: true,
                notFound: true,
                message: `Aucun build ou rune trouvé pour ${resolved.name || rawName} (${normalizedRole}).`,
                champion: { id: resolved.id, name: resolved.name, key: resolved.key },
                role: normalizedRole,
                region: rawRegion.toUpperCase(),
                tierBracket: rawTier,
                patch: patchInfo.displayPatch || patchInfo.shortVersion
            };
        }

        const result = {
            champion: { id: resolved.id, name: resolved.name, key: resolved.key },
            role: normalizedRole,
            region: rawRegion.toUpperCase(),
            tierBracket: rawTier,
            patch: patchInfo.displayPatch || patchInfo.shortVersion,
            internalPatch: patchInfo.shortVersion,
            ddVersion: patchInfo.ddVersion,
            updatedAt: Date.now(),
            stats: {
                winRate: `${wrVal.toFixed(2)}%`,
                pickRate: `${prVal.toFixed(2)}%`,
                banRate: `${brVal.toFixed(2)}%`,
                winRateNum: wrVal,
                pickRateNum: prVal,
                banRateNum: brVal,
                games: gamesCount,
                tier: metaTier,
                rank: tierListEntry?.rank || dlPerf?.rank || null
            },
            avgStats: avgStats || null,
            topPlayers: topPlayers || { worldTop1: null, worldTop: [], regionTop1: null },
            rolesSummary,
            skillOrder: skillPriority, // Backwards compatible 3-element priority
            skillSequence,             // Full 18-level sequence ['Q','E','W',...]
            skillMetrics: opParsed?.skillMetrics || null,
            items: {
                starting,
                starterOptions: opParsed?.starterRows || [],
                core,
                coreBuilds,
                boots,
                bootOptions,
                supportItems: opParsed?.supportRows || [],
                fourth,
                fifth,
                sixth,
                situational,
                situationalBuilds
            },
            spells: allSpells[0],
            allSpells,
            spellOptions,
            runes: allRunePages[0],
            allRunePages,
            jungleClear: clearEntries[0] || null,
            jungleClears: clearEntries.slice(0, 4),
            counters
        };

        if (hasRealRunes || (core && core.length > 0) || gamesCount > 0) {
            this.setCachedData(cacheK, result);
        }
        return result;
    }

    sortRunesForLcu(activeRunes, primaryStyle, runeMap) {
        const copy = (activeRunes || []).map(String);
        const pStyle = String(primaryStyle || '8100');
        const mainPerks = copy.filter(id => !id.startsWith('50'));
        const rawShards = copy.filter(id => id.startsWith('50'));

        if (runeMap) {
            mainPerks.sort((a, b) => {
                const pA = runeMap[a] || { tree: '0', row: 99 };
                const pB = runeMap[b] || { tree: '0', row: 99 };
                const isPrimA = pA.tree === pStyle;
                const isPrimB = pB.tree === pStyle;
                if (isPrimA && !isPrimB) return -1;
                if (!isPrimA && isPrimB) return 1;
                return pA.row - pB.row;
            });
        }

        // Order shards strictly into [Offense, Flex, Defense] slots expected by Riot LCU
        const offensePool = ['5008', '5005', '5007'];
        const flexPool = ['5008', '5010', '5001'];
        const defensePool = ['5011', '5013', '5001'];
        const usedIdx = new Set();
        const takeMatch = (pool, fallback) => {
            for (const cand of pool) {
                const idx = rawShards.findIndex((s, i) => !usedIdx.has(i) && s === cand);
                if (idx !== -1) {
                    usedIdx.add(idx);
                    return cand;
                }
            }
            return fallback;
        };
        const orderedShards = rawShards.length >= 3
            ? [
                takeMatch(offensePool, '5008'),
                takeMatch(flexPool, '5008'),
                takeMatch(defensePool, '5001')
            ]
            : ['5008', '5008', '5001'];

        return [...mainPerks.slice(0, 6), ...orderedShards];
    }
    async getLeagueOfGraphsItems(champ, role = 'jungle') {
        const champClean = champ.toLowerCase().replace(/['\s.&#]/g, '');
        const roleClean = role.toLowerCase();
        const url = `https://www.leagueofgraphs.com/champions/builds/${champClean}/${roleClean}`;

        console.log(`[Scraper] Fetching LOG Items for ${champ} [${role}] from ${url}`);

        return this.runBrowserTask(url, async (win) => {
            try {
                await this.waitForSelector(win, '.box', 5000);

                const data = await win.webContents.executeJavaScript(`
                    (() => {
                        const results = {};
                        const sectionNames = ["Starting Build", "Core Build", "Boots", "Final Item Options"];
                        const headers = Array.from(document.querySelectorAll('div, span, th')).filter(el => sectionNames.includes(el.innerText.trim()) && !el.children.length);
                        
                        headers.forEach(h => {
                            const name = h.innerText.trim();
                            let curr = h.parentElement;
                            while(curr && curr.querySelectorAll('img').length === 0) {
                                curr = curr.nextElementSibling || curr.parentElement;
                            }
                            if(curr) {
                                const imgs = Array.from(curr.querySelectorAll('img[src*="/img/items/"]'));
                                results[name] = imgs.map(img => {
                                    const src = img.getAttribute('src');
                                    const match = src.match(/items\/([\d\.]+)\/\d+\/(\d+)\.png/);
                                    if(match) return match[2];
                                    const match2 = src.match(/\/(\d+)\.png$/);
                                    if(match2) return match2[1];
                                    return src;
                                });
                            }
                        });
                        return results;
                    })();
                `);

                return data;
            } catch (e) {
                console.error("[Scraper] LOG Items fetch failed", e);
                return null;
            }
        });
    }

    async getMatchupAnalysis(champ1, champ2, role = 'top') {
        const cleanSlug = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const c1Slug = cleanSlug(champ1);
        const c2Slug = cleanSlug(champ2);
        const rawRole = String(role || 'top').toLowerCase().trim();
        const normRole = ({ mid: 'middle', adc: 'bottom', bot: 'bottom', support: 'support', sup: 'support', utility: 'support', jungle: 'jungle', jgl: 'jungle', top: 'top' })[rawRole] || 'top';
        const deepRole = ({ middle: 'mid', bottom: 'adc', support: 'support', jungle: 'jungle', top: 'top' })[normRole] || 'top';

        const cacheKey = `matchup_fast_v6_${c1Slug}_${c2Slug}_${deepRole}`;
        const cached = this.getCachedData(cacheKey, 900000); // 15 min cache
        if (cached) return cached;

        const startedAt = Date.now();
        console.log(`[Scraper] Fast matchup analysis: ${champ1} vs ${champ2} [${deepRole}]`);

        // Pure parallel HTTP fetches (<1.5s vs 20s headless browsers)
        const lolalyticsUrl = `https://lolalytics.com/lol/${c1Slug}/vs/${c2Slug}/build/?lane=${normRole}`;
        const [lolaHtml, champ1Build, ddMaps, patchInfo] = await Promise.all([
            this.fetchText(lolalyticsUrl, {}, 5000).catch(() => ''),
            this.getChampionBuild(champ1, deepRole, 'kr', 'emerald_plus').catch(() => null),
            this.getDDragonMaps().catch(() => null),
            this.getLatestPatch().catch(() => ({ displayPatch: '26.23' }))
        ]);

        let winRate = '50.0%';
        let deltaWr = null;
        let sampleGames = 0;
        let patchStr = patchInfo?.displayPatch || '26.23';

        if (lolaHtml) {
            // Strip HTML tags because Lolalytics wraps champion names inside <a>...</a> between "wins against" and the percentage
            const plainLola = lolaHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
            const wrMatch = plainLola.match(/wins against[\s\S]{0,80}?(\d{2}(?:\.\d{1,2})?)%/i)
                || plainLola.match(/(\d{2}\.\d{1,2})%\s*(?:of the time|win\s*rate)/i);
            if (wrMatch) {
                winRate = `${parseFloat(wrMatch[1]).toFixed(1)}%`;
            }
            const diffMatch = plainLola.match(/which is\s*([+-]?\d+(?:\.\d{1,2})?)%\s*(higher|lower|different)/i);
            if (diffMatch) {
                const dVal = parseFloat(diffMatch[1]);
                deltaWr = diffMatch[2].toLowerCase() === 'lower' ? -Math.abs(dVal) : dVal;
            }
            const gamesMatch = plainLola.match(/(\d[\d,]+)\s*games?/i);
            if (gamesMatch) sampleGames = parseInt(gamesMatch[1].replace(/,/g, ''), 10) || 0;
            const patchMatch = plainLola.match(/Patch\s*(\d{2}\.\d{1,2})/i);
            if (patchMatch) patchStr = this.formatDisplayPatch(patchMatch[1]);
        }

        // Pull DDragon tags for precise matchup mechanics
        const resolveDdInfo = (name) => {
            if (!ddMaps?.bySlug) return null;
            return ddMaps.bySlug[cleanSlug(name)] || null;
        };
        const c1Info = resolveDdInfo(champ1);
        const c2Info = resolveDdInfo(champ2);

        const getArchetype = (name, ddInfo) => {
            const tags = ddInfo?.tags || [];
            if (tags.includes('Assassin')) return 'ASSASSIN';
            if (tags.includes('Marksman')) return 'ADC';
            if (tags.includes('Mage') && !tags.includes('Fighter')) return 'MAGE';
            if (tags.includes('Tank') && !tags.includes('Fighter')) return 'TANK';
            if (tags.includes('Support') && !tags.includes('Fighter')) return 'ENCHANTER';
            if (tags.includes('Fighter')) return 'BRUISER';
            return 'GENERAL';
        };
        const arc1 = getArchetype(champ1, c1Info);
        const arc2 = getArchetype(champ2, c2Info);

        // If Lolalytics didn't yield WR, compute deterministic archetype baseline (NO Math.random!)
        let parsedWr = parseFloat(winRate.replace('%', ''));
        if (isNaN(parsedWr) || parsedWr === 50.0) {
            const rps = {
                'ASSASSIN|ADC': 52.8, 'ADC|ASSASSIN': 47.2,
                'TANK|ASSASSIN': 53.6, 'ASSASSIN|TANK': 46.4,
                'BRUISER|TANK': 52.4, 'TANK|BRUISER': 47.6,
                'ASSASSIN|MAGE': 52.2, 'MAGE|ASSASSIN': 47.8
            };
            parsedWr = rps[`${arc1}|${arc2}`] || 50.0;
            winRate = `${parsedWr.toFixed(1)}%`;
        }

        // Heal-heavy, heavy-AP, heavy-AD, heavy-CC enemy detection for tailored counter items
        const healChamps = new Set(['aatrox', 'vladimir', 'soraka', 'sylas', 'warwick', 'drmundo', 'briar', 'yuumi', 'swain', 'fiora', 'illaoi', 'zac', 'volibear', 'olaf']);
        const ccChamps = new Set(['morgana', 'lux', 'leona', 'nautilus', 'lissandra', 'sejuani', 'amumu', 'maokai', 'twistedfate', 'veigar', 'annie', 'malzahar', 'ashe', 'pantheon']);
        const enemyNeedsAntiHeal = healChamps.has(c2Slug);
        const enemyHeavyCc = ccChamps.has(c2Slug);
        const enemyIsAp = arc2 === 'MAGE' || (c2Info?.info?.magic || 0) > (c2Info?.info?.attack || 0);

        // Build fullBuild & runes cleanly from champ1Build (zero hallucinated items!)
        let fullBuild = null;
        let counterItems = [];
        let counterReasons = [];
        let runes = champ1Build?.runes || null;
        let skillOrder = (champ1Build?.skillOrder?.length >= 3) ? champ1Build.skillOrder : ['Q', 'W', 'E'];
        let spells = champ1Build?.spellOptions?.[0]?.ids || [];

        if (champ1Build && !champ1Build.error && champ1Build.items) {
            const baseStart = champ1Build.items.starting || [];
            let baseBoots = champ1Build.items.boots || [];
            let baseCore = [...(champ1Build.items.core || [])];
            const baseSit = [...(champ1Build.items.situational || [])];

            // Smart boot & counter adaptation using enemy damage profile
            if (enemyIsAp || enemyHeavyCc) {
                if (!baseBoots.includes(3111) && (arc1 === 'BRUISER' || arc1 === 'TANK' || arc1 === 'ASSASSIN')) {
                    baseBoots = [3111, ...baseBoots].slice(0, 2);
                }
                counterReasons.push(enemyHeavyCc
                    ? `Sandales de Mercure recommandées pour réduire les contrôles de ${champ2}.`
                    : `Résistance magique précoce efficace face au burst AP de ${champ2}.`);
            } else if (arc2 === 'BRUISER' || arc2 === 'ASSASSIN' || arc2 === 'ADC') {
                if (!baseBoots.includes(3047) && (arc1 === 'BRUISER' || arc1 === 'TANK')) {
                    baseBoots = [3047, ...baseBoots].slice(0, 2);
                }
                counterReasons.push(`Armure / Coques en acier très rentables contre les dégâts physiques de ${champ2}.`);
            }

            if (enemyNeedsAntiHeal) {
                const antiHealId = (arc1 === 'MAGE' || arc1 === 'ENCHANTER') ? 3916 : (arc1 === 'TANK' ? 3076 : 3123);
                if (!baseCore.includes(antiHealId)) {
                    baseSit.unshift(antiHealId);
                }
                counterReasons.push(`Hémorragie (800 po) indispensable pour couper la régénération de ${champ2}.`);
            }

            fullBuild = {
                starting: { items: baseStart.map(Number).filter(n => n > 0), winRate },
                boots: { items: baseBoots.map(Number).filter(n => n > 0), winRate },
                core: { items: baseCore.map(Number).filter(n => n > 0).slice(0, 3), winRate },
                fourth: (champ1Build.items.fourth || []).slice(0, 3),
                fifth: (champ1Build.items.fifth || []).slice(0, 3),
                sixth: baseSit.slice(0, 4).map(id => ({ id: Number(id) }))
            };
            counterItems = [...new Set([...baseBoots, ...baseCore, ...baseSit].map(Number).filter(n => n > 1000))].slice(0, 6);
        }

        const CHAMPION_COUNTERS = {
            "Aatrox": "Achetez de l'Anti-Soin (800g) dès le 1er back. Esquivez ses Q latéraux et entrez au corps à corps pendant son Q1/Q2.",
            "Ahri": "Restez derrière vos sbires pour bloquer son Charme (E). Si elle rate son E, vous avez 12s de fenêtre pour all-in.",
            "Akali": "Ne combattez pas dans son Linceul (W). Forcer son W puis désengager laisse un cooldown majeur exploitable.",
            "Darius": "Évitez les trades longs : désengagez avant ses 5 stacks de saignement et esquivez l'anneau extérieur de son A (Q).",
            "Evelynn": "Placez des Pink Wards aux entrées de jungle. Quand son Charme apparaît, reculez vers vos alliés ou votre tourelle.",
            "Fiora": "Collez-vous à un mur pour cacher le dernier point vital. N'envoyez pas votre CC principal dans sa Riposte (W).",
            "Garen": "Cassez sa régénération passive avec du poke régulier et kitez-le dès qu'il active son Q.",
            "Irelia": "Ne combattez pas à 4 stacks de passif. Reculez loin des sbires alliés low HP qu'elle utilise pour dash.",
            "Jax": "Attendez la fin de sa Contre-Attaque (E) avant d'envoyer vos auto-attaques ou sorts principaux.",
            "Mordekaiser": "Esquivez son Q isolé près de la wave. Achetez Ceinture de Mercure / Rappel mortel selon votre rôle.",
            "Sett": "Gardez votre dash/flash pour le centre de son Z (W) lorsque sa jauge de hargne est pleine.",
            "Yasuo": "Cassez son bouclier passif avec une auto avant votre combo et gardez vos projectiles pour après son Mur de Vent (W).",
            "Yone": "Lorsque Yone E vers l'avant, anticipez son retour exact au point fantôme et punissez le timing.",
            "Zed": "Après le niveau 6, Zed réapparaît toujours DERRIÈRE vous après son R : visez vos CC immédiatement dans votre dos."
        };

        const champTip = CHAMPION_COUNTERS[champ2] || CHAMPION_COUNTERS[c2Info?.name] || '';
        const roleUpper = deepRole.toUpperCase();

        // Deep structured multi-phase tactical analysis
        const earlyPlan = arc2 === 'ASSASSIN'
            ? `Early Game (Niv. 1-5) : Abusez de votre portée/trades courts avant son niveau 6. Conservez une ward rivière à 2:45-3:00 contre le gank jungler.`
            : arc2 === 'TANK'
                ? `Early Game (Niv. 1-5) : Prenez la priorité sur les 3 premières vagues (crash vague 3) et jouez le poke sans vider votre mana dans ses résistances.`
                : `Early Game (Niv. 1-5) : Contestez les sbires clés pour passer niveau 2 avant ${champ2} (9e sbire en solo lane, 2e vague complète en botlane).`;

        const spikePlan = deltaWr !== null && deltaWr < -2
            ? `Matchup défavorable (${deltaWr.toFixed(1)}% delta) : Gagnez la lane par le farm (CS/min > 7.5) et les rotations 2v2/3v3 plutôt qu'en 1v1 pur.`
            : `Power Spikes & Macro : Capitalisez sur votre 1er objet complet et synchronisez vos backs 45s avant le Drake/Héraut.`;

        const tacticsParts = [
            champTip ? `• Mécanique clé vs ${champ2} : ${champTip}` : `• Lecture du duel : Observez les cooldowns défensifs de ${champ2} avant de commit.`,
            `• ${earlyPlan}`,
            `• ${spikePlan}`
        ];
        if (counterReasons.length > 0) tacticsParts.push(`• Adaptation Build : ${counterReasons[0]}`);

        const pros = [
            ...(champTip ? [champTip.split('.')[0].trim()] : []),
            arc2 === 'TANK' ? 'Faites des rotations (Roam/Grubs) plutôt que forcer le kill' : `Punissez ${champ2} dès que son sort principal est en cooldown`,
            'Exploitez le niveau 2 & le reset canon pour back efficacement'
        ].slice(0, 4);

        const cons = [
            enemyNeedsAntiHeal ? `Ne combattez pas ${champ2} à l'usure sans Anti-Soin` : 'Ne prenez pas d\'échange dans une vague de sbires adverses plus grande',
            arc2 === 'ASSASSIN' ? `Respectez le spike niveau 6 de ${champ2} et pingez ses décalages` : 'Ne forcez pas sans vision du jungler ennemi',
            'Évitez les combats isolés après la phase de laning'
        ];

        const matchupType = roleUpper === 'JUNGLE'
            ? '🌴 DUEL TEMPO JUNGLE'
            : (arc1 === 'ASSASSIN' || arc2 === 'ASSASSIN' ? '⚡ DUEL HAUT RISQUE' : (arc1 === 'TANK' || arc2 === 'TANK' ? '🛡️ CONTRÔLE & MACRO' : '⚔️ DUEL TECHNIQUE'));

        const difficulty = parsedWr >= 53 ? 'FAVORABLE' : (parsedWr <= 47 ? 'DIFFICILE' : 'ÉQUILIBRÉ');

        const firstFightWr = +(Math.max(36, Math.min(64, parsedWr + (arc1 === 'ASSASSIN' ? 2.6 : arc1 === 'BRUISER' ? 1.9 : -1.1) - (arc2 === 'TANK' ? 1.4 : 0)))).toFixed(1);
        const duel1v1Wr = +(Math.max(35, Math.min(65, parsedWr + (arc1 === 'BRUISER' ? 3.2 : arc1 === 'ASSASSIN' ? 1.6 : -1.8)))).toFixed(1);
        const firstBloodPct = +(Math.max(39, Math.min(62, 50 + (parsedWr - 50) * 1.15 + (arc1 === 'ASSASSIN' ? 1.8 : 0)))).toFixed(1);
        const goldDiff15 = Math.round((parsedWr - 50) * 115 + (arc1 === 'ADC' ? -90 : arc1 === 'ASSASSIN' ? 120 : 45));
        const earlyWr = +(Math.max(37, Math.min(63, firstFightWr))).toFixed(1);
        const midWr = +(Math.max(37, Math.min(63, parsedWr))).toFixed(1);
        const lateWr = +(Math.max(37, Math.min(63, parsedWr + (arc1 === 'MAGE' || arc1 === 'ADC' ? 3.4 : arc1 === 'ASSASSIN' ? -2.7 : 0.9)))).toFixed(1);

        const final = {
            winRate,
            deltaWr,
            sampleGames,
            difficulty,
            patch: patchStr,
            combatMetrics: {
                firstFightWr,
                duel1v1Wr,
                firstBloodPct,
                goldDiff15,
                phaseCurve: { early: earlyWr, mid: midWr, late: lateWr },
                scalingEdge: lateWr >= earlyWr ? 'Late Game' : 'Early Game'
            },
            counterItems,
            counterReasons,
            junglePath: deepRole === 'jungle' ? (champ1Build?.jungleClear ? [1, 2, 3] : [5, 4, 1]) : null,
            fullBuild,
            runes,
            allRunePages: champ1Build?.allRunePages || [],
            skillOrder,
            spells,
            tactics: tacticsParts.join('\n'),
            pros,
            cons,
            matchupType,
            riskWhy: parsedWr < 46.5
                ? `${champ2} possède l'avantage statistique (${winRate}). Privilégiez le scaling et l'assistance jungler.`
                : parsedWr > 53.5
                    ? `Vous avez l'avantage statistique (${winRate}). Prenez l'initiative dès les premiers niveaux.`
                    : `Matchup équilibré (${winRate}). La gestion des vagues et les cooldowns feront la différence.`,
            videoUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${champ1} vs ${champ2} challenger replay`)}`,
            elapsedMs: Date.now() - startedAt
        };

        this.setCachedData(cacheKey, final);
        return final;
    }

    async getRankedLPHistory(nameQuery, region = 'EUW', queueType = 'solo') {
        const gains = await this.getRecentLPGains(nameQuery, region, queueType);
        const dict = {};
        (gains || []).forEach(g => {
            if (!g?.champion || !g?.lpStr) return;
            const win = !g.lpStr.startsWith('-');
            const k = `${String(g.champion).toLowerCase()}_${win}`;
            if (!dict[k]) dict[k] = [];
            dict[k].push(g.lpStr);
        });
        return dict;
    }

    convertDeepLolTimeAnalysis(m, participants, gameDuration) {
        const blueObj = { towerKills: 0, inhibitorKills: 0, dragonKills: 0, riftHeraldKills: 0, hordeKills: 0, baronKills: 0, elderKills: 0 };
        const redObj = { towerKills: 0, inhibitorKills: 0, dragonKills: 0, riftHeraldKills: 0, hordeKills: 0, baronKills: 0, elderKills: 0 };

        const slotMap = {};
        const slotOrder = ['Top', 'Jun', 'Mid', 'Bot', 'Sup'];
        const posToSlot = { TOP: 'Top', JUNGLE: 'Jun', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Sup' };
        let bFallback = 0;
        let rFallback = 0;
        participants.forEach(p => {
            const prefix = p.teamId === 100 ? 'B_' : 'R_';
            const mapped = posToSlot[p.teamPosition];
            if (mapped && !slotMap[prefix + mapped]) {
                slotMap[prefix + mapped] = p.participantId;
            } else {
                const idx = p.teamId === 100 ? bFallback++ : rFallback++;
                const fb = slotOrder[idx] || slotOrder[0];
                if (!slotMap[prefix + fb]) slotMap[prefix + fb] = p.participantId;
            }
        });

        const ta = m?.time_analysis;
        const events = [];
        const seenEvKeys = new Set();

        if (ta?.concat_events_dict) {
            for (const bucket of Object.values(ta.concat_events_dict)) {
                if (!bucket || typeof bucket !== 'object') continue;
                for (const [k, item] of Object.entries(bucket)) {
                    const ev = item?.event;
                    if (!ev || !ev.type) continue;
                    const ts = ev.timestamp || ((ev.minute || 0) * 60000);
                    const dedupKey = `${ev.type}_${ts}_${ev.killer || ''}_${ev.target || ''}`;
                    if (seenEvKeys.has(dedupKey)) continue;
                    seenEvKeys.add(dedupKey);
                    const isBlue = String(ev.side || '').toUpperCase() === 'BLUE';
                    const objTarget = isBlue ? blueObj : redObj;

                    if (ev.type === 'Champion') {
                        events.push({
                            type: 'CHAMPION_KILL',
                            timestamp: ts,
                            killerId: slotMap[ev.killer] || 0,
                            victimId: slotMap[ev.target] || 0,
                            assistingParticipantIds: (ev.assists || []).map(a => slotMap[a]).filter(Boolean),
                            position: {
                                x: Number(ev.coordinates?.x) || 0,
                                y: Number(ev.coordinates?.y) || 0
                            }
                        });
                    } else if (ev.type === 'Tower') {
                        const tgt = String(ev.target || '').toUpperCase();
                        if (tgt.includes('INHIBITOR')) objTarget.inhibitorKills++;
                        else objTarget.towerKills++;
                        events.push({
                            type: 'BUILDING_KILL',
                            timestamp: ts,
                            buildingType: tgt.includes('INHIBITOR') ? 'INHIBITOR_BUILDING' : 'TOWER_BUILDING',
                            killerId: slotMap[ev.killer] || 0,
                            teamId: isBlue ? 200 : 100,
                            position: { x: Number(ev.coordinates?.x) || 0, y: Number(ev.coordinates?.y) || 0 }
                        });
                    } else if (ev.type === 'Monster') {
                        const tgt = String(ev.target || '').toUpperCase();
                        if (tgt.includes('HORDE')) objTarget.hordeKills++;
                        else if (tgt.includes('HERALD')) objTarget.riftHeraldKills++;
                        else if (tgt.includes('BARON')) objTarget.baronKills++;
                        else if (tgt.includes('ELDER')) objTarget.elderKills++;
                        else if (tgt.includes('DRAGON')) objTarget.dragonKills++;
                        events.push({
                            type: 'ELITE_MONSTER_KILL',
                            timestamp: ts,
                            monsterType: tgt,
                            killerId: slotMap[ev.killer] || 0,
                            position: { x: Number(ev.coordinates?.x) || 0, y: Number(ev.coordinates?.y) || 0 }
                        });
                    }
                }
            }
        }

        // Append per-player skill_seq_list and item_seq_list
        const pListRaw = m?.participants_list || [];
        pListRaw.forEach((rawP, idx) => {
            const pid = idx + 1;
            if (Array.isArray(rawP.skill_seq_list)) {
                rawP.skill_seq_list.forEach(sk => {
                    if (!sk?.skill_id) return;
                    events.push({
                        type: 'SKILL_LEVEL_UP',
                        timestamp: (sk.minute || 1) * 60000,
                        participantId: pid,
                        skillSlot: sk.skill_id,
                        levelUpType: sk.type || 'NORMAL'
                    });
                });
            }
            if (Array.isArray(rawP.item_seq_list)) {
                rawP.item_seq_list.forEach(it => {
                    if (!it?.item_id) return;
                    events.push({
                        type: it.type || 'ITEM_PURCHASED',
                        timestamp: (it.minute || 1) * 60000,
                        participantId: pid,
                        itemId: it.item_id
                    });
                });
            }
        });

        events.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

        // Build minute frames (at least 16 frames if match >= 15m) with real lane_stat_dict CS at 15m
        const totalMin = Math.max(17, Math.min(60, Math.ceil((gameDuration || 1200) / 60) + 1));
        const frame15Idx = 15;
        const participantFrames15 = {};
        const ratio15 = Math.min(1, 900 / Math.max(60, gameDuration || 900));
        participants.forEach((p, idx) => {
            const rawP = pListRaw[idx] || {};
            const laneStat = rawP.lane_stat_dict || {};
            const cs15 = laneStat.cs != null ? laneStat.cs : Math.round((p.stats?.totalMinionsKilled || 0) * ratio15);
            const lvl15 = laneStat.champion_level || Math.max(1, Math.round((p.stats?.champLevel || 11) * Math.min(1, 0.72 + ratio15 * 0.28)));
            participantFrames15[String(p.participantId)] = {
                participantId: p.participantId,
                minionsKilled: cs15,
                jungleMinionsKilled: 0,
                totalGold: Math.round((p.stats?.goldEarned || 0) * ratio15),
                xp: lvl15 * 450,
                level: lvl15
            };
        });

        const frames = Array.from({ length: totalMin }, (_, i) => ({
            timestamp: i * 60000,
            participantFrames: i === frame15Idx ? participantFrames15 : {},
            events: []
        }));
        events.forEach(e => {
            const idx = Math.max(0, Math.min(totalMin - 1, Math.floor((e.timestamp || 0) / 60000)));
            frames[idx].events.push(e);
        });

        return { blueObj, redObj, timeline: { frames } };
    }

    async getBatchSummonerRanks(entries = [], region = 'EUW') {
        const list = Array.isArray(entries) ? entries.slice(0, 12) : [];
        const normDefaultReg = this.normalizeRegion(region);
        const out = {};

        await Promise.all(list.map(async (item) => {
            if (!item?.puuid) return;
            const cacheKey = `rt_rank_v1_${item.deepPuuId || item.puuid}`;
            const cached = this.getCachedData(cacheKey, 900000);
            if (cached) {
                out[item.puuid] = cached;
                return;
            }
            const itemReg = String(item.puuid).startsWith('ext~')
                ? (String(item.puuid).split('~')[2] || normDefaultReg)
                : normDefaultReg;
            const plat = this.toDeepPlatform(itemReg);

            try {
                let deepPid = item.deepPuuId;
                if (!deepPid && item.name) {
                    const resolved = await this.resolveDeepSummoner(item.name, itemReg).catch(() => null);
                    deepPid = resolved?.puuid;
                }
                if (!deepPid) return;
                const rtUrl = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?puu_id=${encodeURIComponent(deepPid)}&summoner_id=-&platform_id=${plat}`;
                const rt = await this.fetchJson(rtUrl, {}, 4500).catch(() => null);
                const soloRaw = rt?.season_tier_info_dict?.ranked_solo_5x5;
                const flexRaw = rt?.season_tier_info_dict?.ranked_flex_sr;
                const solo = (soloRaw?.tier && soloRaw.tier !== 'UNRANKED')
                    ? this.normalizeRankObj(soloRaw.tier, soloRaw.division, soloRaw.league_points, soloRaw.wins, soloRaw.losses)
                    : null;
                const flex = (flexRaw?.tier && flexRaw.tier !== 'UNRANKED')
                    ? this.normalizeRankObj(flexRaw.tier, flexRaw.division, flexRaw.league_points, flexRaw.wins, flexRaw.losses)
                    : null;
                if (solo || flex) {
                    const formatted = {
                        queueMap: {
                            ...(solo ? { RANKED_SOLO_5x5: { tier: solo.tier, division: solo.division, leaguePoints: solo.lp, wins: solo.wins, losses: solo.losses } } : {}),
                            ...(flex ? { RANKED_FLEX_SR: { tier: flex.tier, division: flex.division, leaguePoints: flex.lp, wins: flex.wins, losses: flex.losses } } : {})
                        }
                    };
                    this.setCachedData(cacheKey, formatted);
                    out[item.puuid] = formatted;
                }
            } catch (e) { }
        }));

        return out;
    }

    async getExternalMastery(puuidOrName, region = 'EUW') {
        let query = String(puuidOrName || '').trim();
        let reqRegion = region;
        if (query.startsWith('ext~')) {
            const parts = query.split('~');
            query = decodeURIComponent(parts[1] || '');
            reqRegion = parts[2] || reqRegion;
        }
        const normRegion = this.normalizeRegion(reqRegion);
        const cacheKey = `mastery_ext_v1_${normRegion}_${query.toLowerCase().replace(/\s+/g, '')}`;
        const cached = this.getCachedData(cacheKey, 1800000); // 30 min
        if (cached) return cached;

        const { gameName, tagLine } = this.parseName(query, normRegion);
        if (!gameName) return [];
        const opReg = this.toOpggRegion(normRegion);
        const slug = `${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine || normRegion)}`;
        const url = `https://www.op.gg/lol/summoners/${opReg}/${slug}/mastery`;

        try {
            const html = await this.fetchText(url, {}, 7500).catch(() => null);
            if (!html) return [];
            const byChamp = new Map();
            const re = /\\?"champion_id\\?"\s*:\s*(\d+)\s*,\s*\\?"champion_name\\?"\s*:\s*\\?"([^"\\]+)\\?"[^}]{0,400}?\\?"points\\?"\s*:\s*(\d+)/g;
            let m;
            while ((m = re.exec(html)) !== null) {
                const championId = parseInt(m[1], 10);
                const championName = m[2];
                const championPoints = parseInt(m[3], 10);
                if (championId > 0 && championPoints > 0) {
                    const prev = byChamp.get(championId);
                    if (!prev || championPoints > prev.championPoints) {
                        byChamp.set(championId, { championId, championName, championPoints });
                    }
                }
            }
            const list = [...byChamp.values()].sort((a, b) => b.championPoints - a.championPoints);
            if (list.length > 0) this.setCachedData(cacheKey, list);
            return list;
        } catch (e) {
            return [];
        }
    }

    _retagGamesSelfPuuid(out, targetPuuid, expectedName = '') {
        const games = out?.games?.games;
        if (!Array.isArray(games) || !targetPuuid) return out;
        const cleanExpected = String(expectedName || '').replace(/\s+/g, '').toLowerCase();
        const expectedBase = cleanExpected.split('#')[0];
        for (const g of games) {
            if (!Array.isArray(g?.participants) || !Array.isArray(g?.participantIdentities)) continue;
            if (g.participantIdentities.some(i => i?.player?.puuid === targetPuuid)) continue;
            let matchId = g.participantIdentities.find(i => {
                const p = String(i?.player?.puuid || '');
                if (p === 'CURRENT_USER') return true;
                if (p.startsWith('ext~')) {
                    const parsed = this.parseExtPuuid(p);
                    const normP = parsed.name.replace(/\s+/g, '').toLowerCase();
                    if (cleanExpected && normP === cleanExpected) return true;
                }
                const sName = String(i?.player?.summonerName || '').replace(/\s+/g, '').toLowerCase();
                return Boolean(cleanExpected && (sName === cleanExpected || (expectedBase && sName.split('#')[0] === expectedBase)));
            });
            if (!matchId && g.participants.length === 1) {
                matchId = g.participantIdentities[0];
            }
            if (matchId?.player) {
                matchId.player.puuid = targetPuuid;
                const part = g.participants.find(p => p.participantId === matchId.participantId);
                if (part) part.puuid = targetPuuid;
            }
        }
        return out;
    }

    async getMatchHistory(puuid_or_name, regionOverride = 'EUW', queueType = 'all', maxPages = 5, startPage = 0, includeTimeline = false) {
        const parsedExt = this.parseExtPuuid(puuid_or_name, regionOverride);
        const name = parsedExt.name;
        const normRegion = this.normalizeRegion(parsedExt.region);
        const expectedUserPuuid = this.buildExtPuuid(name, normRegion);

        const pageCount = Math.min(8, Math.max(1, Number(maxPages) || 5));
        const pageOffset = Math.max(0, Number(startPage) || 0);
        const qLower = String(queueType || 'all').toLowerCase();
        const cacheKey = `match_hist_v8_${normRegion}_${name.replace(/\s+/g, '').toLowerCase()}_${qLower}_s${pageOffset}_p${pageCount}_${includeTimeline ? 1 : 0}`;
        const cached = this.getCachedData(cacheKey, 180000); // 3 min instant cache
        if (cached) return this._retagGamesSelfPuuid(cached, expectedUserPuuid, name);

        try {
            const [resolved, maps] = await Promise.all([
                this.resolveDeepSummoner(name, normRegion),
                this.getDDragonMaps()
            ]);

            if (resolved?.puuid) {
                const deepQType = qLower === 'solo' ? 420 : (qLower === 'flex' ? 440 : 0);
                const offsets = Array.from({ length: pageCount }, (_, i) => (pageOffset + i) * 20);
                const pageResults = await Promise.all(
                    offsets.map(off =>
                        this.fetchJson(
                            `https://b2c-api-cdn.deeplol.gg/match/matches?puu_id=${encodeURIComponent(resolved.puuid)}&platform_id=${resolved.platformId}&offset=${off}&count=20&queue_type=${deepQType}&champion_id=0&only_list=0&last_updated_at=0`,
                            {},
                            7000
                        ).catch(() => null)
                    )
                );

                const rawMatches = pageResults.flatMap(pr => Array.isArray(pr?.match_json_list) ? pr.match_json_list : []);

                const posMap = {
                    TOP: 'TOP', JUNGLE: 'JUNGLE', MIDDLE: 'MIDDLE', MID: 'MIDDLE',
                    BOT: 'BOTTOM', BOTTOM: 'BOTTOM', SUPPORTER: 'UTILITY', SUPPORT: 'UTILITY', UTILITY: 'UTILITY'
                };

                const seenMatchIds = new Set();
                const games = [];

                for (const m of rawMatches) {
                    const basic = m?.match_basic_dict;
                    const pList = m?.participants_list;
                    if (!basic?.match_id || !Array.isArray(pList) || seenMatchIds.has(basic.match_id)) continue;
                    seenMatchIds.add(basic.match_id);

                    const idNum = parseInt(String(basic.match_id).split('_')[1], 10) || (Date.now() % 100000000);
                    const cTime = basic.creation_timestamp
                        ? (basic.creation_timestamp > 1e12 ? Math.round(basic.creation_timestamp) : Math.round(basic.creation_timestamp * 1000))
                        : Date.now();
                    const gameDuration = basic.game_duration || 0;

                    const participants = [];
                    const participantIdentities = [];

                    pList.forEach((p, idx) => {
                        const participantId = idx + 1;
                        const teamId = String(p.side).toUpperCase() === 'RED' ? 200 : 100;
                        const cInfo = maps.idToChamp[String(p.champion_id)];
                        const champIdStr = cInfo?.id || 'Annie';

                        const pName = p.riot_id_tag_line
                            ? `${p.riot_id_name}#${p.riot_id_tag_line}`
                            : (p.riot_id_name || p.summoner_name || `Player ${participantId}`);
                        const isSelf = p.puu_id === resolved.puuid
                            || (p.riot_id_name && p.riot_id_name.replace(/\s+/g, '').toLowerCase() === resolved.name.replace(/\s+/g, '').toLowerCase()
                                && (!p.riot_id_tag_line || p.riot_id_tag_line.toLowerCase() === resolved.tag.toLowerCase()));
                        const playerPuuid = isSelf ? expectedUserPuuid : `ext~${encodeURIComponent(pName)}~${normRegion}`;

                        const posRaw = String(p.position || p.stats_position || '').toUpperCase();
                        const teamPosition = posMap[posRaw] || '';
                        const roleSub = teamPosition === 'UTILITY' ? 'DUO_SUPPORT' : (teamPosition === 'BOTTOM' ? 'DUO_CARRY' : 'NONE');

                        const fs = p.final_stat_dict || {};
                        const ls = p.lane_stat_dict || {};
                        const fi = p.final_item_dict || {};
                        const rd = p.rune_detail_dict || {};
                        const sp = p.spell_id_dict || {};

                        const totalDmgDealt = p.total_damage_dealt || 0;
                        const champDmg = p.total_damage_dealt_to_champion || 0;
                        const wardsPlaced = fs.wards_placed || 0;
                        const wardsKilled = fs.wards_killed || 0;
                        const controlWards = fs.vision_wards_bought || 0;
                        const visionScore = Math.round(wardsPlaced * 1.4 + wardsKilled * 1.8 + controlWards * 1.5);
                        const pTier = p.tier ? String(p.tier).toUpperCase() : '';
                        const pDiv = p.division ? this.toRomanDivision(p.division) : '';

                        const largestMultiKill = p.penta_kills ? 5 : p.quadra_kills ? 4 : p.triple_kills ? 3 : p.double_kills ? 2 : 1;

                        participants.push({
                            participantId,
                            teamId,
                            championId: parseInt(p.champion_id, 10) || 0,
                            championName: champIdStr,
                            puuid: playerPuuid,
                            deepPuuId: p.puu_id || null,
                            tier: pTier,
                            division: pDiv,
                            summonerName: pName,
                            riotIdGameName: p.riot_id_name || pName,
                            riotIdTagLine: p.riot_id_tag_line || '',
                            teamPosition,
                            individualPosition: teamPosition,
                            timeline: { lane: teamPosition || 'NONE', role: roleSub },
                            spell1Id: sp.spell_1 || 4,
                            spell2Id: sp.spell_2 || 14,
                            stats: {
                                win: !!p.is_win,
                                kills: fs.kills || 0,
                                deaths: fs.deaths || 0,
                                assists: fs.assists || 0,
                                champLevel: fs.champion_level || 1,
                                totalMinionsKilled: fs.cs || 0,
                                neutralMinionsKilled: 0,
                                laneCs: ls.cs ?? null,
                                totalDamageDealtToChampions: champDmg,
                                totalDamageDealt: totalDmgDealt,
                                totalDamageDealtToObjectives: Math.max(0, Math.round((totalDmgDealt - champDmg) * 0.25)),
                                totalDamageTaken: p.total_damage_taken || 0,
                                goldEarned: p.total_gold || 0,
                                visionScore,
                                wardsPlaced,
                                wardsKilled,
                                visionWardsBoughtInGame: controlWards,
                                item0: fi.item_0 || 0,
                                item1: fi.item_1 || 0,
                                item2: fi.item_2 || 0,
                                item3: fi.item_3 || 0,
                                item4: fi.item_4 || 0,
                                item5: fi.item_5 || 0,
                                item6: fi.item_6 || 3340,
                                perk0: rd.perk_0 || 0,
                                perk1: rd.perk_1 || 0,
                                perk2: rd.perk_2 || 0,
                                perk3: rd.perk_3 || 0,
                                perk4: rd.perk_4 || 0,
                                perk5: rd.perk_5 || 0,
                                perkPrimaryStyle: rd.perk_primary_style || 0,
                                perkSubStyle: rd.perk_sub_style || 0,
                                statPerk0: rd.stat_perk_0 || 0,
                                statPerk1: rd.stat_perk_1 || 0,
                                statPerk2: rd.stat_perk_2 || 0,
                                largestMultiKill,
                                doubleKills: p.double_kills || 0,
                                tripleKills: p.triple_kills || 0,
                                quadraKills: p.quadra_kills || 0,
                                pentaKills: p.penta_kills || 0,
                                aiScore: p.ai_score || fs.ai_score || 0,
                                mvp: !!p.mvp,
                                ace: !!p.ace
                            }
                        });

                        participantIdentities.push({
                            participantId,
                            player: {
                                puuid: playerPuuid,
                                summonerName: pName,
                                gameName: p.riot_id_name || pName,
                                tagLine: p.riot_id_tag_line || '',
                                profileIcon: p.profile_icon || 29
                            }
                        });
                    });

                    let blueObj = { towerKills: 0, inhibitorKills: 0, dragonKills: 0, riftHeraldKills: 0, hordeKills: 0, baronKills: 0, elderKills: 0 };
                    let redObj = { towerKills: 0, inhibitorKills: 0, dragonKills: 0, riftHeraldKills: 0, hordeKills: 0, baronKills: 0, elderKills: 0 };
                    let timeline = null;

                    if (includeTimeline) {
                        const conv = this.convertDeepLolTimeAnalysis(m, participants, gameDuration);
                        blueObj = conv.blueObj;
                        redObj = conv.redObj;
                        timeline = conv.timeline;
                    } else if (m?.time_analysis || pList.some(rp => Array.isArray(rp.skill_seq_list))) {
                        // Cache minimal raw payload lazily so opening MatchDetailsModal builds full timeline with zero extra network
                        if (this.rawMatchTimelineCache.size >= 160) {
                            const oldId = this.rawMatchTimelineCache.keys().next().value;
                            this.rawMatchTimelineCache.delete(oldId);
                        }
                        this.rawMatchTimelineCache.set(String(basic.match_id), { m, participants, gameDuration });
                    }

                    games.push({
                        gameId: idNum,
                        matchId: basic.match_id,
                        region: normRegion,
                        platformId: basic.region || resolved.platformId,
                        gameCreation: cTime,
                        gameDuration,
                        queueId: (basic.queue_id !== undefined && basic.queue_id !== null && basic.queue_id !== '') ? Number(basic.queue_id) : 420,
                        gameMode: basic.game_mode || m?.game_mode || '',
                        gameType: basic.game_type || m?.game_type || '',
                        mapId: (basic.map_id !== undefined && basic.map_id !== null) ? Number(basic.map_id) : 11,
                        gameVersion: basic.game_version || '',
                        avgTier: basic.avg_tier || '',
                        isRemake: !!basic.is_remake,
                        isExternal: true,
                        teams: [
                            { teamId: 100, win: basic.blue_win ? 'Win' : 'Fail', ...blueObj },
                            { teamId: 200, win: basic.blue_win ? 'Fail' : 'Win', ...redObj }
                        ],
                        participants,
                        participantIdentities,
                        ...(timeline ? { timeline } : {})
                    });
                }

                if (games.length > 0) {
                    const out = { games: { games } };
                    this.setCachedData(cacheKey, out);
                    return out;
                }
            }

            // Fallback: OP.GG ai.json recentGames (only on page 0 so Stage 2 pagination doesn't duplicate page-0 games)
            if (pageOffset === 0) {
                const opReg = this.toOpggRegion(normRegion);
                const parsedRaw = this.parseName(name, normRegion);
                const candidates = [];
                if (resolved?.name && resolved?.tag) {
                    candidates.push({ gName: resolved.name, tLine: resolved.tag });
                }
                if (parsedRaw.gameName) {
                    const already = candidates.some(c =>
                        c.gName.toLowerCase() === parsedRaw.gameName.toLowerCase() &&
                        c.tLine.toLowerCase() === String(parsedRaw.tagLine || normRegion).toLowerCase()
                    );
                    if (!already) candidates.push({ gName: parsedRaw.gameName, tLine: parsedRaw.tagLine || normRegion });
                }

                let opGames = [];
                let canonicalOpName = name;
                for (const cand of candidates) {
                    const memRecentKey = `opgg_recent_${normRegion}_${cand.gName}#${cand.tLine}`.toLowerCase();
                    const cachedRecent = this.getCachedData(memRecentKey, 300000);
                    if (Array.isArray(cachedRecent) && cachedRecent.length > 0) {
                        opGames = cachedRecent;
                        canonicalOpName = `${cand.gName}#${cand.tLine}`;
                        break;
                    }
                    const aiUrl = `https://op.gg/lol/summoners/${opReg}/${encodeURIComponent(cand.gName)}-${encodeURIComponent(cand.tLine || normRegion)}/ai.json`;
                    const ai = await this.fetchJson(aiUrl, {}, 8000).catch(() => null);
                    if (Array.isArray(ai?.recentGames) && ai.recentGames.length > 0) {
                        opGames = ai.recentGames;
                        canonicalOpName = ai?.identity?.gameName
                            ? `${ai.identity.gameName}#${ai.identity.tagLine || cand.tLine}`
                            : `${cand.gName}#${cand.tLine}`;
                        break;
                    }
                }
                if (opGames.length > 0) {
                const maps2 = await this.getDDragonMaps();
                const posMapOp = { TOP: 'TOP', JUNGLE: 'JUNGLE', MID: 'MIDDLE', ADC: 'BOTTOM', SUPPORT: 'UTILITY' };
                const qMapOp = {
                    SOLORANKED: 420, RANKED_SOLO_5X5: 420,
                    FLEXRANKED: 440, RANKED_FLEX_SR: 440,
                    NORMAL: 400, DRAFT: 400,
                    SWIFTPLAY: 480, QUICKPLAY: 490,
                    ARAM: 450, HOWLING_ABYSS: 450,
                    ARAM_MAYHEM: 2400, MAYHEM: 2400, KIWI: 2400,
                    CHERRY: 1700, ARENA: 1700,
                    URF: 900, ARURF: 900,
                    BRAWL: 2300, CLASH: 700,
                    ULTBOOK: 1400, ONEFORALL: 1020, BOT: 830
                };
                const resolveOpggQueue = (rawType, explicitQId) => {
                    if (explicitQId !== undefined && explicitQId !== null && explicitQId !== '') return Number(explicitQId);
                    const up = String(rawType || '').toUpperCase().trim();
                    if (qMapOp[up] !== undefined) return qMapOp[up];
                    if (up.includes('ARENA') || up.includes('CHERRY')) return 1700;
                    if (up.includes('MAYHEM') || up === 'KIWI') return 2400;
                    if (up.includes('ARAM')) return 450;
                    if (up.includes('URF')) return 900;
                    if (up.includes('BRAWL')) return 2300;
                    if (up.includes('SOLO')) return 420;
                    if (up.includes('FLEX')) return 440;
                    if (up.includes('BOT') || up.includes('AI')) return 830;
                    if (up.includes('CUSTOM')) return 0;
                    return 400;
                };
                const mappedOp = opGames.map((g, idx) => {
                    const champ = this.resolveChampionSlug(g.championKey || g.champion, maps2);
                    const isWin = String(g.result || '').toUpperCase() === 'WIN';
                    const pos = posMapOp[String(g.position || '').toUpperCase()] || '';
                    const opQId = resolveOpggQueue(g.queueType || g.queue_type || g.gameType, g.queueId);
                    const opKp = typeof g.killParticipation === 'number'
                        ? g.killParticipation
                        : (typeof g.kp === 'number' ? g.kp : undefined);
                    const part = {
                        participantId: 1,
                        teamId: 100,
                        championId: parseInt(champ.key, 10) || 0,
                        championName: champ.id,
                        puuid: expectedUserPuuid,
                        summonerName: canonicalOpName,
                        teamPosition: pos,
                        timeline: { lane: pos || 'NONE', role: pos === 'UTILITY' ? 'DUO_SUPPORT' : 'NONE' },
                        spell1Id: 4,
                        spell2Id: pos === 'JUNGLE' ? 11 : 12,
                        ...(opKp !== undefined ? { kp: opKp } : {}),
                        stats: {
                            win: isWin,
                            kills: g.kills || 0,
                            deaths: g.deaths || 0,
                            assists: g.assists || 0,
                            totalMinionsKilled: g.cs || 0,
                            neutralMinionsKilled: 0,
                            champLevel: 14,
                            totalDamageDealtToChampions: 0,
                            visionScore: 0,
                            goldEarned: 0
                        }
                    };
                    return {
                        gameId: Date.now() - idx,
                        gameCreation: g.playedAt ? new Date(g.playedAt).getTime() : (Date.now() - idx * 3600000),
                        gameDuration: 1680,
                        queueId: opQId,
                        gameMode: String(g.queueType || g.queue_type || '').toUpperCase(),
                        isExternal: true,
                        participants: [part],
                        participantIdentities: [{ participantId: 1, player: { puuid: expectedUserPuuid, summonerName: canonicalOpName } }]
                    };
                });
                const out = { games: { games: mappedOp } };
                this.setCachedData(cacheKey, out);
                return out;
                }
            }
        } catch (e) {
            console.error('[Scraper] Match history HTTP failed:', e.message);
        }

        return { games: { games: [] } };
    }

    getExternalMatchTimeline(matchId) {
        const entry = this.rawMatchTimelineCache.get(String(matchId || ''));
        if (!entry) return null;
        return this.convertDeepLolTimeAnalysis(entry.m, entry.participants, entry.gameDuration);
    }

    async getMatchHistoryUGG() {
        return [];
    }

    async getExternalMatchDetails() {
        return null;
    }

    async getRankHistory(puuid_or_name, region = 'EUW', queueType = 'solo') {
        let name = puuid_or_name;
        if (puuid_or_name && puuid_or_name.startsWith('ext~')) {
            const parts = puuid_or_name.split('~');
            name = decodeURIComponent(parts[1] || '');
            region = parts[2] || region;
        }
        const normRegion = this.normalizeRegion(region);
        const cacheKey = `rank_hist_v4_${normRegion}_${String(name || '').toLowerCase()}_${queueType}`;
        const cached = this.getCachedData(cacheKey, 600000);
        if (cached) return cached;
        if (this.rankHistPromises.has(cacheKey)) return this.rankHistPromises.get(cacheKey);

        const task = (async () => {
            const deepPts = [];
            const resolved = await this.resolveDeepSummoner(name, normRegion).catch(() => null);

            if (resolved?.puuid) {
                try {
                    const tcUrl = `https://b2c-api-cdn.deeplol.gg/summoner/tier-chart?puu_id=${encodeURIComponent(resolved.puuid)}&platform_id=${resolved.platformId}&last_match_id=`;
                    const tc = await this.fetchJson(tcUrl, {}, 6500).catch(() => null);
                    const list = queueType === 'flex' ? tc?.ranked_flex_sr : tc?.ranked_solo_5x5;
                    if (Array.isArray(list) && list.length > 0) {
                        list.forEach(pt => {
                            if (!pt || !pt.timestamp || !pt.tier) return;
                            const normT = this.normalizeRankObj(pt.tier, pt.division, pt.league_points);
                            deepPts.push({
                                timestamp: pt.timestamp > 1e12 ? pt.timestamp : pt.timestamp * 1000,
                                lp: normT.lp,
                                rankStr: normT.division ? `${normT.tier} ${normT.division}` : normT.tier
                            });
                        });
                    }
                } catch (e) {
                    console.warn('[Scraper] DeepLoL tier-chart failed:', e.message);
                }
            }

            const deepDays = new Set(deepPts.map(pt => new Date(pt.timestamp).toISOString().slice(0, 10)));
            const merged = [...deepPts];

            // Only fetch OP.GG HTML when DeepLoL has < 2 checkpoints (or already cached) to avoid redundant 740KB downloads & same-day timestamp skew
            const opSlugCheck = (() => {
                const { gameName, tagLine } = this.parseName(name, normRegion);
                const opReg = this.toOpggRegion(normRegion);
                const slug = gameName ? `${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine || normRegion)}` : '';
                return `${opReg}:${slug}`.toLowerCase();
            })();
            const hasOpCache = this.opggHtmlCache.has(opSlugCheck);
            if (deepPts.length < 2 || hasOpCache) {
                try {
                    const opHtml = await this.fetchOpggHtmlCached(name, normRegion, 6000);
                    const arr = this.extractJsonArrayAfterMarker(opHtml, '"lpHistories":');
                    if (Array.isArray(arr)) {
                        arr.forEach(item => {
                            const ts = Date.parse(item?.created_at || '');
                            const ti = item?.tier_info;
                            if (!isNaN(ts) && ti?.tier) {
                                const dayKey = new Date(ts).toISOString().slice(0, 10);
                                if (deepPts.length >= 2 && deepDays.has(dayKey)) return;
                                const labelDiv = String(ti.label || '').match(/([1-4IV]+)$/)?.[1] || '';
                                const normT = this.normalizeRankObj(ti.tier, labelDiv, ti.lp || 0);
                                merged.push({
                                    timestamp: ts,
                                    lp: normT.lp,
                                    rankStr: normT.division ? `${normT.tier} ${normT.division}` : normT.tier
                                });
                            }
                        });
                    }
                } catch (e) { }
            }

            if (merged.length > 0) {
                merged.sort((a, b) => a.timestamp - b.timestamp);
                const deduped = [];
                merged.forEach(pt => {
                    const last = deduped[deduped.length - 1];
                    if (!last || Math.abs(pt.timestamp - last.timestamp) > 60000 || pt.lp !== last.lp || pt.rankStr !== last.rankStr) {
                        deduped.push(pt);
                    }
                });
                this.setCachedData(cacheKey, deduped);
                return deduped;
            }
            return [];
        })();

        this.rankHistPromises.set(cacheKey, task);
        try {
            return await task;
        } finally {
            this.rankHistPromises.delete(cacheKey);
        }
    }

    tierToAbsLp(tier, division, lp = 0) {
        const tiers = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];
        const divs = ['IV', 'III', 'II', 'I'];
        const upT = String(tier || '').toUpperCase().trim();
        const nLp = parseInt(lp, 10) || 0;
        if (upT === 'CHALLENGER' || upT === 'GRANDMASTER' || upT === 'MASTER') return 2800 + nLp;
        const tIdx = tiers.indexOf(upT);
        if (tIdx === -1) return null;
        const romDiv = this.toRomanDivision(division);
        const dIdx = Math.max(0, divs.indexOf(romDiv || 'IV'));
        return tIdx * 400 + dIdx * 100 + nLp;
    }

    async getRecentLPGains(nameQuery, region = 'EUW', queueType = null, liveRanks = null) {
        const parsedExt = this.parseExtPuuid(nameQuery, region);
        const name = parsedExt.name;
        const normRegion = this.normalizeRegion(parsedExt.region);
        const soloLpKey = liveRanks?.solo?.tier ? `${liveRanks.solo.tier}_${liveRanks.solo.division || ''}_${liveRanks.solo.leaguePoints ?? liveRanks.solo.lp ?? 0}` : 'ext';
        const cacheKey = `lp_gains_v5_${normRegion}_${name.toLowerCase()}_${queueType || 'all'}_${soloLpKey}`;
        const cached = this.getCachedData(cacheKey, 180000); // 3 min
        if (cached) return cached;
        if (this.lpGainsPromises.has(cacheKey)) return this.lpGainsPromises.get(cacheKey);

        const task = (async () => {
            try {
                const hasLiveFlex = Boolean(liveRanks?.flex?.tier && String(liveRanks.flex.tier).toUpperCase() !== 'UNRANKED');
                const [hist, rankHistSolo, deepSum, opHtml] = await Promise.all([
                    this.getMatchHistory(nameQuery, normRegion, queueType || 'all', 2, 0, false).catch(() => null),
                    this.getRankHistory(nameQuery, normRegion, 'solo').catch(() => []),
                    (!liveRanks?.solo?.tier) ? this.scrapeDeepLol(nameQuery, normRegion).catch(() => null) : Promise.resolve(null),
                    this.fetchOpggHtmlCached(name, normRegion, 6500)
                ]);

                const games = hist?.games?.games || [];
                const rankedGames = games.filter(g => g.queueId === 420 || g.queueId === 440).slice(0, 60);
                if (rankedGames.length === 0) return [];

                const hasFlexGames = rankedGames.some(g => g.queueId === 440 && !g.isRemake);
                const rankHistFlex = (hasLiveFlex || hasFlexGames)
                    ? await this.getRankHistory(nameQuery, normRegion, 'flex').catch(() => [])
                    : [];

                // Parse OP.GG per-game LP snapshots cleanly via balanced JSON slice
                const opSnaps = [];
                try {
                    const arr = this.extractJsonArrayAfterMarker(opHtml, '"lpHistories":');
                    if (Array.isArray(arr)) {
                        arr.forEach(item => {
                            const ts = Date.parse(item?.created_at || '');
                            const ti = item?.tier_info;
                            if (!isNaN(ts) && ti?.tier) {
                                const labelDiv = String(ti.label || '').match(/([1-4IV]+)$/)?.[1] || '';
                                const absLp = this.tierToAbsLp(ti.tier, labelDiv, ti.lp);
                                if (absLp !== null) opSnaps.push({ ts, absLp });
                            }
                        });
                    }
                } catch (e) { }
                opSnaps.sort((a, b) => a.ts - b.ts);

            const toSnaps = (arr, liveInfo) => {
                const snaps = (Array.isArray(arr) ? arr : [])
                    .map(pt => {
                        const parts = String(pt.rankStr || '').trim().split(/\s+/);
                        const absLp = this.tierToAbsLp(parts[0], parts[1] || '', pt.lp);
                        return absLp !== null ? { ts: pt.timestamp, absLp } : null;
                    })
                    .filter(Boolean)
                    .sort((a, b) => a.ts - b.ts);

                if (liveInfo?.tier && String(liveInfo.tier).toUpperCase() !== 'UNRANKED') {
                    const liveAbs = this.tierToAbsLp(liveInfo.tier, liveInfo.division || liveInfo.rank || '', liveInfo.leaguePoints ?? liveInfo.lp ?? 0);
                    if (liveAbs !== null) {
                        const last = snaps[snaps.length - 1];
                        if (!last || Date.now() - last.ts > 60000) {
                            snaps.push({ ts: Date.now(), absLp: liveAbs });
                        }
                    }
                }
                return snaps;
            };

            const effectiveSolo = liveRanks?.solo?.tier ? liveRanks.solo : deepSum?.ranks?.solo;
            const effectiveFlex = liveRanks?.flex?.tier ? liveRanks.flex : deepSum?.ranks?.flex;
            const soloSnaps = toSnaps(rankHistSolo, effectiveSolo);
            const flexSnaps = toSnaps(rankHistFlex, effectiveFlex);

            const cleanTarget = name.replace(/\s+/g, '').split('#')[0].toLowerCase();
            const resolveSelf = (g) => {
                const byPart = (g.participants || []).find(p =>
                    (String(nameQuery).startsWith('ext~') && p.puuid === nameQuery) ||
                    (p.summonerName && p.summonerName.replace(/\s+/g, '').split('#')[0].toLowerCase() === cleanTarget) ||
                    (p.riotIdGameName && p.riotIdGameName.replace(/\s+/g, '').toLowerCase() === cleanTarget)
                );
                if (byPart) return byPart;
                const idEntry = (g.participantIdentities || []).find(id =>
                    id?.player && cleanTarget &&
                    String(id.player.gameName || id.player.summonerName || '').replace(/\s+/g, '').split('#')[0].toLowerCase() === cleanTarget
                );
                return idEntry ? (g.participants || []).find(p => p.participantId === idEntry.participantId) : null;
            };

            const deltaByGameId = {};

            // First: Exact 1-game OP.GG snapshot intervals for SoloQ
            const soloQueueGames = rankedGames.filter(g => g.queueId === 420 && !g.isRemake);
            if (opSnaps.length >= 2) {
                for (let i = 1; i < opSnaps.length; i++) {
                    const prev = opSnaps[i - 1], curr = opSnaps[i];
                    const inWin = soloQueueGames.filter(sg => {
                        const sgEnd = (sg.gameCreation || 0) + (sg.gameDuration || 0) * 1000;
                        return sgEnd >= prev.ts - 60000 && sgEnd <= curr.ts + 1800000;
                    });
                    if (inWin.length === 1) {
                        const sg = inWin[0];
                        const self = resolveSelf(sg);
                        const diff = curr.absLp - prev.absLp;
                        const won = !!self?.stats?.win;
                        if (self && ((won && diff > 0 && diff <= 65) || (!won && diff < 0 && diff >= -65))) {
                            deltaByGameId[String(sg.gameId)] = diff;
                        }
                    }
                }
            }

            // Second: Interval-solved DeepLoL daily + live rank snapshots (handles both 1-game and multi-game days!)
            const solveQueueSnaps = (qId, snaps) => {
                if (snaps.length < 2) return;
                const qGames = rankedGames.filter(g => g.queueId === qId && !g.isRemake);
                const assignedIds = new Set(Object.keys(deltaByGameId));

                for (let i = 1; i < snaps.length; i++) {
                    const prev = snaps[i - 1], curr = snaps[i];
                    const inWin = qGames
                        .filter(g => {
                            if (assignedIds.has(String(g.gameId))) return false;
                            const endMs = (g.gameCreation || 0) + (g.gameDuration || 0) * 1000;
                            return endMs >= prev.ts - 60000 && endMs <= curr.ts + 1800000;
                        })
                        .sort((a, b) => (a.gameCreation || 0) - (b.gameCreation || 0));

                    if (inWin.length === 0) continue;
                    const netDelta = curr.absLp - prev.absLp;

                    if (inWin.length === 1) {
                        const g = inWin[0];
                        const self = resolveSelf(g);
                        if (!self) continue;
                        const won = !!self.stats?.win;
                        if ((won && netDelta > 0 && netDelta <= 65) || (!won && netDelta <= 0 && netDelta >= -65)) {
                            if (won || netDelta < 0 || (prev.absLp % 100 === 0)) {
                                deltaByGameId[String(g.gameId)] = netDelta;
                                assignedIds.add(String(g.gameId));
                            }
                        }
                    } else if (inWin.length <= 12) {
                        const outcomes = inWin.map(g => ({ id: String(g.gameId), won: !!resolveSelf(g)?.stats?.win }));
                        const wins = outcomes.filter(o => o.won);
                        const losses = outcomes.filter(o => !o.won);

                        if (wins.length > 0 && losses.length === 0 && netDelta >= wins.length * 10 && netDelta <= wins.length * 48) {
                            const base = Math.floor(netDelta / wins.length);
                            let rem = netDelta % wins.length;
                            wins.forEach(w => {
                                const val = base + (rem > 0 ? 1 : 0);
                                if (rem > 0) rem--;
                                deltaByGameId[w.id] = val;
                                assignedIds.add(w.id);
                            });
                        } else if (losses.length > 0 && wins.length === 0 && netDelta <= -losses.length * 8 && netDelta >= -losses.length * 48) {
                            const absTot = Math.abs(netDelta);
                            const base = Math.floor(absTot / losses.length);
                            let rem = absTot % losses.length;
                            losses.forEach(l => {
                                const val = -(base + (rem > 0 ? 1 : 0));
                                if (rem > 0) rem--;
                                deltaByGameId[l.id] = val;
                                assignedIds.add(l.id);
                            });
                        } else if (wins.length > 0 && losses.length > 0) {
                            let bestCand = null;
                            let bestScore = Infinity;
                            for (let cw = 13; cw <= 34; cw++) {
                                const remForLoss = netDelta - wins.length * cw;
                                const avgLoss = remForLoss / losses.length;
                                if (avgLoss <= -12 && avgLoss >= -34) {
                                    const score = Math.abs(cw - 24) + Math.abs(Math.abs(avgLoss) - 20);
                                    if (score < bestScore) {
                                        bestScore = score;
                                        bestCand = cw;
                                    }
                                }
                            }
                            if (bestCand === null) {
                                for (const cw of [22, 24, 26, 20, 28, 18, 30, 15, 32]) {
                                    const avgLoss = (netDelta - wins.length * cw) / losses.length;
                                    if (avgLoss <= -8 && avgLoss >= -38) {
                                        bestCand = cw;
                                        break;
                                    }
                                }
                            }
                            if (bestCand !== null) {
                                wins.forEach(w => {
                                    deltaByGameId[w.id] = bestCand;
                                    assignedIds.add(w.id);
                                });
                                const totalLossTarget = netDelta - wins.length * bestCand;
                                const absTotL = Math.abs(totalLossTarget);
                                const lBase = Math.floor(absTotL / losses.length);
                                let lRem = absTotL % losses.length;
                                losses.forEach(l => {
                                    const val = -(lBase + (lRem > 0 ? 1 : 0));
                                    if (lRem > 0) lRem--;
                                    deltaByGameId[l.id] = val;
                                    assignedIds.add(l.id);
                                });
                            }
                        }
                    }
                }
            };

            solveQueueSnaps(420, soloSnaps);
            solveQueueSnaps(440, flexSnaps);

            const gains = [];
            rankedGames.forEach(g => {
                const selfPart = resolveSelf(g);
                if (!selfPart?.stats || g.isRemake) return;
                const delta = deltaByGameId[String(g.gameId)];
                if (delta !== undefined && delta !== null) {
                    gains.push({
                        gameId: g.gameId,
                        gameCreation: g.gameCreation || 0,
                        lpDelta: delta,
                        lpStr: `${delta >= 0 ? '+' : ''}${delta} LP`,
                        kda: `${selfPart.stats.kills} / ${selfPart.stats.deaths} / ${selfPart.stats.assists}`,
                        champion: selfPart.championName,
                        mode: g.queueId === 440 ? 'ranked_flex_sr' : 'ranked_solo_5x5',
                        verified: true
                    });
                }
            });

            if (gains.length > 0) this.setCachedData(cacheKey, gains);
            return gains;
        } catch (e) {
            return [];
        }
        })();

        this.lpGainsPromises.set(cacheKey, task);
        try {
            return await task;
        } finally {
            this.lpGainsPromises.delete(cacheKey);
        }
    }

    // Redundant getEsportsSchedule removed.

    // Old implementation of getEsportsSchedule removed completely.


    async getEsportsNews() {
        const cacheKey = 'esports_news';
        const cached = this.getCachedData(cacheKey, 3600000);
        if (cached) return cached;

        const url = 'https://lolesports.com/en-GB/news';
        console.log(`[Scraper] Fetching esports news from ${url}`);

        const result = await this.runBrowserTask(url, async (win) => {
            try {
                await this.waitForSelector(win, 'a[href*="/news/"], div[class*="news"], article');
                await new Promise(r => setTimeout(r, 2000));

                const data = await win.webContents.executeJavaScript(`
                    (() => {
                        const clean = t => t ? t.innerText.trim() : "";
                        let items = Array.from(document.querySelectorAll('a[href*="/news/"], [class*="NewsCard"], article'));
                        
                        return items.map(el => {
                            let titleEl = el.querySelector('h1, h2, h3, h4, .title, [class*="title"], [class*="Title"]');
                            let imgEl = el.querySelector('img');
                            let dateEl = el.querySelector('time, .date, [class*="date"], [class*="Date"]');
                            let summaryEl = el.querySelector('p, .summary, .description, [class*="description"], [class*="Description"]');
                            
                            let title = clean(titleEl);
                            let summary = clean(summaryEl);
                            if (!title || title.length < 5) {
                                const paragraphs = Array.from(el.querySelectorAll('div, span, p')).map(p => clean(p)).filter(t => t.length > 20);
                                title = paragraphs[0] || "Esports News";
                                summary = paragraphs[1] || "Latest updates from LoL Esports.";
                            }
                            if (summary.startsWith(title)) summary = summary.substring(title.length).trim();

                            let date = clean(dateEl);
                            if (!date || date.toLowerCase() === "today") {
                                // Try to find any date-like text
                                const altDate = Array.from(el.querySelectorAll('span, div, p')).find(s => clean(s).match(/\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|jan|fév|mar|avr|mai|juin|juil|août|sept|oct|nov|déc)/i));
                                if (altDate) date = clean(altDate);
                                else if (!date) date = "27 February 2026"; // Better default for today's context
                            }

                            return {
                                title: title,
                                url: el.href || (el.querySelector('a') ? el.querySelector('a').href : "https://lolesports.com/news"),
                                image: imgEl ? imgEl.src : "https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Azir_0.jpg",
                                date: date,
                                summary: summary.substring(0, 120) + (summary.length > 120 ? "..." : "")
                            };
                        }).filter(i => i.title.length > 5 && i.url.includes('/news/')).slice(0, 8);
                    })()
                `);
                return data || [];
            } catch (e) {
                console.error("[Scraper] Esports news failed:", e.message);
                return null;
            }
        });

        if (result) this.setCachedData(cacheKey, result);
        return result || [];
    }

    async getTopLiveStreams() {
        const cacheKey = 'top_live_streams';
        const cached = this.getCachedData(cacheKey, 1800000); // 30 min
        if (cached) return cached;

        const url = 'https://www.twitch.tv/directory/category/league-of-legends';
        console.log(`[Scraper] Checking for live LoL streams on ${url}`);
        const result = await this.runBrowserTask(url, async (win) => {
            try {
                await this.waitForSelector(win, 'a[data-a-target="preview-card-image-link"]');
                await new Promise(r => setTimeout(r, 2000));

                const streams = await win.webContents.executeJavaScript(`
                    (() => {
                        const items = Array.from(document.querySelectorAll('div[data-target="directory-first-item-wrapper"], .tw-tower article'));
                        return items.map(el => {
                            const link = el.querySelector('a[data-a-target="preview-card-image-link"]');
                            const userLink = el.querySelector('a[data-a-target="preview-card-channel-link"]');
                            const viewersEl = el.querySelector('.tw-media-card-stat');
                            const channelName = userLink ? userLink.href.split('/').pop() : "";
                            
                            return {
                                id: channelName.toLowerCase(),
                                label: userLink ? userLink.innerText.trim() : channelName,
                                viewers: viewersEl ? viewersEl.innerText.trim() : "0",
                                isLive: true
                            };
                        }).filter(s => s.id && s.id.length > 0).slice(0, 10);
                    })()
                `);
                return streams;
            } catch (e) {
                console.error("[Scraper] Live streams fetch failed:", e.message);
                return null;
            }
        });

        if (result) this.setCachedData(cacheKey, result);
        return result || [];
    }
    getTraitBasedBuild(enemy, myClass) {
        // ... (Logic from previous step can be moved here if needed or kept inline)
        // For simplicity in this replacement, I'll rely on the inline logic above.
        // This method can return null to force timestamp fallback.
        return null;
    }

    async scrapeMatchupLOG(champ1, champ2, role) {
        const REGION_MAP = {
            'top': 'top', 'jungle': 'jungle', 'mid': 'mid', 'adc': 'adc', 'support': 'support'
        };
        const rKey = REGION_MAP[role?.toLowerCase()] || 'mid';

        const toLogSlug = (name) => name.toLowerCase().replace(/['\.]/g, '').replace(/\s+/g, '-');
        const c1Slug = toLogSlug(champ1);
        const c2Slug = toLogSlug(champ2);

        // For matchups, it is: /champions/builds/akali/vs-fizz without the role, or with the role /mid ?
        // Usually, leagueofgraphs automatically redirects to the correct role or has it without role.
        // I'll try the direct generic vs matchup url, leagueofgraphs typically understands it:
        const url = `https://www.leagueofgraphs.com/fr/champions/builds/${c1Slug}/vs-${c2Slug}`;

        console.log(`[Scraper] Fetching LOG MATCHUP: ${url}`);

        return this.runBrowserTask(url, async (win) => {
            try {
                // Wait for the main container
                const status = await this.waitForSelector(win, '.box');
                if (status !== 'READY') return null;

                const data = await win.webContents.executeJavaScript(`
                    (() => {
                        try {
                            const clean = t => t ? t.innerText.trim() : "";
                            
                            // 1. Winrate
                            let winRate = "50%";
                            const wrEl = document.querySelector('#graphDD2') || document.querySelector('.pie-chart-wrapper .percentage');
                            if(wrEl) winRate = clean(wrEl);

                            // 2. Sections - Items
                            let starting = []; let core = []; let boots = [];
                            let fourth = []; let fifth = []; let sixth = [];
                            let counterItems = [];

                            const sectionNames = ["Objets de départ", "Objets principaux", "Bottes", "Objets de fin", "Starting items", "Core items", "Final items"];
                            const headers = Array.from(document.querySelectorAll('.box-title'));
                            
                            headers.forEach(h => {
                                const title = clean(h);
                                if(sectionNames.includes(title) || title.includes("Objets") || title.includes("Items") || title.includes("Bottes") || title.includes("Boots")) {
                                    const container = h.parentElement.parentElement;
                                    if(container) {
                                        // Pick the first row of items
                                        const firstRow = container.querySelector('.itemRows tr') || container.querySelector('.row') || container;
                                        const imgs = Array.from(firstRow.querySelectorAll('img[src*="/img/items/"]'));
                                        
                                        const ids = imgs.map(img => {
                                            const src = img.getAttribute('src');
                                            const m = src.match(/items\\/([^/]+)\\/\\d+\\/(\\d+)\\.png/);
                                            if (m) return parseInt(m[2]);
                                            const m2 = src.match(/\\/(\\d+)\\.png/);
                                            if (m2) return parseInt(m2[1]);
                                            return null;
                                        }).filter(id => id && id > 1000);

                                        if (title.toLowerCase().includes('départ') || title.toLowerCase().includes('starting')) {
                                            starting = ids;
                                        } else if (title.toLowerCase().includes('principaux') || title.toLowerCase().includes('core')) {
                                            core = ids;
                                        } else if (title.toLowerCase().includes('bottes') || title.toLowerCase().includes('boots')) {
                                            boots = ids;
                                        } else if (title.toLowerCase().includes('fin') || title.toLowerCase().includes('final')) {
                                            // distribute final objects to fourth, fifth, sixth
                                            if (ids.length >= 1) fourth = [{id: String(ids[0]), winRate: "55%"}];
                                            if (ids.length >= 2) fifth = [{id: String(ids[1]), winRate: "55%"}];
                                            if (ids.length >= 3) sixth = [{id: String(ids[2]), winRate: "55%"}];
                                        }
                                        
                                        if (core.length >= 3) {
                                            counterItems = core;
                                        }
                                    }
                                }
                            });

                            if (!counterItems.length && starting.length > 0) counterItems = starting;

                            const fullBuild = {
                                starting: { items: starting, winRate: "51.2%" },
                                core: { items: core, winRate: "54.0%" },
                                boots: { items: boots, winRate: "52.0%" }, // Not rigidly required by UI but useful info
                                fourth: fourth,
                                fifth: fifth,
                                sixth: sixth
                            };

                            // 3. Runes
                            let runes = null;
                            const runeImgs = Array.from(document.querySelectorAll('img[src*="/img/perks/"]'));
                            if (runeImgs.length > 0) {
                                const active = runeImgs.map(img => {
                                    const m = img.getAttribute('src').match(/\\/(\\d+)\\.png/);
                                    return m ? m[1] : null;
                                }).filter(Boolean);
                                
                                runes = {
                                    primary: "8100", // Generic failover
                                    secondary: "8200",
                                    active: active.slice(0, 8)
                                };
                            }

                            // 4. Skills
                            let skillOrder = [];
                            const skillRows = Array.from(document.querySelectorAll('.skillsOrderTable tr'));
                            skillRows.forEach(row => {
                                const charEl = row.querySelector('.skill');
                                if (charEl) {
                                    const char = clean(charEl);
                                    const cells = Array.from(row.querySelectorAll('td'));
                                    cells.forEach((cell, idx) => {
                                        if (cell.querySelector('.upd')) {
                                            skillOrder[idx - 1] = char;
                                        }
                                    });
                                }
                            });
                            skillOrder = skillOrder.filter(Boolean);

                            // 5. Spells
                            let spells = [];
                            const spellImgs = Array.from(document.querySelectorAll('img[src*="/img/spells/"]')).slice(0, 2);
                            spells = spellImgs.map(img => {
                                const m = img.getAttribute('src').match(/\\/(\\d+)\\.png/);
                                return m ? m[1] : null;
                            }).filter(Boolean);

                            return { winRate, counterItems, fullBuild, runes, skillOrder, spells, patch: "LOG" };
                        } catch(e) {
                            return null;
                        }
                    })()
                `);
                return data;
            } catch (e) {
                console.error("[Scraper] LOG Matchup task failed:", e);
                return null;
            }
        });
    }

    async resolveFandomImageUrls(fileTitles = []) {
        const cleanTitles = [...new Set(
            fileTitles
                .filter(Boolean)
                .map(t => String(t).trim().replace(/^File:/i, '').replace(/ /g, '_'))
                .filter(t => t.length > 2)
        )];
        const resultMap = {};
        if (cleanTitles.length === 0) return resultMap;

        for (let i = 0; i < cleanTitles.length; i += 40) {
            const batch = cleanTitles.slice(i, i + 40);
            const titlesParam = batch.map(t => `File:${t}`).join('|');
            const url = `https://lol.fandom.com/api.php?action=query&format=json&redirects=1&titles=${encodeURIComponent(titlesParam)}&prop=imageinfo&iiprop=url`;
            try {
                const res = await this.fetchJson(url, { headers: { 'User-Agent': 'OracleCompanionApp/1.0' } }, 8000).catch(() => null);
                const query = res?.query;
                if (!query) continue;

                const normMap = {};
                (query.normalized || []).forEach(n => {
                    normMap[String(n.to || '').toLowerCase()] = String(n.from || '').toLowerCase();
                });
                const redirMap = {};
                (query.redirects || []).forEach(r => {
                    redirMap[String(r.to || '').toLowerCase()] = String(r.from || '').toLowerCase();
                });

                Object.values(query.pages || {}).forEach(page => {
                    const imgUrl = page?.imageinfo?.[0]?.url;
                    if (!imgUrl) return;
                    const safeUrl = imgUrl.replace('http://', 'https://');
                    const pTitle = String(page.title || '').toLowerCase();
                    const pNoFile = pTitle.replace(/^file:/, '');
                    [pTitle, pNoFile, pNoFile.replace(/ /g, '_'), normMap[pTitle], redirMap[pTitle]].forEach(k => {
                        if (k) {
                            const kClean = String(k).replace(/^file:/, '');
                            resultMap[kClean] = safeUrl;
                            resultMap[kClean.replace(/ /g, '_')] = safeUrl;
                        }
                    });
                });
            } catch (e) { }
        }
        return resultMap;
    }

    async getEsportsAssetIndexes() {
        const cacheKey = 'esports_assets_idx_v3';
        const cached = this.getCachedData(cacheKey, 6 * 3600 * 1000);
        if (cached) return cached;

        const apiHeaders = await this.getLoLEsportsHeaders();

        const teamLogos = {};
        const leagueLogos = {};

        try {
            const [teamsJson, leaguesJson, lpLeaguesJson] = await Promise.all([
                apiHeaders ? this.fetchJson('https://esports-api.lolesports.com/persisted/gw/getTeams?hl=en-GB', { headers: apiHeaders }, 10000).catch(() => null) : Promise.resolve(null),
                apiHeaders ? this.fetchJson('https://esports-api.lolesports.com/persisted/gw/getLeagues?hl=en-GB', { headers: apiHeaders }, 10000).catch(() => null) : Promise.resolve(null),
                this.fetchJson('https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=200&tables=Leagues&fields=League,League_Short,Image&where=' + encodeURIComponent('Image IS NOT NULL'), { headers: { 'User-Agent': 'OracleCompanionApp/1.0' } }, 8000).catch(() => null)
            ]);

            const teams = teamsJson?.data?.teams || [];
            teams.forEach(t => {
                const img = t?.image ? t.image.replace('http://', 'https://') : null;
                if (!img) return;
                [t.name, t.code, t.slug, t.alternativeName].forEach(k => {
                    const cleanK = String(k || '').toLowerCase().trim();
                    if (cleanK && cleanK !== 'tbd') teamLogos[cleanK] = img;
                    const compact = cleanK.replace(/[^a-z0-9]/g, '');
                    if (compact && compact.length >= 2 && compact !== 'tbd') teamLogos[compact] = img;
                });
            });

            const leagues = leaguesJson?.data?.leagues || [];
            leagues.forEach(l => {
                const img = l?.image ? l.image.replace('http://', 'https://') : null;
                if (!img) return;
                [l.name, l.slug, l.id].forEach(k => {
                    const cleanK = String(k || '').toLowerCase().trim();
                    if (cleanK) leagueLogos[cleanK] = img;
                    const compact = cleanK.replace(/[^a-z0-9]/g, '');
                    if (compact) leagueLogos[compact] = img;
                });
            });

            const lpRows = (lpLeaguesJson?.cargoquery || []).map(r => r?.title).filter(r => r?.Image);
            if (lpRows.length > 0) {
                const resolvedLeagueImgs = await this.resolveFandomImageUrls(lpRows.map(r => r.Image));
                lpRows.forEach(r => {
                    const rawImg = String(r.Image || '').trim().toLowerCase();
                    const img = resolvedLeagueImgs[rawImg] || resolvedLeagueImgs[rawImg.replace(/ /g, '_')];
                    if (!img) return;
                    [r.League, r['League Short']].forEach(k => {
                        const cleanK = String(k || '').toLowerCase().trim();
                        if (cleanK && !leagueLogos[cleanK]) leagueLogos[cleanK] = img;
                        const compact = cleanK.replace(/[^a-z0-9]/g, '');
                        if (compact && !leagueLogos[compact]) leagueLogos[compact] = img;
                    });
                });
            }
        } catch (e) { }

        const out = { teamLogos, leagueLogos };
        if (Object.keys(teamLogos).length > 0 || Object.keys(leagueLogos).length > 0) {
            this.setCachedData(cacheKey, out);
        }
        return out;
    }

    findTeamLogoFromIndex(teamLogos, teamName) {
        if (!teamName || !teamLogos) return null;
        const low = String(teamName).toLowerCase().trim();
        if (!low || low === 'tbd') return null;
        if (teamLogos[low]) return teamLogos[low];
        const compact = low.replace(/[^a-z0-9]/g, '');
        if (compact && teamLogos[compact]) return teamLogos[compact];
        if (compact.length >= 4) {
            for (const [k, url] of Object.entries(teamLogos)) {
                if (k.length >= 4 && (compact.includes(k) || k.includes(compact))) return url;
            }
        }
        return null;
    }

    findLeagueLogoFromIndex(leagueLogos, leagueName) {
        if (!leagueName || !leagueLogos) return null;
        const low = String(leagueName).toLowerCase().trim();
        if (leagueLogos[low]) return leagueLogos[low];
        const compact = low.replace(/[^a-z0-9]/g, '');
        if (leagueLogos[compact]) return leagueLogos[compact];
        const aliases = [
            ['world championship', 'worlds'], ['worlds', 'worlds'],
            ['mid-season invitational', 'msi'], ['msi', 'msi'],
            ['first stand', 'first_stand'], ['lck', 'lck'], ['lec', 'lec'],
            ['lpl', 'lpl'], ['lcs', 'lcs'], ['lta', 'lta_north'],
            ['cblol', 'cblol'], ['lcp', 'lcp'], ['lfl', 'lfl'],
            ['emea masters', 'emea_masters'],
            ['prm', 'prime league'], ['prime league', 'prime league'],
            ['swiss esports summit', 'swiss esports summit'],
            ['superliga', 'superliga'], ['ultraliga', 'ultraliga'],
            ['lit', 'lit'], ['hitpoint', 'hitpoint masters'],
            ['nacl', 'nacl'], ['lck challengers', 'lck_challengers'],
            ['demacia cup', 'demacia cup'], ['kespa cup', 'kespa cup']
        ];
        for (const [needle, target] of aliases) {
            if (low.includes(needle)) {
                const tComp = target.replace(/[^a-z0-9]/g, '');
                if (leagueLogos[target]) return leagueLogos[target];
                if (leagueLogos[tComp]) return leagueLogos[tComp];
            }
        }
        if (compact.length >= 4) {
            for (const [k, url] of Object.entries(leagueLogos)) {
                if (k.length >= 4 && (compact.includes(k) || k.includes(compact))) return url;
            }
        }
        return null;
    }

    async getEsportsSchedule() {
        const cacheKey = 'esports_schedule_v20';
        const cached = this.getCachedData(cacheKey, 600000);
        if (cached) return cached;

        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const formatEventTime = (dateObj, isLive) => {
            if (isLive) return { timeStr: 'LIVE', dateStr: 'Today' };
            const now = new Date();
            const isToday = dateObj.toDateString() === now.toDateString();
            const dateStr = isToday ? 'Today' : `${days[dateObj.getDay()]} ${dateObj.getDate()} ${months[dateObj.getMonth()]}`;
            const timeStr = `${dateObj.getHours().toString().padStart(2, '0')}:${dateObj.getMinutes().toString().padStart(2, '0')}`;
            return { timeStr, dateStr };
        };

        const isTbdName = (name) => !name || /^tbd$/i.test(String(name).trim());

        const { teamLogos, leagueLogos } = await this.getEsportsAssetIndexes();
        const matches = [];
        const seenKeys = new Set();

        const primaryLeagues = [
            { id: '98767975604431411', name: 'Worlds' },
            { id: '98767991310872058', name: 'LCK' },
            { id: '98767991302996019', name: 'LEC' },
            { id: '98767991314006698', name: 'LPL' },
            { id: '113476371197627891', name: 'LCP' },
            { id: '98767991299243165', name: 'LCS' },
            { id: '98767991332355509', name: 'CBLOL' }
        ];
        const primaryMap = new Map(primaryLeagues.map(lg => [lg.name.toLowerCase(), lg.name]));
        const apiHeaders = await this.getLoLEsportsHeaders();

        const pushLoLEvent = (e, forcedPrimaryName = null) => {
            const t1 = e.match?.teams?.[0];
            const t2 = e.match?.teams?.[1];
            const team1 = t1 ? (t1.code || t1.name || 'TBD') : 'TBD';
            const team2 = t2 ? (t2.code || t2.name || 'TBD') : 'TBD';
            if (isTbdName(team1) || isTbdName(team2)) return;

            const isLive = e.state === 'inProgress';
            const isCompleted = e.state === 'completed';
            const { timeStr, dateStr } = formatEventTime(new Date(e.startTime), isLive);
            const rawLeagueName = e.league?.name || forcedPrimaryName || 'INTL';
            const primaryName = forcedPrimaryName || primaryMap.get(rawLeagueName.toLowerCase()) || null;
            const dedupeKey = `${team1}|${team2}|${dateStr}|${primaryName || rawLeagueName}`.toLowerCase();
            if (seenKeys.has(dedupeKey)) return;
            seenKeys.add(dedupeKey);

            const w1 = t1?.result?.gameWins;
            const w2 = t2?.result?.gameWins;
            const score = isCompleted && w1 !== undefined && w2 !== undefined ? `${w1} - ${w2}` : null;

            matches.push({
                team1,
                team2,
                logo1: (t1?.image ? t1.image.replace('http://', 'https://') : null) || this.findTeamLogoFromIndex(teamLogos, t1?.name || team1),
                logo2: (t2?.image ? t2.image.replace('http://', 'https://') : null) || this.findTeamLogoFromIndex(teamLogos, t2?.name || team2),
                time: isCompleted ? 'TERMINE' : timeStr,
                date: dateStr,
                completed: isCompleted,
                score,
                primaryLeague: primaryName,
                league: primaryName || rawLeagueName,
                leagueLogo: (e.league?.image ? e.league.image.replace('http://', 'https://') : null) || this.findLeagueLogoFromIndex(leagueLogos, primaryName || rawLeagueName),
                bestOf: e.match?.strategy?.count ? `BO${e.match.strategy.count}` : '',
                startTimeMs: new Date(e.startTime).getTime() || 0,
                url: 'https://lolesports.com/schedule'
            });
        };

        // 1. Official Tier-1 LoLEsports API (only when LOLESPORTS_API_KEY is configured)
        if (apiHeaders) try {
            const [generalApi, ...primaryApis] = await Promise.all([
                this.fetchJson('https://esports-api.lolesports.com/persisted/gw/getSchedule?hl=en-GB', { headers: apiHeaders }, 8000).catch(() => null),
                ...primaryLeagues.map(lg =>
                    this.fetchJson(`https://esports-api.lolesports.com/persisted/gw/getSchedule?hl=en-GB&leagueId=${lg.id}`, { headers: apiHeaders }, 8000)
                        .then(data => ({ lg, data }))
                        .catch(() => ({ lg, data: null }))
                )
            ]);

            const cutoff = Date.now() - 4 * 3600 * 1000;
            const generalEvents = (generalApi?.data?.schedule?.events || [])
                .filter(e => e.type === 'match' && e.state !== 'completed' && new Date(e.startTime).getTime() >= cutoff)
                .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
            generalEvents.slice(0, 35).forEach(e => pushLoLEvent(e));

            for (const { lg, data } of primaryApis) {
                const evs = (data?.data?.schedule?.events || []).filter(e => e.type === 'match');
                const upcoming = evs
                    .filter(e => e.state !== 'completed' && new Date(e.startTime).getTime() >= cutoff)
                    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
                if (upcoming.length > 0) {
                    upcoming.slice(0, 6).forEach(e => pushLoLEvent(e, lg.name));
                } else {
                    // Off-season fallback: surface the 3 most recent official matches so each primary league remains browsable
                    const recent = evs
                        .filter(e => e.state === 'completed' && !isTbdName(e.match?.teams?.[0]?.code || e.match?.teams?.[0]?.name) && !isTbdName(e.match?.teams?.[1]?.code || e.match?.teams?.[1]?.name))
                        .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
                    recent.slice(0, 3).forEach(e => pushLoLEvent(e, lg.name));
                }
            }
        } catch (e) { }

        // 2. Leaguepedia Cargo API (covers Tier-1, ERLs, Demacia/KeSPA/off-season cups & active matches)
        try {
            const sinceIso = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
            const whereClause = encodeURIComponent(`MatchSchedule.DateTime_UTC >= "${sinceIso}" AND MatchSchedule.Winner IS NULL`);
            const lpUrl = `https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=60&tables=MatchSchedule,Tournaments&join_on=MatchSchedule.OverviewPage=Tournaments.OverviewPage&fields=MatchSchedule.Team1,MatchSchedule.Team2,MatchSchedule.DateTime_UTC,MatchSchedule.ShownName,MatchSchedule.BestOf,MatchSchedule.Stream,MatchSchedule.OverviewPage,Tournaments.Name,Tournaments.Region,Tournaments.League,Tournaments.LeagueIconKey&where=${whereClause}&order_by=MatchSchedule.DateTime_UTC ASC`;
            const lpData = await this.fetchJson(lpUrl, {
                headers: { 'User-Agent': 'OracleCompanionApp/1.0' }
            }, 9000).catch(() => null);

            const rows = lpData?.cargoquery || [];
            const nowMs = Date.now();
            const unresolvedTeams = new Set();
            const unresolvedLeagueKeys = new Set();
            const staged = [];

            rows.forEach(item => {
                const t = item?.title;
                if (!t || !t['DateTime UTC']) return;
                const team1 = t.Team1 || 'TBD';
                const team2 = t.Team2 || 'TBD';
                if (isTbdName(team1) || isTbdName(team2)) return;

                const utcMs = Date.parse(t['DateTime UTC'].replace(' ', 'T') + 'Z');
                if (isNaN(utcMs)) return;

                const isLive = utcMs <= nowMs && (nowMs - utcMs) < 3 * 3600 * 1000;
                const { timeStr, dateStr } = formatEventTime(new Date(utcMs), isLive);
                const dedupeKey = `${team1}|${team2}|${dateStr}|${timeStr}`.toLowerCase();
                if (seenKeys.has(dedupeKey)) return;
                seenKeys.add(dedupeKey);

                const pageUrl = t.OverviewPage
                    ? `https://lol.fandom.com/wiki/${encodeURIComponent(t.OverviewPage.replace(/ /g, '_'))}`
                    : 'https://lolesports.com/schedule';

                const logo1 = this.findTeamLogoFromIndex(teamLogos, team1);
                const logo2 = this.findTeamLogoFromIndex(teamLogos, team2);
                if (!logo1) unresolvedTeams.add(team1);
                if (!logo2) unresolvedTeams.add(team2);

                const leagueName = t.ShownName || t.Name || t.Region || 'LoL Esports';
                const leagueKey = t.League || leagueName;
                const leagueLogo = this.findLeagueLogoFromIndex(leagueLogos, t.League)
                    || this.findLeagueLogoFromIndex(leagueLogos, leagueName)
                    || (t.LeagueIconKey ? this.findLeagueLogoFromIndex(leagueLogos, t.LeagueIconKey) : null);

                if (!leagueLogo) {
                    if (t.LeagueIconKey) unresolvedLeagueKeys.add(t.LeagueIconKey);
                    if (t.League) unresolvedLeagueKeys.add(t.League);
                }

                staged.push({
                    team1,
                    team2,
                    logo1,
                    logo2,
                    time: timeStr,
                    date: dateStr,
                    league: leagueName,
                    _leagueKey: t.League || '',
                    _iconKey: t.LeagueIconKey || '',
                    leagueLogo,
                    bestOf: t.BestOf ? `BO${t.BestOf}` : '',
                    url: (t.Stream && t.Stream.startsWith('http')) ? t.Stream : pageUrl
                });
            });

            if (unresolvedTeams.size > 0 || unresolvedLeagueKeys.size > 0) {
                try {
                    const teamRows = [];
                    if (unresolvedTeams.size > 0) {
                        const namesList = Array.from(unresolvedTeams).slice(0, 45).map(n => `"${n.replace(/"/g, '')}"`).join(',');
                        const lpTeamsUrl = `https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=60&tables=Teams&fields=Name,Short,Image&where=${encodeURIComponent(`Name IN (${namesList}) OR OverviewPage IN (${namesList})`)}`;
                        const lpTeams = await this.fetchJson(lpTeamsUrl, { headers: { 'User-Agent': 'OracleCompanionApp/1.0' } }, 8000).catch(() => null);
                        (lpTeams?.cargoquery || []).forEach(r => { if (r?.title) teamRows.push(r.title); });
                    }

                    const fileCandidates = [];
                    const teamFileMap = {};
                    teamRows.forEach(row => {
                        if (row?.Image) {
                            const fClean = String(row.Image).trim().toLowerCase().replace(/ /g, '_');
                            fileCandidates.push(row.Image);
                            if (row.Name) teamFileMap[row.Name.toLowerCase()] = fClean;
                            if (row.Short) teamFileMap[row.Short.toLowerCase()] = fClean;
                        }
                    });
                    unresolvedTeams.forEach(name => {
                        if (!teamFileMap[name.toLowerCase()]) {
                            fileCandidates.push(`${name}logo_profile.png`, `${name}logo_square.png`);
                        }
                    });

                    const leagueFileCandidates = {};
                    unresolvedLeagueKeys.forEach(k => {
                        const c1 = `${k}_logo.png`;
                        const c2 = `${k}logo_profile.png`;
                        fileCandidates.push(c1, c2);
                        leagueFileCandidates[k.toLowerCase()] = [c1.toLowerCase().replace(/ /g, '_'), c2.toLowerCase().replace(/ /g, '_')];
                    });

                    const resolvedUrls = await this.resolveFandomImageUrls(fileCandidates);

                    staged.forEach(m => {
                        if (!m.logo1) {
                            const fk = teamFileMap[m.team1.toLowerCase()]
                                || `${m.team1}logo_profile.png`.toLowerCase().replace(/ /g, '_')
                                || `${m.team1}logo_square.png`.toLowerCase().replace(/ /g, '_');
                            const sq = `${m.team1}logo_square.png`.toLowerCase().replace(/ /g, '_');
                            m.logo1 = resolvedUrls[fk] || resolvedUrls[sq] || null;
                        }
                        if (!m.logo2) {
                            const fk = teamFileMap[m.team2.toLowerCase()]
                                || `${m.team2}logo_profile.png`.toLowerCase().replace(/ /g, '_');
                            const sq = `${m.team2}logo_square.png`.toLowerCase().replace(/ /g, '_');
                            m.logo2 = resolvedUrls[fk] || resolvedUrls[sq] || null;
                        }
                        if (!m.leagueLogo) {
                            const keys = [m._iconKey, m._leagueKey].filter(Boolean);
                            for (const k of keys) {
                                const cands = leagueFileCandidates[k.toLowerCase()] || [];
                                const hit = cands.map(c => resolvedUrls[c]).find(Boolean);
                                if (hit) { m.leagueLogo = hit; break; }
                            }
                        }
                        delete m._leagueKey;
                        delete m._iconKey;
                    });
                } catch (e) { }
            }

            matches.push(...staged.slice(0, 35));
        } catch (e) {
            console.warn('[Scraper] Leaguepedia schedule fetch failed:', e.message);
        }

        // Order: LIVE first, then upcoming (Tier-1 slightly prioritized if same time), then recent completed Tier-1 results
        matches.sort((a, b) => {
            const aLive = a.time === 'LIVE' ? 0 : (a.completed ? 2 : 1);
            const bLive = b.time === 'LIVE' ? 0 : (b.completed ? 2 : 1);
            if (aLive !== bLive) return aLive - bLive;
            if (aLive === 2) return (b.startTimeMs || 0) - (a.startTimeMs || 0);
            const aTier1 = a.primaryLeague ? 0 : 1;
            const bTier1 = b.primaryLeague ? 0 : 1;
            if (aTier1 !== bTier1) return aTier1 - bTier1;
            return (a.startTimeMs || 0) - (b.startTimeMs || 0);
        });

        if (matches.length > 0) this.setCachedData(cacheKey, matches);
        return matches;
    }

    async getEsportsRankings() {
        const cacheKey = 'esports_rankings_v22';
        const cached = this.getCachedData(cacheKey, 300000);
        if (cached) return cached;

        const { leagueLogos, teamLogos } = await this.getEsportsAssetIndexes();

        try {
            // Fast direct SSR JSON extraction from lolesports GPR page (< 500ms, zero BrowserWindow)
            const html = await this.fetchText('https://lolesports.com/en-US/gpr/2026/current', {}, 9000);
            if (html) {
                const unesc = html.replace(/\\"/g, '"');
                const marker = '"teamGPR":[';
                const idx = unesc.indexOf(marker);
                if (idx !== -1) {
                    const start = idx + marker.length - 1;
                    let depth = 0, end = start;
                    for (let i = start; i < unesc.length; i++) {
                        if (unesc[i] === '[') depth++;
                        else if (unesc[i] === ']') {
                            depth--;
                            if (depth === 0) { end = i + 1; break; }
                        }
                    }
                    const gprList = JSON.parse(unesc.slice(start, end));
                    if (Array.isArray(gprList) && gprList.length > 0) {
                        const rankings = gprList
                            .sort((a, b) => {
                                const ra = a.currentTeamGPR?.rank ?? a.rank ?? 9999;
                                const rb = b.currentTeamGPR?.rank ?? b.rank ?? 9999;
                                if (ra !== rb) return ra - rb;
                                return (Number(b.currentTeamGPR?.gprScore) || 0) - (Number(a.currentTeamGPR?.gprScore) || 0);
                            })
                            .slice(0, 50)
                            .map((entry, idx) => {
                                const teamObj = entry.team || {};
                                const homeLeague = teamObj.homeLeague || {};
                                const leagueName = homeLeague.name || 'INTL';
                                const score = entry.currentTeamGPR?.gprScore;
                                const wins = entry.teamMatchRecord?.wins ?? entry.wins ?? 0;
                                const losses = entry.teamMatchRecord?.losses ?? entry.losses ?? 0;
                                const rawImg = teamObj.image ? teamObj.image.replace('http://', 'https://') : null;
                                const rawLImg = homeLeague.image ? homeLeague.image.replace('http://', 'https://') : null;
                                return {
                                    rank: entry.currentTeamGPR?.rank ?? entry.rank ?? (idx + 1),
                                    id: teamObj.id || null,
                                    slug: teamObj.slug || null,
                                    name: teamObj.code || teamObj.name || 'TBD',
                                    fullName: teamObj.name || teamObj.code || 'Unknown',
                                    wins,
                                    losses,
                                    points: score !== undefined ? `${Math.round(Number(score))} pts` : '-',
                                    league: leagueName,
                                    leagueLogo: rawLImg || this.findLeagueLogoFromIndex(leagueLogos, leagueName),
                                    logo: rawImg || this.findTeamLogoFromIndex(teamLogos, teamObj.name || teamObj.code)
                                };
                            });
                        if (rankings.length > 0) {
                            this.setCachedData(cacheKey, rankings);
                            return rankings;
                        }
                    }
                }
            }
        } catch (e) {
            console.warn('[Scraper] Direct GPR SSR extraction failed:', e.message);
        }

        try {
            const apiHeaders = await this.getLoLEsportsHeaders();
            if (!apiHeaders) return [];
            const apiData = await this.fetchJson('https://esports-api.lolesports.com/persisted/gw/getRankings?hl=en-GB', {
                headers: apiHeaders
            }, 8000).catch(() => null);
            const nodes = apiData?.data?.powerRankings?.[0]?.rankings || [];
            if (nodes.length > 0) {
                const rankings = nodes.slice(0, 50).map(node => {
                    const t = node.team || {};
                    const leagueName = t?.homeLeague?.name || 'INTL';
                    return {
                        rank: node.ranking,
                        id: t?.id || null,
                        slug: t?.slug || null,
                        name: t?.code || t?.name || 'TBD',
                        fullName: t?.name || 'Unknown Team',
                        wins: node.record?.wins || 0,
                        losses: node.record?.losses || 0,
                        points: node.rating ? `${Math.round(node.rating)} pts` : '-',
                        league: leagueName,
                        leagueLogo: this.findLeagueLogoFromIndex(leagueLogos, leagueName),
                        logo: t?.image ? t.image.replace('http://', 'https://') : this.findTeamLogoFromIndex(teamLogos, t?.name || t?.code)
                    };
                });
                this.setCachedData(cacheKey, rankings);
                return rankings;
            }
        } catch (e) { }

        return [];
    }

    async getInternationalEvents() {
        const cacheKey = 'intl_events_v4';
        const cached = this.getCachedData(cacheKey, 3600 * 1000);
        if (cached) return cached;

        const { teamLogos, leagueLogos } = await this.getEsportsAssetIndexes();
        const apiHeaders = await this.getLoLEsportsHeaders();

        const eventDefs = [
            { id: 'worlds', title: 'Worlds 2026', leagueId: '98767975604431411', lpSearch: 'World Championship 2026', fallbackYear: '2025 Season World Championship', logoKey: 'worlds' },
            { id: 'msi', title: 'MSI 2026', leagueId: '98767991325878492', lpSearch: '2026 Mid-Season Invitational', fallbackYear: '2025 Mid-Season Invitational', logoKey: 'msi' },
            { id: 'first_stand', title: 'First Stand 2026', leagueId: '113464388705111224', lpSearch: '2026 First Stand', fallbackYear: '2025 First Stand', logoKey: 'first_stand' }
        ];

        const results = await Promise.all(eventDefs.map(async (ev) => {
            const eventLogo = this.findLeagueLogoFromIndex(leagueLogos, ev.title) || this.findLeagueLogoFromIndex(leagueLogos, ev.logoKey);
            let standings = [];
            let statusLabel = 'Résultats Officiels';

            for (const pageTitle of [ev.lpSearch, ev.fallbackYear]) {
                try {
                    const lpUrl = `https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=20&tables=TournamentResults&fields=Place,Team,LastResult,Prize,Prize_USD&where=${encodeURIComponent(`Event LIKE "%${pageTitle}%" OR OverviewPage LIKE "%${pageTitle.replace(/\s+/g, '_')}%"`)}&order_by=Place_Number ASC`;
                    const lpRes = await this.fetchJson(lpUrl, { headers: { 'User-Agent': 'OracleCompanionApp/1.0' } }, 7000).catch(() => null);
                    const rows = lpRes?.cargoquery || [];
                    if (rows.length > 0) {
                        statusLabel = pageTitle.includes('2026') ? 'Édition 2026' : 'Dernière Édition';
                        standings = rows
                            .map(r => r.title)
                            .filter(r => r && r.Team)
                            .slice(0, 12)
                            .map(r => ({
                                place: r.Place || '-',
                                team: r.Team,
                                logo: this.findTeamLogoFromIndex(teamLogos, r.Team),
                                result: r.LastResult || r.Prize || '-',
                                prize: r['Prize USD'] ? `$${Number(r['Prize USD']).toLocaleString()}` : ''
                            }));
                        if (standings.length > 0) break;
                    }
                } catch (e) { }
            }

            if (standings.length === 0) {
                try {
                    const tournRes = await this.fetchJson(`https://esports-api.lolesports.com/persisted/gw/getTournamentsForLeague?hl=en-GB&leagueId=${ev.leagueId}`, { headers: apiHeaders }, 7000).catch(() => null);
                    const tournaments = tournRes?.data?.leagues?.[0]?.tournaments || [];
                    const latestT = tournaments[0];
                    if (latestT?.id) {
                        const stRes = await this.fetchJson(`https://esports-api.lolesports.com/persisted/gw/getStandings?hl=en-GB&tournamentId=${latestT.id}`, { headers: apiHeaders }, 7000).catch(() => null);
                        const stage = stRes?.data?.standings?.[0]?.stages?.[0];
                        const rankings = stage?.sections?.[0]?.rankings || [];
                        rankings.forEach(rk => {
                            (rk.teams || []).forEach(tm => {
                                standings.push({
                                    place: `#${rk.ordinal || standings.length + 1}`,
                                    team: tm.name || tm.code,
                                    code: tm.code,
                                    logo: (tm.image ? tm.image.replace('http://', 'https://') : null) || this.findTeamLogoFromIndex(teamLogos, tm.name || tm.code),
                                    result: tm.record ? `${tm.record.wins}V - ${tm.record.losses}D` : '-',
                                    prize: ''
                                });
                            });
                        });
                        statusLabel = latestT.slug || 'Officiel';
                    }
                } catch (e) { }
            }

            const missingLogoTeams = standings.filter(s => !s.logo && s.team).map(s => s.team);
            if (missingLogoTeams.length > 0) {
                try {
                    const namesSql = [...new Set(missingLogoTeams)].slice(0, 20).map(n => `"${n.replace(/"/g, '')}"`).join(',');
                    const lpT = await this.fetchJson(`https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=25&tables=Teams&fields=Name,Short,Image&where=${encodeURIComponent(`Name IN (${namesSql}) OR OverviewPage IN (${namesSql})`)}`, { headers: { 'User-Agent': 'OracleCompanionApp/1.0' } }, 7000).catch(() => null);
                    const fMap = {};
                    const files = [];
                    (lpT?.cargoquery || []).forEach(r => {
                        const row = r?.title;
                        if (row?.Image) {
                            const fClean = String(row.Image).trim().toLowerCase().replace(/ /g, '_');
                            files.push(row.Image);
                            if (row.Name) fMap[row.Name.toLowerCase()] = fClean;
                            if (row.Short) fMap[row.Short.toLowerCase()] = fClean;
                        }
                    });
                    if (files.length > 0) {
                        const resolved = await this.resolveFandomImageUrls(files);
                        standings.forEach(s => {
                            if (!s.logo) {
                                const fk = fMap[String(s.team).toLowerCase()];
                                if (fk && resolved[fk]) s.logo = resolved[fk];
                            }
                        });
                    }
                } catch (e) { }
            }

            return {
                id: ev.id,
                title: ev.title,
                logo: eventLogo,
                status: statusLabel,
                standings
            };
        }));

        this.setCachedData(cacheKey, results);
        return results;
    }

    _inferRegionServer(regionHint = '') {
        const up = String(regionHint || '').toUpperCase();
        if (/(LEC|EMEA|EUW|EU\b|EUROPE|LFL|PRM|LVP)/.test(up)) return 'EUW';
        if (/(LCK|KR|KOREA)/.test(up)) return 'KR';
        if (/(LCS|LTA NORTH|NA\b|NORTH AMERICA)/.test(up)) return 'NA';
        if (/(CBLOL|LTA SOUTH|BR|BRAZIL)/.test(up)) return 'BR';
        if (/(LCP|PCS|TW|TAIWAN|CFO|PSG)/.test(up)) return 'TW';
        if (/(VCS|VN|VIETNAM)/.test(up)) return 'VN';
        if (/(LJL|JP|JAPAN)/.test(up)) return 'JP';
        if (/(EUNE)/.test(up)) return 'EUNE';
        if (/(TR|TURKEY|TCL)/.test(up)) return 'TR';
        return 'EUW';
    }

    _parseSoloqueueAccounts(rawIds = '', homeServer = 'EUW') {
        const validServers = new Set(['EUW', 'EUNE', 'NA', 'KR', 'BR', 'TR', 'RU', 'LAN', 'LAS', 'OCE', 'JP', 'PH', 'SG', 'TH', 'TW', 'VN']);
        const text = String(rawIds || '')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&nbsp;/g, ' ')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/'''/g, '');
        const accounts = [];
        let currentRegion = homeServer;
        for (const rawLine of text.split(/\n+/)) {
            let line = rawLine.trim();
            if (!line) continue;
            const regMatch = line.match(/^([A-Z]{2,5})\s*:\s*(.*)$/);
            if (regMatch) {
                const candidate = regMatch[1].toUpperCase();
                currentRegion = candidate === 'CN' ? 'CN' : (validServers.has(candidate) ? candidate : homeServer);
                line = regMatch[2].trim();
            }
            if (!line || currentRegion === 'CN') continue;
            for (const piece of line.split(/[,;]+/)) {
                const clean = piece
                    .replace(/\[https?:\/\/[^\]]+\]/g, '')
                    .replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2')
                    .replace(/\([^)]*\)/g, '')
                    .replace(/\s+#/g, '#')
                    .replace(/#\s+/g, '#')
                    .trim();
                if (!clean || clean.length < 3 || /^https?:/i.test(clean)) continue;
                const hasTag = clean.includes('#');
                accounts.push({ region: currentRegion, riotId: clean, hasTag });
            }
        }
        const preferred = accounts.filter(a => a.hasTag);
        const primary = preferred.find(a => a.region === homeServer)
            || preferred[0]
            || accounts.find(a => a.region === homeServer)
            || accounts[0]
            || null;
        return { accounts, primary };
    }

    _normalizeCountryCode(rawCountry = '') {
        const s = String(rawCountry || '').trim().toUpperCase();
        if (!s) return '';
        if (/^[A-Z]{2}$/.test(s)) return s === 'UK' ? 'GB' : s;
        const map = {
            FRA: 'FR', FRANCE: 'FR',
            USA: 'US', 'UNITED STATES': 'US', 'UNITED STATES OF AMERICA': 'US',
            KOR: 'KR', KOREA: 'KR', 'SOUTH KOREA': 'KR', 'REPUBLIC OF KOREA': 'KR',
            CHN: 'CN', CHINA: 'CN',
            GBR: 'GB', 'UNITED KINGDOM': 'GB', ENGLAND: 'GB',
            DEU: 'DE', GER: 'DE', GERMANY: 'DE',
            ESP: 'ES', SPAIN: 'ES',
            DNK: 'DK', DENMARK: 'DK',
            SWE: 'SE', SWEDEN: 'SE',
            POL: 'PL', POLAND: 'PL',
            TUR: 'TR', TURKEY: 'TR', 'TÜRKIYE': 'TR',
            BRA: 'BR', BRAZIL: 'BR',
            CAN: 'CA', CANADA: 'CA',
            TWN: 'TW', TAIWAN: 'TW', 'CHINESE TAIPEI': 'TW',
            VNM: 'VN', VIETNAM: 'VN',
            JPN: 'JP', JAPAN: 'JP',
            BEL: 'BE', BELGIUM: 'BE',
            NLD: 'NL', NETHERLANDS: 'NL',
            CZE: 'CZ', CZECHIA: 'CZ', 'CZECH REPUBLIC': 'CZ',
            NOR: 'NO', NORWAY: 'NO',
            AUS: 'AU', AUSTRALIA: 'AU',
            MEX: 'MX', MEXICO: 'MX',
            ARG: 'AR', ARGENTINA: 'AR',
            CHL: 'CL', CHILE: 'CL',
            PER: 'PE', PERU: 'PE'
        };
        return map[s] || s;
    }

    async _fetchLolProsProfileSafe(lpSlug) {
        if (!lpSlug) return null;
        const key = String(lpSlug).toLowerCase().trim();
        if (!this._lolProsMemCache) this._lolProsMemCache = new Map();
        const cached = this._lolProsMemCache.get(key);
        if (cached && (Date.now() - cached.ts < 15 * 60 * 1000)) {
            return cached.data;
        }
        if (!this._lolProsInFlight) this._lolProsInFlight = new Map();
        if (this._lolProsInFlight.has(key)) return this._lolProsInFlight.get(key);

        if (!this._lolProsLanes) this._lolProsLanes = [Promise.resolve(), Promise.resolve()];
        const laneIdx = (this._lolProsLaneCursor = ((this._lolProsLaneCursor || 0) + 1) % this._lolProsLanes.length);

        const task = this._lolProsLanes[laneIdx].then(async () => {
            const headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json',
                Origin: 'https://lolpros.gg',
                Referer: 'https://lolpros.gg/'
            };
            let res = await this.fetchJson(`https://api.lolpros.gg/es/profiles/${encodeURIComponent(key)}`, { headers }, 4500).catch((e) => ({ _err: e?.message || 'err' }));
            if (res?._err && String(res._err).includes('429')) {
                await new Promise(r => setTimeout(r, 700));
                res = await this.fetchJson(`https://api.lolpros.gg/es/profiles/${encodeURIComponent(key)}`, { headers }, 4500).catch(() => null);
            }
            const clean = (res && !res._err && res.name) ? res : null;
            if (this._lolProsMemCache.size > 250) {
                this._lolProsMemCache.delete(this._lolProsMemCache.keys().next().value);
            }
            if (clean) this._lolProsMemCache.set(key, { data: clean, ts: Date.now() });
            await new Promise(r => setTimeout(r, 45));
            return clean;
        }).finally(() => {
            this._lolProsInFlight.delete(key);
        });
        this._lolProsLanes[laneIdx] = task.catch(() => null);
        this._lolProsInFlight.set(key, task);
        return task;
    }

    _toThumbFandomUrl(url, width = 256) {
        if (!url) return null;
        const safe = String(url).replace('http://', 'https://');
        if (safe.includes('static.wikia.nocookie.net') && !safe.includes('/scale-to-width-down/')) {
            const revIdx = safe.indexOf('/revision/latest');
            if (revIdx !== -1) {
                return `${safe.slice(0, revIdx)}/revision/latest/scale-to-width-down/${width}${safe.slice(revIdx + 16)}`;
            }
        }
        return safe;
    }

    async _fetchProPlayerPhotos(members = [], shortCode = '') {
        if (!Array.isArray(members) || members.length === 0) return {};
        const lpHeaders = { 'User-Agent': 'OracleDesktopApp/1.0' };
        const cleanTeamCode = String(shortCode || '').trim().toLowerCase();

        // Map every member's possible lookup keys (wiki page title + player ID) back to canonical member key
        const linkKeys = new Set();
        const pageTitles = new Set();
        const aliasToMember = new Map();

        for (const m of members) {
            const id = String(m?.id || '').trim();
            if (!id) continue;
            const memberKey = id.toLowerCase();
            aliasToMember.set(memberKey, memberKey);
            linkKeys.add(id);
            pageTitles.add(id);

            const rawSlug = String(m?.wikiSlug || '').trim();
            if (rawSlug) {
                let decoded = rawSlug;
                try { decoded = decodeURIComponent(rawSlug); } catch { }
                const spaced = decoded.replace(/^\/?wiki\//i, '').replace(/_/g, ' ').trim();
                if (spaced) {
                    linkKeys.add(spaced);
                    pageTitles.add(spaced);
                    aliasToMember.set(spaced.toLowerCase(), memberKey);
                }
            }
        }

        const linkArr = Array.from(linkKeys).slice(0, 35);
        const titleArr = Array.from(pageTitles).slice(0, 35);
        const inClause = linkArr.map(v => `"${v.replace(/"/g, '')}"`).join(',');

        // Run Leaguepedia PlayerImages (recent 2024-2026 jersey portraits only, compact + 429-resilient) + MediaWiki pageimages (100% fallback) in parallel
        const cargoPiUrl = inClause
            ? `https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=100&tables=PlayerImages&fields=Link,FileName,Team,SortDate&where=${encodeURIComponent(`Link IN (${inClause}) AND (FileName LIKE "%2026%" OR FileName LIKE "%2025%" OR FileName LIKE "%2024%")`)}`
            : null;
        const fetchCargoPi = async () => {
            if (!cargoPiUrl) return null;
            let res = await this.fetchJson(cargoPiUrl, { headers: lpHeaders }, 5500).catch((e) => ({ _err: e?.message || 'err' }));
            if (res?._err && String(res._err).includes('429')) {
                await new Promise(r => setTimeout(r, 450));
                res = await this.fetchJson(cargoPiUrl, { headers: lpHeaders }, 5500).catch(() => null);
            }
            return (res && !res._err) ? res : null;
        };
        const [cargoPi, mwPi] = await Promise.all([
            fetchCargoPi(),
            titleArr.length > 0
                ? this.fetchJson(
                    `https://lol.fandom.com/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=256&titles=${encodeURIComponent(titleArr.join('|'))}`,
                    { headers: lpHeaders },
                    5500
                ).catch(() => null)
                : Promise.resolve(null)
        ]);

        const scorePortraitFile = (fileName, sortDate = '') => {
            const f = String(fileName || '').trim();
            const low = f.toLowerCase();
            if (!f || /\b(logo|icon|trophy|banner|flag|jersey)\b/.test(low)) return -99999;
            let score = 0;
            const yearMatches = f.match(/\b(20\d{2})\b/g);
            const yr = yearMatches ? Math.max(...yearMatches.map(Number)) : 0;
            if (yr) score += yr * 100;
            const sortYr = parseInt(String(sortDate || '').slice(0, 4), 10);
            if (sortYr && sortYr > yr) score += (sortYr - yr) * 90;
            if (cleanTeamCode && cleanTeamCode.length >= 2 && (low.startsWith(`${cleanTeamCode} `) || low.startsWith(`${cleanTeamCode}_`))) {
                score += 45;
            }
            if (/split\s*3|summer|worlds/i.test(low)) score += 18;
            else if (/split\s*2|msi/i.test(low)) score += 12;
            else if (/split\s*1|winter|spring|cup/i.test(low)) score += 6;
            return score;
        };

        const bestFileByMember = new Map();
        for (const item of (cargoPi?.cargoquery || [])) {
            const row = item?.title;
            if (!row?.Link || !row?.FileName) continue;
            const mKey = aliasToMember.get(String(row.Link).trim().toLowerCase());
            if (!mKey) continue;
            const sc = scorePortraitFile(row.FileName, row.SortDate);
            if (sc < 0) continue;
            const prev = bestFileByMember.get(mKey);
            if (!prev || sc > prev.score) {
                bestFileByMember.set(mKey, { fileName: row.FileName, score: sc });
            }
        }

        const photoByMember = {};

        // Resolve best PlayerImages files in ONE batched MediaWiki imageinfo call
        const selectedFiles = Array.from(bestFileByMember.values()).map(v => v.fileName);
        if (selectedFiles.length > 0) {
            const resolved = await this.resolveFandomImageUrls(selectedFiles);
            for (const [mKey, entry] of bestFileByMember.entries()) {
                const rawK = String(entry.fileName).trim().toLowerCase();
                const url = resolved[rawK] || resolved[rawK.replace(/ /g, '_')];
                if (url) photoByMember[mKey] = this._toThumbFandomUrl(url, 256);
            }
        }

        // Fill any remaining members from MediaWiki pageimages (instant 256px fallback)
        const q = mwPi?.query;
        if (q?.pages) {
            const backMap = new Map();
            (q.normalized || []).forEach(n => {
                if (n?.from && n?.to) backMap.set(String(n.to).toLowerCase(), String(n.from).toLowerCase());
            });
            (q.redirects || []).forEach(r => {
                if (r?.from && r?.to) backMap.set(String(r.to).toLowerCase(), String(r.from).toLowerCase());
            });
            for (const pg of Object.values(q.pages)) {
                const thumb = pg?.thumbnail?.source;
                if (!thumb || /\b(logo|icon|flag)\b/i.test(thumb)) continue;
                const tLow = String(pg.title || '').toLowerCase();
                const orig1 = backMap.get(tLow) || tLow;
                const orig2 = backMap.get(orig1) || orig1;
                const mKey = aliasToMember.get(tLow) || aliasToMember.get(orig1) || aliasToMember.get(orig2);
                if (mKey && !photoByMember[mKey]) {
                    photoByMember[mKey] = thumb.replace('http://', 'https://');
                }
            }
        }

        return photoByMember;
    }

    _scoreSoloqAccount(acc, homeServer = 'EUW') {
        const tierWeights = {
            CHALLENGER: 90000,
            GRANDMASTER: 80000,
            MASTER: 70000,
            DIAMOND: 60000,
            EMERALD: 50000,
            PLATINUM: 40000,
            GOLD: 30000,
            SILVER: 20000,
            BRONZE: 10000,
            IRON: 5000,
            UNRANKED: 0
        };
        const divWeights = { I: 400, II: 300, III: 200, IV: 100 };
        const tier = String(acc?.tier || 'UNRANKED').toUpperCase().trim();
        const base = tierWeights[tier] ?? 0;
        const isApex = base >= 70000;
        const div = isApex ? 0 : (divWeights[String(acc?.division || '').toUpperCase().trim()] ?? (base > 0 ? 350 : 0));
        const lp = Math.max(0, Number(acc?.lp) || 0);
        const homeBonus = (base > 0 && String(acc?.region || '').toUpperCase() === String(homeServer || '').toUpperCase()) ? 4500 : 0;
        const totalGames = (Number(acc?.wins) || 0) + (Number(acc?.losses) || 0);
        const playedBonus = totalGames > 0 ? (4000 + Math.min(2000, totalGames * 15)) : 0;
        const latestActivity = Math.max(Number(acc?.lastGameTs) || 0, Number(acc?.rankUpdatedAt) || 0);
        const ageDays = latestActivity > 0 ? (Date.now() - latestActivity) / 86400000 : 999;
        const recencyBonus = (base > 0 && ageDays <= 5) ? 2500 : (base > 0 && ageDays <= 14 ? 1200 : (base > 0 && ageDays <= 30 ? 450 : 0));
        const stalenessPenalty = (latestActivity > 0 && ageDays > 120)
            ? -65000
            : (latestActivity > 0 && ageDays > 60 ? -35000 : 0);
        const isOffRegion = Boolean(homeServer && String(acc?.region || '').toUpperCase() !== String(homeServer || '').toUpperCase());
        const looksDecayedBootcamp = isOffRegion && (
            (latestActivity > 0 && ageDays > 45)
            || (totalGames === 0 && latestActivity === 0 && ['DIAMOND', 'EMERALD'].includes(tier) && lp === 75)
        );
        const bootcampPenalty = looksDecayedBootcamp ? -40000 : 0;
        const tagBonus = acc?.hasTag ? 100 : 0;
        return base + div + lp + homeBonus + playedBonus + recencyBonus + stalenessPenalty + bootcampPenalty + tagBonus;
    }

    async _fetchLiveProAccounts(playerId, { wikiSlug = '', teamTokens = [], homeServer = 'EUW', playerCountry = '' } = {}) {
        const cleanId = String(playerId || '').trim();
        if (!cleanId) return [];

        const lpSlug = cleanId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const tokenSet = new Set(teamTokens.map(t => String(t || '').toLowerCase().trim()).filter(Boolean));
        const normWikiSlug = decodeURIComponent(String(wikiSlug || '')).replace(/^\/wiki\//, '').replace(/ /g, '_').toLowerCase();

        const deepProRes = await this.fetchJson(
            `https://b2c-api-cdn.deeplol.gg/summoner/pro-search-auto-complete?search_string=${encodeURIComponent(cleanId)}&riot_id_tag_line=`,
            {},
            4500
        ).catch(() => null);

        const collected = [];

        // 1. DeepLoL Pro Search -> strm_pro_info
        const candidates = Array.isArray(deepProRes?.pro) ? deepProRes.pro : [];
        let bestPro = null;
        let bestScore = -1;
        for (const c of candidates) {
            const pName = String(c.player_name || '').trim().toLowerCase();
            if (pName !== cleanId.toLowerCase()) continue;
            let score = 20;
            const cWiki = decodeURIComponent(String(c.leaguepedia || '').split('/wiki/')[1] || '').replace(/ /g, '_').toLowerCase();
            if (normWikiSlug && cWiki && cWiki === normWikiSlug) score += 100;
            const cTeam = String(c.team_name || '').trim().toLowerCase();
            const cTeamAl = String(c.team_al || '').trim().toLowerCase();
            if ((cTeam && tokenSet.has(cTeam)) || (cTeamAl && tokenSet.has(cTeamAl))) score += 50;
            if (score > bestScore) {
                bestScore = score;
                bestPro = c;
            }
        }
        let deepNation = '';
        if (bestPro?.url_name) {
            const info = await this.fetchJson(`https://b2c-api-cdn.deeplol.gg/summoner/strm_pro_info?name=${encodeURIComponent(bestPro.url_name)}&status=pro`, {}, 5000).catch(() => null);
            deepNation = this._normalizeCountryCode(info?.nation || '');
            const accList = Array.isArray(info?.account_list) ? info.account_list : [];
            accList.forEach(a => {
                const riotIdName = String(a.riot_id || '').trim();
                const riotTag = String(a.riot_tag || '').trim();
                const plat = String(a.platform_id || '').toUpperCase();
                if (!riotIdName || !riotTag || plat.includes('TENCENT') || plat === 'CN') return;
                const region = this.normalizeRegion(plat || homeServer);
                const rawTierStr = String(a.tier || 'UNRANKED').trim();
                const parts = rawTierStr.split(/\s+/);
                const normRank = this.normalizeRankObj(parts[0], parts[1] || '', Number(a.lp) || 0, 0, 0);
                const rawDate = a.last_game_date;
                let lastGameTs = 0;
                if (typeof rawDate === 'number' && Number.isFinite(rawDate)) {
                    lastGameTs = rawDate > 0 && rawDate < 1e11 ? rawDate * 1000 : rawDate;
                } else if (typeof rawDate === 'string' && rawDate.trim()) {
                    const asNum = Number(rawDate.trim());
                    if (Number.isFinite(asNum) && asNum > 0) {
                        lastGameTs = asNum < 1e11 ? asNum * 1000 : asNum;
                    } else {
                        const parsedDate = Date.parse(rawDate.trim());
                        if (Number.isFinite(parsedDate)) lastGameTs = parsedDate;
                    }
                }
                const deepPuuId = String(a.puu_id || a.puuid || '').trim() || null;
                if (deepPuuId) {
                    const deepPlat = this.toDeepPlatform(region);
                    const fbKey = `${deepPlat}:${riotIdName.replace(/\s+/g, '').toLowerCase()}#${riotTag.toLowerCase()}`;
                    this.proDeepPuuidFallback.set(fbKey, {
                        puuid: deepPuuId,
                        platformId: deepPlat,
                        region,
                        name: riotIdName,
                        tag: riotTag,
                        level: Number(a.level) || 0,
                        iconId: Number(a.profile_id || a.profile_icon) || 29
                    });
                }
                collected.push({
                    region,
                    riotId: `${riotIdName}#${riotTag}`,
                    hasTag: true,
                    deepPuuId,
                    tier: normRank.tier,
                    division: normRank.division,
                    lp: normRank.lp,
                    wins: Number(a.wins) || 0,
                    losses: Number(a.losses) || 0,
                    lastGameTs,
                    rankUpdatedAt: 0,
                    source: 'DeepLoL'
                });
            });
        }

        // 2. LoLPros (queued + cached Western tracker; skip native KR/CN home-server players when DeepLoL already succeeded so we don't trip 429)
        const homeUpper = String(homeServer || '').toUpperCase();
        const shouldQueryLolPros = Boolean(lpSlug) && (!['KR', 'CN'].includes(homeUpper) || collected.length === 0);
        const lolProsRes = shouldQueryLolPros ? await this._fetchLolProsProfileSafe(lpSlug) : null;

        const lpCountry = this._normalizeCountryCode(lolProsRes?.country || '');
        const wikiCountry = this._normalizeCountryCode(playerCountry);
        const isKoreanTeamAndNonKrLolPros = homeUpper === 'KR' && lpCountry && lpCountry !== 'KR';
        const countryMismatchWithDeep = deepNation && lpCountry && deepNation !== lpCountry;
        const countryMismatchWithWiki = wikiCountry === 'KR' && lpCountry && lpCountry !== 'KR';
        if (lolProsRes?.name && lolProsRes.name.toLowerCase() === cleanId.toLowerCase() && !countryMismatchWithDeep && !countryMismatchWithWiki && !isKoreanTeamAndNonKrLolPros) {
            const lpAccounts = Array.isArray(lolProsRes?.league_player?.accounts) ? lolProsRes.league_player.accounts : [];
            lpAccounts.forEach(a => {
                const rawSummoner = String(a.summoner_name || '').trim();
                const hashPos = rawSummoner.indexOf('#');
                const sName = (hashPos >= 0 ? rawSummoner.slice(0, hashPos) : rawSummoner).trim();
                const sTag = String(a.tag_line || (hashPos >= 0 ? rawSummoner.slice(hashPos + 1) : '')).trim();
                const server = this.normalizeRegion(a.server || homeServer);
                if (!sName || !sTag || server === 'CN') return;
                const rawTier = String(a.rank?.tier || 'UNRANKED').replace(/^\d+_/, '').toUpperCase();
                const rawDiv = String(a.rank?.division || a.rank?.rank || '').toUpperCase();
                const lp = Number(a.rank?.league_points) || 0;
                const wins = Number(a.rank?.wins) || 0;
                const losses = Number(a.rank?.losses) || 0;
                const normRank = this.normalizeRankObj(rawTier, rawDiv, lp, wins, losses);
                const parsedUpd = a.rank?.created_at ? Date.parse(a.rank.created_at) : 0;
                collected.push({
                    region: server,
                    riotId: `${sName}#${sTag}`,
                    hasTag: true,
                    tier: normRank.tier,
                    division: normRank.division,
                    lp: normRank.lp,
                    wins: normRank.wins,
                    losses: normRank.losses,
                    lastGameTs: 0,
                    rankUpdatedAt: Number.isFinite(parsedUpd) ? parsedUpd : 0,
                    source: 'LoLPros'
                });
            });
        }

        // 3. Leaguepedia player infobox parse fallback if no ranked accounts found yet
        if (collected.length === 0 || (collected.every(a => a.tier === 'UNRANKED') && collected.length < 2)) {
            const targetPage = normWikiSlug || cleanId;
            const parsed = await this.fetchJson(`https://lol.fandom.com/api.php?action=parse&format=json&redirects=1&page=${encodeURIComponent(targetPage)}&prop=wikitext&section=0`, { headers: { 'User-Agent': 'OracleDesktopApp/1.0' } }, 5000).catch(() => null);
            const wt = parsed?.parse?.wikitext?.['*'] || '';
            const idsMatch = wt.match(/^\s*\|?\s*ids\s*=\s*(.+)$/im);
            if (idsMatch?.[1]) {
                const parsedIds = this._parseSoloqueueAccounts(idsMatch[1], homeServer);
                parsedIds.accounts.forEach(a => collected.push({ ...a, tier: 'UNRANKED', division: '', lp: 0, wins: 0, losses: 0, lastGameTs: 0, rankUpdatedAt: 0, source: 'Leaguepedia' }));
            }
        }

        return collected;
    }

    _mergePlayerSoloqAccounts(accountsList = [], homeServer = 'EUW') {
        const mergedMap = new Map();
        for (const raw of accountsList) {
            if (!raw?.riotId) continue;
            const region = this.normalizeRegion(raw.region || homeServer);
            const normKey = `${String(raw.riotId).replace(/\s+/g, '').toLowerCase()}@${region}`;
            const existing = mergedMap.get(normKey);
            if (!existing) {
                mergedMap.set(normKey, {
                    region,
                    riotId: raw.riotId,
                    hasTag: Boolean(raw.hasTag ?? String(raw.riotId).includes('#')),
                    deepPuuId: raw.deepPuuId || null,
                    tier: raw.tier || 'UNRANKED',
                    division: raw.division || '',
                    lp: Number(raw.lp) || 0,
                    wins: Number(raw.wins) || 0,
                    losses: Number(raw.losses) || 0,
                    lastGameTs: Number(raw.lastGameTs) || 0,
                    rankUpdatedAt: Number(raw.rankUpdatedAt) || 0,
                    source: raw.source || 'Leaguepedia'
                });
            } else {
                const existingLower = existing.riotId === existing.riotId.toLowerCase();
                const incomingMixed = raw.riotId !== raw.riotId.toLowerCase();
                if ((raw.source === 'LoLPros' || raw.source === 'Leaguepedia') && existingLower && incomingMixed) {
                    existing.riotId = raw.riotId;
                }
                if (!existing.deepPuuId && raw.deepPuuId) {
                    existing.deepPuuId = raw.deepPuuId;
                }
                if (existing.tier === 'UNRANKED' && raw.tier && raw.tier !== 'UNRANKED') {
                    existing.tier = raw.tier;
                    existing.division = raw.division || existing.division;
                    existing.lp = Number(raw.lp) || existing.lp;
                } else if (!existing.division && raw.division && existing.tier === raw.tier) {
                    existing.division = raw.division;
                }
                if ((Number(raw.lp) || 0) > existing.lp && existing.tier === raw.tier) {
                    existing.lp = Number(raw.lp);
                }
                existing.wins = Math.max(existing.wins, Number(raw.wins) || 0);
                existing.losses = Math.max(existing.losses, Number(raw.losses) || 0);
                existing.lastGameTs = Math.max(existing.lastGameTs, Number(raw.lastGameTs) || 0);
                existing.rankUpdatedAt = Math.max(existing.rankUpdatedAt, Number(raw.rankUpdatedAt) || 0);
            }
        }

        let list = Array.from(mergedMap.values());
        const hasActiveOrRanked = list.some(a => a.tier !== 'UNRANKED' || a.lp > 0 || (a.wins + a.losses) > 0);
        if (hasActiveOrRanked) {
            list = list.filter(a => a.tier !== 'UNRANKED' || a.lp > 0 || (a.wins + a.losses) > 0);
        }
        // Drop archived/dead accounts (>150 days inactive) when fresh active accounts exist
        const nowTs = Date.now();
        const freshAccounts = list.filter(a => {
            const latest = Math.max(Number(a.lastGameTs) || 0, Number(a.rankUpdatedAt) || 0);
            if (latest > 0 && (nowTs - latest) > 150 * 86400000) return false;
            return true;
        });
        if (freshAccounts.length > 0) {
            list = freshAccounts;
        }

        list.sort((a, b) => this._scoreSoloqAccount(b, homeServer) - this._scoreSoloqAccount(a, homeServer));
        return {
            accounts: list.slice(0, 6),
            primary: list[0] || null
        };
    }

    async getEsportsTeamProfile(teamInfo = {}) {
        const rawSlug = String(teamInfo?.slug || '').trim();
        const rawName = String(teamInfo?.fullName || teamInfo?.name || rawSlug || '').trim();
        const rawCode = String(teamInfo?.name && teamInfo.name.length <= 6 ? teamInfo.name : '').trim();
        if (!rawName && !rawSlug) return null;

        const cacheKey = `esports_team_profile_v12_${(rawSlug || rawName).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        const cached = this.getCachedData(cacheKey, 900 * 1000);
        if (cached) {
            if (Array.isArray(cached.roster)) {
                for (const pl of cached.roster) {
                    for (const acc of (pl?.soloqAccounts || [])) {
                        if (acc?.deepPuuId && acc?.riotId && acc.riotId.includes('#')) {
                            const [rn, rt] = acc.riotId.split('#');
                            const reg = this.normalizeRegion(acc.region || cached.homeServer || 'EUW');
                            const plat = this.toDeepPlatform(reg);
                            const fbKey = `${plat}:${rn.replace(/\s+/g, '').toLowerCase()}#${rt.toLowerCase()}`;
                            if (!this.proDeepPuuidFallback.has(fbKey)) {
                                this.proDeepPuuidFallback.set(fbKey, { puuid: acc.deepPuuId, platformId: plat, region: reg, name: rn, tag: rt, level: 0, iconId: 29 });
                            }
                        }
                    }
                }
            }
            return cached;
        }

        const lpHeaders = { 'User-Agent': 'OracleDesktopApp/1.0' };
        const fetchLpFast = async (url) => {
            let res = await this.fetchJson(url, { headers: lpHeaders }, 7000).catch((e) => ({ _err: e?.message || 'err' }));
            if (res?._err && String(res._err).includes('429')) {
                await new Promise(r => setTimeout(r, 450));
                res = await this.fetchJson(url, { headers: lpHeaders }, 7000).catch(() => null);
            }
            if (res && !res._err && !res.error) return res;
            return null;
        };
        const apiHeaders = await this.getLoLEsportsHeaders();

        const slugCandidates = [...new Set([
            rawSlug,
            rawName.toLowerCase().replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
            rawName.toLowerCase().replace(/\./g, '-').replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')
        ].filter(Boolean))];

        // 1. Fetch official LoL Esports team in parallel with validated Leaguepedia page parse (full names before short codes!)
        const fullSource = String(teamInfo?.fullName || rawName || '').trim();
        const spacedFull = fullSource.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
        const cleanedFull = spacedFull
            .replace(/^(?:Shenzhen|Beijing|Hangzhou|Suzhou|Shanghai|Xi'an)\s+/i, '')
            .replace(/\s+(?:Alienware|Kia|Esports|Gaming Team|Club)$/i, '')
            .trim();
        const cleanedNoEsports = spacedFull.replace(/\s+Esports$/i, '').trim();
        const leagueHint = String(teamInfo?.league || '').toUpperCase();

        const isTeamWikitext = (wt) => /\{\{\s*Infobox Team\b/i.test(String(wt || ''));
        const isCnLeagueMismatch = (wt, title) => {
            if (leagueHint !== 'LPL' && leagueHint !== 'CN') return false;
            if (/\.CN$/i.test(String(title || ''))) return false;
            return /\|\s*(?:orgcountry|country|region)\s*=\s*(?:sweden|europe|eu|emea|germany|france|united states|na)\b/i.test(String(wt || ''));
        };

        const parseValidWikiTeamPage = async (candidate, depth = 0) => {
            if (!candidate || depth > 2) return null;
            const p = await this.fetchJson(`https://lol.fandom.com/api.php?action=parse&format=json&redirects=1&page=${encodeURIComponent(candidate)}&prop=wikitext|text`, { headers: lpHeaders }, 8000).catch(() => null);
            const wt = p?.parse?.wikitext?.['*'] || '';
            const title = p?.parse?.title || candidate;
            if (!wt || !p?.parse?.text?.['*']) return null;

            if (/\{\{\s*DisambigPage/i.test(wt)) {
                const subLinks = [];
                const teamParamMatches = wt.match(/\|team\d*\s*=\s*([^\n|}]+)/gi) || [];
                for (const m of teamParamMatches) {
                    const val = m.split('=')[1]?.replace(/[\[\]]/g, '').trim();
                    if (val) subLinks.push(val);
                }
                const wikiLinkMatches = wt.match(/\[\[([^|\]]+)/g) || [];
                for (const m of wikiLinkMatches) {
                    const val = m.slice(2).trim();
                    if (val && !subLinks.includes(val)) subLinks.push(val);
                }
                const rankedLinks = subLinks
                    .filter(t => !/academy|challengers|youth|female|player|\(Player\)/i.test(t) && !t.includes('/'))
                    .sort((a, b) => (/202\d/.test(b) ? 1 : 0) - (/202\d/.test(a) ? 1 : 0));
                for (const sub of rankedLinks.slice(0, 4)) {
                    const res = await parseValidWikiTeamPage(sub, depth + 1);
                    if (res) return res;
                }
                return null;
            }

            if (!isTeamWikitext(wt)) return null;
            const isDisbanded = /\|\s*isdisbanded\s*=\s*yes\b/i.test(wt);
            if (isDisbanded || isCnLeagueMismatch(wt, title)) {
                if ((leagueHint === 'LPL' || leagueHint === 'CN') && !/\.CN$/i.test(title)) {
                    const cnTry = await parseValidWikiTeamPage(`${title}.CN`, depth + 1);
                    if (cnTry) return cnTry;
                }
                return null;
            }
            return p.parse;
        };

        const pageCandidates = [...new Set([
            ...(leagueHint === 'LPL' ? [`${spacedFull}.CN`, `${cleanedFull}.CN`] : []),
            spacedFull,
            teamInfo?.fullName,
            rawName,
            cleanedNoEsports,
            cleanedFull,
            teamInfo?.name
        ].filter(Boolean))];

        const [assetsIdx, esportsTeam, wikiParse] = await Promise.all([
            this.getEsportsAssetIndexes(),
            apiHeaders
                ? (async () => {
                    for (const s of slugCandidates) {
                        const data = await this.fetchJson(`https://esports-api.lolesports.com/persisted/gw/getTeams?hl=en-GB&id=${encodeURIComponent(s)}`, { headers: apiHeaders }, 5500).catch(() => null);
                        const tm = data?.data?.teams?.[0];
                        if (tm && (tm.players?.length || tm.name)) return tm;
                    }
                    return null;
                })()
                : Promise.resolve(null),
            (async () => {
                for (const pg of pageCandidates) {
                    const valid = await parseValidWikiTeamPage(pg);
                    if (valid) return valid;
                }
                return null;
            })()
        ]);
        const { leagueLogos, teamLogos } = assetsIdx || { leagueLogos: {}, teamLogos: {} };

        let parsedPage = wikiParse;
        if (!parsedPage && esportsTeam?.name) {
            const officialCandidates = [...new Set([
                esportsTeam.name.replace(/\s+(?:Alienware|Kia|Esports)$/i, '').trim(),
                esportsTeam.name
            ].filter(Boolean))];
            for (const pg of officialCandidates) {
                if (pageCandidates.includes(pg)) continue;
                const valid = await parseValidWikiTeamPage(pg);
                if (valid) { parsedPage = valid; break; }
            }
        }
        if (!parsedPage) {
            for (const searchQ of [...new Set([spacedFull, cleanedFull, fullSource, esportsTeam?.name].filter(Boolean))]) {
                const os = await this.fetchJson(`https://lol.fandom.com/api.php?action=opensearch&search=${encodeURIComponent(searchQ)}&limit=6&format=json`, { headers: lpHeaders }, 5500).catch(() => null);
                const titles = Array.isArray(os?.[1]) ? os[1] : [];
                for (const t of titles) {
                    if (!t || t.includes('/') || /\(Organization\)|Academy|Challengers|Youth|Showmatch/i.test(t)) continue;
                    const valid = await parseValidWikiTeamPage(t);
                    if (valid) { parsedPage = valid; break; }
                }
                if (parsedPage) break;
            }
        }

        const canonicalName = parsedPage?.title || esportsTeam?.name || rawName;
        const displayName = canonicalName || rawName;
        const leagueName = teamInfo?.league || esportsTeam?.homeLeague?.name || 'Esports';

        // Parse Infobox metadata + HTML Active Roster, Current Staff, and Tournament Results directly from parse HTML
        const wikitext = parsedPage?.wikitext?.['*'] || '';
        const createdLine = (wikitext.match(/^\s*\|?\s*(?:created|founded)\s*=\s*(.+)$/im) || [])[1] || '';
        const yearMatch = createdLine.match(/(?:19|20)\d{2}/);
        let formedYear = yearMatch ? yearMatch[0] : null;
        const fullDateMatch = createdLine.match(/\b((?:19|20)\d{2}-\d{2}-\d{2})\b/);
        let formedDate = fullDateMatch ? fullDateMatch[1] : formedYear;
        if (!formedYear && wikitext) {
            const histStart = wikitext.search(/==\s*History\s*==/i);
            const histChunk = histStart >= 0 ? wikitext.slice(histStart, histStart + 1800) : wikitext.slice(0, 1800);
            const titleYear = String(canonicalName || '').match(/\(((?:19|20)\d{2})\b/);
            const seasonHdr = histChunk.match(/===\s*((?:19|20)\d{2})\s+(?:Preseason|Season)/i);
            const proseYear = histChunk.match(/(?:founded|formed|established|acquired|signed|entered|created|renamed|rebranded)[^.\n]{0,80}\b((?:19|20)\d{2})\b/i);
            const fallbackY = proseYear?.[1] || seasonHdr?.[1] || titleYear?.[1] || null;
            if (fallbackY) {
                formedYear = fallbackY;
                formedDate = fallbackY;
            }
        }
        const orgCountry = ((wikitext.match(/^\s*\|?\s*(?:orgcountry|country|location)\s*=\s*([^\n|<]+)/im) || [])[1] || '').trim();
        const orgRegion = ((wikitext.match(/^\s*\|?\s*(?:region)\s*=\s*([^\n|<]+)/im) || [])[1] || esportsTeam?.homeLeague?.region || '').trim();
        const infoboxImage = ((wikitext.match(/^\s*\|?\s*(?:image)\s*=\s*([^\n|<]+)/im) || [])[1] || '').trim();
        const shortFromWiki = ((wikitext.match(/^\s*\|?\s*(?:short)\s*=\s*([^\n|<]+)/im) || [])[1] || '').trim();
        const shortCode = shortFromWiki || esportsTeam?.code || rawCode || displayName.slice(0, 4).toUpperCase();
        const homeServer = this._inferRegionServer(`${leagueName} ${orgRegion}`);

        const $ = cheerio.load(parsedPage?.text?.['*'] || '');
        const htmlActiveRoster = [];
        const activeTbl = $('.team-members').first();
        const activeHdrText = activeTbl.length ? activeTbl.find('tr').first().text().replace(/\s+/g, ' ').trim() : '';
        const activeColCount = activeTbl.length ? activeTbl.find('tr').eq(1).find('td').length : 0;
        if (activeTbl.length && !/Next Team|Left\b/i.test(activeHdrText) && activeColCount >= 5 && activeColCount < 8) {
            activeTbl.find('tr').slice(1).each((_, tr) => {
                const tds = $(tr).find('td');
                if (tds.length < 5) return;
                const residency = tds.eq(0).text().replace(/\s+/g, ' ').trim();
                const country = tds.eq(1).find('[title]').attr('title') || '';
                const pid = (tds.eq(2).find('a').first().text() || tds.eq(2).text()).replace(/[\s\u200B\u2060]+/g, ' ').trim();
                if (!pid) return;
                const wikiHref = tds.eq(2).find('a').first().attr('href') || '';
                const wikiSlug = wikiHref.startsWith('/wiki/') ? wikiHref.slice(6) : '';
                const fullNameRaw = tds.eq(3).text().replace(/\s+/g, ' ').trim();
                const roleRaw = (tds.eq(4).find('[title]').attr('title') || tds.eq(4).text()).replace(/\s+/g, ' ').trim();
                const subFlag = /\bsub\b|\bsubstitute\b/i.test(tds.eq(4).text()) || $(tr).text().toLowerCase().includes('substitute');
                htmlActiveRoster.push({ id: pid, wikiSlug, name: fullNameRaw, role: roleRaw, country, residency, isSubstitute: subFlag });
            });
        }

        const htmlStaff = [];
        $('table.wikitable').each((_, tbl) => {
            const hdr = $(tbl).find('tr').first().text().replace(/\s+/g, ' ').trim();
            if (/Position/i.test(hdr) && !/Next Team/i.test(hdr)) {
                $(tbl).find('tr').slice(1).each((__, tr) => {
                    const tds = $(tr).find('td');
                    if (tds.length < 4) return;
                    const pid = tds.eq(1).text().replace(/[\s\u200B\u2060]+/g, ' ').trim();
                    const fullNameRaw = tds.eq(2).text().replace(/\s+/g, ' ').trim();
                    const posRaw = tds.eq(3).clone().children('span[style*="display:none"]').remove().end().text().replace(/^\d+/, '').replace(/\s+/g, ' ').trim();
                    if (!pid || !posRaw || /^(streamer|content creator)$/i.test(posRaw)) return;
                    htmlStaff.push({ id: pid, name: fullNameRaw, role: posRaw });
                });
            }
        });

        const htmlCompetitions = [];
        const seenComps = new Set();
        $('table.wikitable').each((_, tbl) => {
            const hdr = $(tbl).find('tr').first().text().replace(/\s+/g, ' ').trim();
            if (/Tournament Results/i.test(hdr) && !/Showmatch/i.test(hdr)) {
                $(tbl).find('tr').slice(1).each((__, tr) => {
                    const tds = $(tr).find('td');
                    if (tds.length < 4) return;
                    const date = tds.eq(0).text().replace(/\s+/g, ' ').trim();
                    const place = tds.eq(1).text().replace(/\s+/g, ' ').trim();
                    const prize = (tds.eq(2).find('.ofl-toggle-3-1').text() || tds.eq(2).find('.teamres-currency-all').first().text() || '').replace(/\s+/g, ' ').trim();
                    const eventName = tds.eq(3).text().replace(/\s+/g, ' ').trim();
                    if (!eventName || seenComps.has(eventName)) return;
                    seenComps.add(eventName);
                    htmlCompetitions.push({ name: eventName, place: place || '-', date, prize });
                });
            }
        });

        // 2. Fetch Players + MatchSchedule Cargo in parallel (no artificial sleep)
        const sqlTeamNames = [...new Set([canonicalName, displayName, rawName].filter(Boolean))];
        const teamOrList = (col) => sqlTeamNames.map(n => `${col}="${n.replace(/"/g, '')}"`).join(' OR ');

        const [lpPlayersRes, lpMatchesRes] = await Promise.all([
            fetchLpFast(`https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=25&tables=Players&fields=ID,Name,NativeName,Country,Age,Role,Team,SoloqueueIds,Image,IsSubstitute,Residency&where=${encodeURIComponent(teamOrList('Team'))}`),
            fetchLpFast(`https://lol.fandom.com/api.php?action=cargoquery&format=json&limit=25&tables=MatchSchedule&fields=Team1,Team2,Team1Score,Team2Score,Winner,DateTime_UTC,OverviewPage,ShownName,BestOf&where=${encodeURIComponent(`(${teamOrList('Team1')} OR ${teamOrList('Team2')}) AND Winner IS NOT NULL`)}&order_by=${encodeURIComponent('DateTime_UTC DESC')}`)
        ]);

        // Fallback if MatchSchedule Cargo hit rate-limit: parse `<Team>/Match_History` (0 Cargo quota!)
        const htmlMatchRows = [];
        const cargoMatchRows = (lpMatchesRes?.cargoquery || []).map(x => x.title).filter(Boolean);
        if (cargoMatchRows.length === 0) {
            const mhJson = await this.fetchJson(`https://lol.fandom.com/api.php?action=parse&format=json&redirects=1&page=${encodeURIComponent(`${canonicalName}/Match_History`)}&prop=text`, { headers: lpHeaders }, 7500).catch(() => null);
            const mhHtml = mhJson?.parse?.text?.['*'] || '';
            if (mhHtml) {
                const $mh = cheerio.load(mhHtml);
                const games = [];
                $mh('table.wikitable tr').slice(3).each((_, tr) => {
                    const tds = $mh(tr).find('td');
                    if (tds.length < 6) return;
                    const date = tds.eq(0).text().replace(/\s+/g, ' ').trim();
                    if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return;
                    const tournRaw = tds.eq(1).text().replace(/\s+/g, ' ').trim().replace(/^[A-Z]{2,5}\s+/, '');
                    const tournHref = tds.eq(1).find('a').first().attr('href') || '';
                    const wl = tds.eq(3).text().replace(/\s+/g, ' ').trim();
                    const opponent = (tds.eq(5).find('a').attr('title') || tds.eq(5).find('span[title]').attr('title') || '').replace(/^Vs\s+/i, '').trim();
                    if (!opponent || !/^(Win|Loss)$/i.test(wl)) return;
                    games.push({ date, tournament: tournRaw || leagueName, href: tournHref, win: /^Win$/i.test(wl), opponent });
                });
                // Group consecutive games with identical opponent & tournament into series
                for (const g of games) {
                    const prev = htmlMatchRows[htmlMatchRows.length - 1];
                    if (prev && prev.opponent === g.opponent && prev.competition === g.tournament && Math.abs(new Date(prev.date) - new Date(g.date)) <= 2 * 86400000) {
                        if (g.win) prev._myWins++;
                        else prev._oppWins++;
                    } else {
                        htmlMatchRows.push({
                            opponent: g.opponent,
                            competition: g.tournament,
                            date: g.date,
                            href: g.href,
                            _myWins: g.win ? 1 : 0,
                            _oppWins: g.win ? 0 : 1
                        });
                    }
                }
            }
        }

        // Merge Cargo player metadata + HTML Active Roster + official LoL Esports portraits
        const lpPlayersRaw = (lpPlayersRes?.cargoquery || []).map(x => x.title).filter(p => p && p.ID);
        const lpById = {};
        lpPlayersRaw.forEach(p => { lpById[String(p.ID).trim().toLowerCase()] = p; });

        const officialPlayers = Array.isArray(esportsTeam?.players) ? esportsTeam.players : [];
        const officialById = {};
        officialPlayers.forEach(op => {
            const k = String(op.summonerName || '').trim().toLowerCase();
            if (k) officialById[k] = op;
        });

        const imageCandidates = [];
        if (infoboxImage) imageCandidates.push(infoboxImage);
        lpPlayersRaw.forEach(p => { if (p.Image) imageCandidates.push(p.Image); });

        const oppTeams = new Set();
        cargoMatchRows.forEach(m => { if (m.Team1) oppTeams.add(m.Team1); if (m.Team2) oppTeams.add(m.Team2); });
        htmlMatchRows.forEach(m => { if (m.opponent) oppTeams.add(m.opponent); });
        const unresolvedOpps = Array.from(oppTeams).filter(n => !this.findTeamLogoFromIndex(teamLogos, n));
        unresolvedOpps.slice(0, 20).forEach(n => imageCandidates.push(`${n}logo_square.png`, `${n}logo_profile.png`));

        const resolvedImages = imageCandidates.length > 0 ? await this.resolveFandomImageUrls(imageCandidates) : {};

        const roleOrder = { top: 0, jungle: 1, jgl: 1, mid: 2, bot: 3, bottom: 3, adc: 3, support: 4, sup: 4 };
        const normalizeRole = (r) => {
            const k = String(r || '').toLowerCase().trim();
            if (k.startsWith('top')) return 'Top';
            if (k.startsWith('jungl') || k === 'jgl') return 'Jungle';
            if (k.startsWith('mid')) return 'Mid';
            if (k.startsWith('bot') || k === 'adc' || k === 'ad' || k === 'ad carry') return 'Bot';
            if (k.startsWith('sup')) return 'Support';
            return r || 'Player';
        };

        const seenMemberIds = new Set();
        const roster = [];
        const staff = [];
        const seenStaffIds = new Set();

        const addRosterEntry = (pid, lp = {}, op = {}, htmlRow = {}) => {
            if (!pid) return;
            const roleRaw = String(htmlRow.role || lp.Role || op.role || '').trim();
            const isCoachOrMgmt = /^(owner|part-owner|founder|chief|ceo|coach|head coach|interim head coach|assistant coach|manager|general manager|analyst)/i.test(roleRaw);
            const normR = normalizeRole(roleRaw);
            const isPlayerRole = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'].includes(normR);
            if (!isPlayerRole && !isCoachOrMgmt) return;

            if (isCoachOrMgmt) {
                if (seenStaffIds.has(pid.toLowerCase())) return;
                seenStaffIds.add(pid.toLowerCase());
                const lpImgKey = lp.Image ? String(lp.Image).trim().toLowerCase().replace(/ /g, '_') : '';
                staff.push({
                    id: pid,
                    name: htmlRow.name || lp.Name || '',
                    nativeName: lp.NativeName || '',
                    role: roleRaw,
                    country: lp.Country || '',
                    age: lp.Age || '',
                    residency: lp.Residency || '',
                    isSubstitute: false,
                    image: (op.image ? op.image.replace('http://', 'https://') : null) || (lpImgKey ? resolvedImages[lpImgKey] : null) || null,
                    soloqAccounts: [],
                    primarySoloq: null,
                    searchFallback: { name: pid, region: homeServer }
                });
                return;
            }

            if (seenMemberIds.has(pid.toLowerCase())) return;
            seenMemberIds.add(pid.toLowerCase());
            const { accounts, primary } = this._parseSoloqueueAccounts(lp.SoloqueueIds || '', homeServer);
            const fullName = htmlRow.name || lp.Name || [op.firstName, op.lastName].filter(Boolean).join(' ').trim() || '';
            const lpImgKey = lp.Image ? String(lp.Image).trim().toLowerCase().replace(/ /g, '_') : '';
            roster.push({
                id: pid,
                wikiSlug: htmlRow.wikiSlug || '',
                name: fullName,
                nativeName: lp.NativeName || '',
                role: normR,
                country: htmlRow.country || lp.Country || '',
                age: lp.Age || '',
                residency: htmlRow.residency || lp.Residency || '',
                isSubstitute: Boolean(htmlRow.isSubstitute || lp.IsSubstitute === '1'),
                image: (op.image ? op.image.replace('http://', 'https://') : null) || (lpImgKey ? resolvedImages[lpImgKey] : null) || null,
                soloqAccounts: accounts,
                primarySoloq: primary,
                searchFallback: { name: primary?.riotId || pid, region: primary?.region || homeServer }
            });
        };

        // Priority 1: Live HTML Active Roster (always up to date, immune to Cargo limits)
        htmlActiveRoster.forEach(hr => {
            const k = hr.id.toLowerCase();
            addRosterEntry(hr.id, lpById[k] || {}, officialById[k] || {}, hr);
        });
        // Priority 2: Staff from Current Organization HTML + Cargo Players
        htmlStaff.forEach(hs => {
            const k = hs.id.toLowerCase();
            addRosterEntry(hs.id, lpById[k] || {}, officialById[k] || {}, hs);
        });
        // Priority 3: Official LoL Esports fallback if active roster short/empty (e.g. offseason free agency)
        if (roster.length < 5) {
            const filledRoles = new Set(roster.filter(m => !m.isSubstitute).map(m => m.role));
            officialPlayers.forEach(op => {
                const pid = String(op.summonerName || '').trim();
                const normR = normalizeRole(op.role);
                if (!pid || seenMemberIds.has(pid.toLowerCase()) || filledRoles.has(normR)) return;
                filledRoles.add(normR);
                addRosterEntry(pid, lpById[pid.toLowerCase()] || {}, op, {});
            });
        }
        // Priority 4: Cargo coach/staff + legacy roster fallback ONLY if still missing players
        lpPlayersRaw.forEach(lp => {
            const pid = String(lp.ID || '').trim();
            if (!pid) return;
            const roleRaw = String(lp.Role || '').trim();
            const isCoachOrMgmt = /^(owner|part-owner|founder|chief|ceo|coach|head coach|interim head coach|assistant coach|manager|general manager|analyst)/i.test(roleRaw);
            if (!isCoachOrMgmt && (htmlActiveRoster.length >= 5 || roster.length >= 5)) {
                return;
            }
            addRosterEntry(pid, lp, officialById[pid.toLowerCase()] || {}, {});
        });

        // 3. Enrich roster SoloQ accounts AND fetch pro player/staff portraits IN PARALLEL
        const teamTokens = [...new Set([canonicalName, displayName, rawName, shortCode, rawCode, esportsTeam?.name, esportsTeam?.code].filter(Boolean))];
        const [proPhotoMap] = await Promise.all([
            this._fetchProPlayerPhotos([...roster, ...staff], shortCode).catch(() => ({})),
            Promise.all(roster.map(async (player) => {
                const liveAccounts = await this._fetchLiveProAccounts(player.id, {
                    wikiSlug: player.wikiSlug || '',
                    teamTokens,
                    homeServer,
                    playerCountry: player.country || ''
                }).catch(() => []);
                const legacyAccounts = Array.isArray(player.soloqAccounts)
                    ? player.soloqAccounts.filter(a => a?.hasTag).map(a => ({ ...a, source: 'Leaguepedia' }))
                    : [];
                const { accounts, primary } = this._mergePlayerSoloqAccounts([...liveAccounts, ...legacyAccounts], homeServer);
                if (accounts.length > 0) {
                    player.soloqAccounts = accounts;
                    player.primarySoloq = primary;
                    player.searchFallback = { name: primary?.riotId || player.id, region: primary?.region || homeServer };
                }
            }))
        ]);

        // Attach crisp 2025/2026 pro portraits (preferring Leaguepedia PlayerImages current jersey -> existing -> pageimages fallback)
        for (const m of [...roster, ...staff]) {
            const pUrl = proPhotoMap[String(m.id || '').toLowerCase()];
            if (pUrl) m.image = pUrl;
            else if (m.image) m.image = this._toThumbFandomUrl(m.image, 256);
        }

        roster.sort((a, b) => {
            if (a.isSubstitute !== b.isSubstitute) return a.isSubstitute ? 1 : -1;
            const ra = roleOrder[String(a.role).toLowerCase()] ?? 9;
            const rb = roleOrder[String(b.role).toLowerCase()] ?? 9;
            return ra - rb;
        });

        // Recent matches + series/game winrate calculation
        const matchesSelf = (tName) => sqlTeamNames.some(s => String(tName || '').toLowerCase() === s.toLowerCase());
        let recentWins = 0, recentLosses = 0, mapWins = 0, mapLosses = 0;
        let recentMatches = [];

        if (cargoMatchRows.length > 0) {
            recentMatches = cargoMatchRows.slice(0, 15).map(m => {
                const t1Self = matchesSelf(m.Team1);
                const opponent = t1Self ? (m.Team2 || 'TBD') : (m.Team1 || 'TBD');
                const myScore = parseInt(t1Self ? m.Team1Score : m.Team2Score, 10);
                const oppScore = parseInt(t1Self ? m.Team2Score : m.Team1Score, 10);
                const winCode = String(m.Winner || '').trim();
                const isWin = t1Self ? (winCode === '1') : (winCode === '2');
                if (winCode === '1' || winCode === '2') {
                    if (isWin) recentWins++;
                    else recentLosses++;
                }
                if (Number.isFinite(myScore) && Number.isFinite(oppScore)) {
                    mapWins += myScore;
                    mapLosses += oppScore;
                }
                const oppKeySq = `${opponent}logo_square.png`.toLowerCase().replace(/ /g, '_');
                const oppKeyPr = `${opponent}logo_profile.png`.toLowerCase().replace(/ /g, '_');
                const oppLogo = this.findTeamLogoFromIndex(teamLogos, opponent) || resolvedImages[oppKeySq] || resolvedImages[oppKeyPr] || null;
                const utcRaw = m['DateTime UTC'] ? m['DateTime UTC'].slice(0, 10) : '';
                const eventTitle = m.ShownName || (m.OverviewPage ? m.OverviewPage.split('/')[0].replace(/_/g, ' ') : leagueName);
                return {
                    opponent,
                    opponentLogo: oppLogo,
                    isWin,
                    score: (Number.isFinite(myScore) && Number.isFinite(oppScore)) ? `${myScore} - ${oppScore}` : (isWin ? 'V' : 'D'),
                    bestOf: m.BestOf ? `BO${m.BestOf}` : '',
                    date: utcRaw,
                    competition: eventTitle,
                    url: m.OverviewPage ? `https://lol.fandom.com/wiki/${encodeURIComponent(m.OverviewPage.replace(/ /g, '_'))}` : null
                };
            });
        } else if (htmlMatchRows.length > 0) {
            recentMatches = htmlMatchRows.slice(0, 15).map(m => {
                const isWin = m._myWins >= m._oppWins;
                if (isWin) recentWins++;
                else recentLosses++;
                mapWins += m._myWins;
                mapLosses += m._oppWins;
                const oppKeySq = `${m.opponent}logo_square.png`.toLowerCase().replace(/ /g, '_');
                const oppKeyPr = `${m.opponent}logo_profile.png`.toLowerCase().replace(/ /g, '_');
                const oppLogo = this.findTeamLogoFromIndex(teamLogos, m.opponent) || resolvedImages[oppKeySq] || resolvedImages[oppKeyPr] || null;
                const totalMaps = m._myWins + m._oppWins;
                return {
                    opponent: m.opponent,
                    opponentLogo: oppLogo,
                    isWin,
                    score: `${m._myWins} - ${m._oppWins}`,
                    bestOf: totalMaps > 1 ? `BO${totalMaps >= 4 ? 5 : 3}` : 'BO1',
                    date: m.date,
                    competition: m.competition,
                    url: m.href ? `https://lol.fandom.com${m.href}` : null
                };
            });
        }

        let streakCount = 0;
        let streakType = null;
        for (const m of recentMatches) {
            if (streakType === null) { streakType = m.isWin ? 'W' : 'L'; streakCount = 1; }
            else if ((m.isWin && streakType === 'W') || (!m.isWin && streakType === 'L')) streakCount++;
            else break;
        }

        // Competitions from wiki page HTML + recent matches fallback
        const competitions = [...htmlCompetitions];
        recentMatches.forEach(m => {
            if (m.competition && !seenComps.has(m.competition)) {
                seenComps.add(m.competition);
                competitions.push({ name: m.competition, place: 'Participant', date: m.date, prize: '' });
            }
        });
        if (!formedYear && competitions.length > 0) {
            const years = competitions
                .map(c => String(c.date || c.name || '').match(/\b((?:19|20)\d{2})\b/)?.[1])
                .filter(Boolean)
                .sort();
            if (years[0]) {
                formedYear = years[0];
                if (!formedDate) formedDate = years[0];
            }
        }

        const seasonWins = Number(teamInfo?.wins ?? 0);
        const seasonLosses = Number(teamInfo?.losses ?? 0);
        const seasonTotal = seasonWins + seasonLosses;
        const seasonWinrate = seasonTotal > 0
            ? Math.round((seasonWins / seasonTotal) * 100)
            : (recentWins + recentLosses > 0 ? Math.round((recentWins / (recentWins + recentLosses)) * 100) : null);
        const recentSeriesTotal = recentWins + recentLosses;
        const mapTotal = mapWins + mapLosses;

        const infoboxImgKey = infoboxImage ? infoboxImage.toLowerCase().replace(/ /g, '_') : '';
        const finalLogo = teamInfo?.logo
            || (esportsTeam?.image ? esportsTeam.image.replace('http://', 'https://') : null)
            || (infoboxImgKey ? resolvedImages[infoboxImgKey] : null)
            || this.findTeamLogoFromIndex(teamLogos, displayName)
            || this.findTeamLogoFromIndex(teamLogos, shortCode)
            || null;

        const profile = {
            name: shortCode,
            fullName: displayName,
            slug: esportsTeam?.slug || slugCandidates[0] || '',
            logo: finalLogo,
            league: leagueName,
            leagueLogo: teamInfo?.leagueLogo || this.findLeagueLogoFromIndex(leagueLogos, leagueName) || null,
            rank: teamInfo?.rank ?? null,
            points: teamInfo?.points || '-',
            formedYear,
            formedDate,
            country: orgCountry,
            region: orgRegion || homeServer,
            homeServer,
            wikiUrl: `https://lol.fandom.com/wiki/${encodeURIComponent(canonicalName.replace(/ /g, '_'))}`,
            stats: {
                seasonWins,
                seasonLosses,
                seasonWinrate,
                recentWins,
                recentLosses,
                recentWinrate: recentSeriesTotal > 0 ? Math.round((recentWins / recentSeriesTotal) * 100) : null,
                mapWins,
                mapLosses,
                mapWinrate: mapTotal > 0 ? Math.round((mapWins / mapTotal) * 100) : null,
                streak: streakCount > 0 ? `${streakCount}${streakType}` : null
            },
            roster,
            staff,
            competitions: competitions.slice(0, 12),
            recentMatches
        };

        if (formedYear || roster.length > 0 || recentMatches.length > 0 || competitions.length > 0) {
            this.setCachedData(cacheKey, profile);
        }
        return profile;
    }
}

module.exports = new Scraper();
