const { authenticate, DEPRECATED_request: request } = require('league-connect');
const fs = require('fs');
const path = require('path');

class LCUConnector {
    constructor() {
        this.credentials = null;
        this.connecting = null;
        this.lastConnectAttemptAt = 0;
        this.lastHeavyAuthAt = Date.now();
        this.lastHealthCheckAt = 0;
        this.lastConnectResult = false;
        this.hasLoggedMissingClient = false;
        this.lastLoggedErrorMsg = null;
        this.cachedLockfilePath = null;
        this.clientProcessHint = false;
        this.heavyAuthFailCount = 0;
    }

    setClientDetected(detected) {
        const next = Boolean(detected);
        if (next && !this.clientProcessHint) {
            // Allow immediate fast reconnect as soon as LeagueClientUx starts
            this.lastConnectAttemptAt = 0;
            this.lastHeavyAuthAt = 0;
            this.heavyAuthFailCount = 0;
        } else if (!next) {
            this.heavyAuthFailCount = 0;
        }
        this.clientProcessHint = next;
    }

    setLockfileHint(lfPath) {
        const clean = String(lfPath || '').trim();
        if (clean) {
            this.cachedLockfilePath = clean;
            this.lastConnectAttemptAt = 0;
        }
    }

    _candidateLockfiles() {
        const set = new Set();
        if (this.cachedLockfilePath) set.add(this.cachedLockfilePath);
        try {
            const installsPath = 'C:/ProgramData/Riot Games/RiotClientInstalls.json';
            if (fs.existsSync(installsPath)) {
                const raw = JSON.parse(fs.readFileSync(installsPath, 'utf8'));
                if (raw?.associated_client && typeof raw.associated_client === 'object') {
                    for (const key of Object.keys(raw.associated_client)) {
                        if (/league/i.test(key)) set.add(path.join(key, 'lockfile'));
                    }
                }
            }
        } catch { }
        for (const p of [
            'C:/Riot Games/League of Legends/lockfile',
            'D:/Riot Games/League of Legends/lockfile',
            'E:/Riot Games/League of Legends/lockfile',
            'C:/Program Files/Riot Games/League of Legends/lockfile',
            'D:/Program Files/Riot Games/League of Legends/lockfile'
        ]) {
            set.add(p);
        }
        return Array.from(set);
    }

    _tryReadLockfile() {
        for (const lfPath of this._candidateLockfiles()) {
            try {
                if (!fs.existsSync(lfPath)) continue;
                const txt = fs.readFileSync(lfPath, 'utf8').trim();
                const parts = txt.split(':');
                if (parts.length < 5) continue;
                const pid = parseInt(parts[1], 10);
                const port = parseInt(parts[2], 10);
                const password = parts[3];
                if (!pid || !port || !password) continue;
                try {
                    process.kill(pid, 0);
                } catch (killErr) {
                    if (killErr && killErr.code === 'ESRCH') continue;
                }
                this.cachedLockfilePath = lfPath;
                return { port, pid, password, certificate: undefined };
            } catch { }
        }
        return null;
    }

    async connect() {
        if (this.credentials) {
            const now = Date.now();
            if ((now - this.lastHealthCheckAt) < 1500) {
                return true;
            }
            // Verify connection is still alive with a lightweight request
            try {
                const res = await request({ method: 'GET', url: '/lol-summoner/v1/current-summoner' }, this.credentials);
                if (res.ok) {
                    this.lastHealthCheckAt = now;
                    return true;
                }
                this.credentials = null; // Stale credentials
            } catch (e) {
                this.credentials = null;
            }
        }
        if (this.connecting) return this.connecting;

        const now = Date.now();
        // Fast zero-CPU lockfile check first (sub-millisecond, zero PowerShell spawns)
        const lfCreds = this._tryReadLockfile();
        if (lfCreds) {
            this.credentials = lfCreds;
            this.lastConnectResult = true;
            this.lastHealthCheckAt = now;
            this.hasLoggedMissingClient = false;
            this.lastLoggedErrorMsg = null;
            console.log('[LCU] Connected to League Client (lockfile)');
            return true;
        }

        // Throttle bursts across background pollers; NEVER spawn PowerShell/CIM when LeagueClientUx is not running
        if (!this.clientProcessHint) {
            return false;
        }
        const backoffMs = Math.min(180000, 5000 * Math.pow(3, Math.min(3, this.heavyAuthFailCount)));
        if ((now - this.lastHeavyAuthAt) < backoffMs) {
            return this.lastConnectResult;
        }
        this.lastConnectAttemptAt = now;
        this.lastHeavyAuthAt = now;

        this.connecting = (async () => {
            try {
                this.credentials = await authenticate({ unsafe: true });
                this.lastConnectResult = true;
                this.heavyAuthFailCount = 0;
                this.lastHealthCheckAt = Date.now();
                this.hasLoggedMissingClient = false;
                this.lastLoggedErrorMsg = null;
                console.log('[LCU] Connected to League Client');
                return true;
            } catch (e) {
                this.lastConnectResult = false;
                this.heavyAuthFailCount = Math.min(4, this.heavyAuthFailCount + 1);
                const errMsg = e?.message || String(e);
                const isNotFound = e?.name === 'ClientNotFoundError' || /League Client process could not be located/i.test(errMsg);
                if (isNotFound) {
                    if (!this.hasLoggedMissingClient) {
                        this.hasLoggedMissingClient = true;
                        this.lastLoggedErrorMsg = null;
                        console.log('[LCU] League Client not detected yet — waiting silently via lockfile...');
                    }
                } else if (this.lastLoggedErrorMsg !== errMsg) {
                    this.lastLoggedErrorMsg = errMsg;
                    this.hasLoggedMissingClient = false;
                    console.warn(`[LCU] Connection failed (${errMsg})`);
                }
                return false;
            } finally {
                this.connecting = null;
            }
        })();

        return this.connecting;
    }

    async _request(method, url, body = null) {
        if (!this.credentials) {
            const connected = await this.connect();
            if (!connected) return null;
        }
        try {
            const res = await request({ method, url, body }, this.credentials);
            if (res.status === 204) return null;

            const text = await res.text();
            try {
                return text ? JSON.parse(text) : null;
            } catch (ignore) {
                return null;
            }
        } catch (e) {
            if (e.response && e.response.status === 404) return null;
            if (e.code === 'ECONNREFUSED') {
                if (this.credentials) {
                    console.log(`[LCU] Connection refused on ${method} ${url}. Client may be closed. Resetting credentials.`);
                }
                this.credentials = null;
                this.lastConnectResult = false;
                return null;
            }
            console.error(`[LCU] Request failed: ${method} ${url}`, e.message || e);
            return null;
        }
    }

    async getCurrentSummoner() { return this._request('GET', '/lol-summoner/v1/current-summoner'); }
    async getSummonerByName(name) {
        // Optimization: Check friends list first for "potes"
        try {
            const friends = await this.getFriends();
            if (friends && Array.isArray(friends)) {
                // Friends have logic like gameName, gameTag, name...
                const cleanName = name.replace(/\s+/g, '').toLowerCase();
                const target = friends.find(f => {
                    const fName = (f.gameName || f.name || "").replace(/\s+/g, '').toLowerCase();
                    const fTag = (f.gameTag || "").toLowerCase();
                    const fFull = `${fName}#${fTag}`;

                    // Match "Name" or "Name#Tag"
                    if (cleanName.includes('#')) return fFull === cleanName;
                    return fName === cleanName;
                });

                if (target) {
                    // Friend object might not have all summoner fields (like puuid it has, but maybe not accountId?)
                    // Usually has puuid, summonerId. 
                    // Let's ensure we return consistent structure.
                    return {
                        ...target,
                        displayName: `${target.gameName}#${target.gameTag}`,
                        profileIconId: target.icon, // friends list uses 'icon'
                        summonerLevel: 0 // Friends list often doesn't show level if offline
                    };
                    // Better to fetch full profile using PUUID if found
                    // return this._request('GET', `/lol-summoner/v1/summoners/puuid/${target.puuid}`);
                }
            }
        } catch (e) {
            // Ignore friends list error
        }

        if (name && name.includes('#')) {
            const [gameName, tagLine] = name.split('#');
            console.log(`[LCU] Searching by Tag: ${gameName}#${tagLine}`);

            // Try Standard "v1" Name + Tagline
            // Note: The endpoint is often "/lol-summoner/v1/summoners" with query params in newer clients
            // or "/lol-summoner/v1/summoners/by-name-and-tagline" (deprecated/moved)
            // Let's try the modern standard query first:

            // ATTEMPT 1: POST to lookup (often required for new Riot ID)
            // Some versions require this specific endpoint for lookup
            try {
                // This payload works on many client versions for cross-check
                const res = await this._request('POST', '/lol-summoner/v2/summoners/names', [{ gameName, tagLine }]);
                if (res && res.length > 0 && res[0].puuid) {
                    console.log(`[LCU] Found (v2 POST): ${res[0].gameName}`);
                    return res[0];
                }
            } catch (e) { }

            // ATTEMPT 2: GET by-alias (often maps to GameName #Tag)
            try {
                // This endpoint sometimes handles the format "Name#Tag" directly
                const res = await this._request('GET', `/lol-summoner/v1/summoners/by-name/${encodeURIComponent(name)}`);
                if (res && res.puuid) return res;
            } catch (e) { }

            console.log(`[LCU] Tag search failed for ${name}`);
        }
        console.log(`[LCU] Falling back to by-name for: ${name}`);
        // 1. Try by-name (Old/Standard)
        const byName = await this._request('GET', `/lol-summoner/v1/summoners/by-name/${encodeURIComponent(name)}`);
        if (byName) return byName;

        // 2. If blocked/failed, try guessing tag based on current region context? 
        // We don't easily know current region here without asking API.
        // Let's try to fetch current summoner to get region? No, too slow.
        // Let's just return null and let scraper handle it, OR try common tags.
        // Actually, for Riot ID, "Name" without tag is ambiguous. 
        // We will return null here to allow fallback to scraper, BUT we should try appending the likely tag if possible.
        return null;
    }

    async getSummonerByPuuid(puuid) { return this._request('GET', `/lol-summoner/v1/summoners/puuid/${puuid}`); }
    async getRankedStats(puuid) { return this._request('GET', `/lol-ranked/v1/ranked-stats/${puuid}`); }
    async getChallengerLeague(queue = 'RANKED_SOLO_5x5') { return this._request('GET', `/lol-ranked/v1/challenger-league/${queue}`); }
    async acceptMatch() { return this._request('POST', '/lol-matchmaking/v1/ready-check/accept'); }
    async getMatchHistory(puuid, beg = 0, end = 60) {
        const direct = await this._request('GET', `/lol-match-history/v1/products/lol/${puuid}/matches?begIndex=${beg}&endIndex=${end}`);
        if (direct?.games?.games?.length) return direct;
        // Fallback: some LCU builds cap a single request at 20 matches
        if ((end - beg) > 20) {
            const pages = [];
            for (let b = beg; b < end; b += 20) {
                const chunk = await this._request('GET', `/lol-match-history/v1/products/lol/${puuid}/matches?begIndex=${b}&endIndex=${b + 20}`);
                const list = chunk?.games?.games || [];
                pages.push(...list);
                if (list.length < 15) break;
            }
            if (pages.length) return { games: { games: pages } };
        }
        return direct;
    }
    async getTftMatchHistory(puuid, beg = 0, end = 30) {
        try {
            const res = await this._request('GET', `/lol-match-history/v1/products/tft/${puuid}/matches?begIndex=${beg}&endIndex=${end}`);
            const rawGames = Array.isArray(res?.games) ? res.games : (Array.isArray(res) ? res : []);
            return rawGames.map(g => {
                const info = g?.json || g?.info || g;
                const me = (info?.participants || []).find(p => p.puuid === puuid) || (info?.participants || [])[0] || {};
                const placement = me.placement || 4;
                const queueId = info.queue_id || info.queueId || 1090;
                const duration = Math.round(info.game_length || info.gameDuration || 1800);
                return {
                    gameId: info.game_id || g.metadata?.match_id || `tft_${info.game_datetime || Date.now()}`,
                    gameCreation: info.game_datetime || info.gameCreation || Date.now(),
                    gameDuration: duration,
                    queueId,
                    gameMode: 'TFT',
                    gameType: 'TFT',
                    isTft: true,
                    tftPlacement: placement,
                    tftLevel: me.level || 0,
                    tftDamage: me.total_damage_to_players || 0,
                    tftUnits: me.units || [],
                    tftTraits: me.traits || [],
                    participantIdentities: [{ participantId: 1, player: { puuid, gameName: me.riotIdGameName || 'TFT Player', tagLine: me.riotIdTagline || '' } }],
                    participants: [{
                        participantId: 1,
                        championId: 0,
                        championName: 'TFT',
                        teamId: 100,
                        spell1Id: 0,
                        spell2Id: 0,
                        stats: {
                            win: placement <= 4,
                            kills: me.players_eliminated || 0,
                            deaths: placement,
                            assists: me.level || 0,
                            totalMinionsKilled: 0,
                            neutralMinionsKilled: 0,
                            totalDamageDealtToChampions: me.total_damage_to_players || 0,
                            visionScore: 0,
                            goldEarned: me.gold_left || 0,
                            item0: 0, item1: 0, item2: 0, item3: 0, item4: 0, item5: 0, item6: 0
                        }
                    }]
                };
            });
        } catch (e) {
            return [];
        }
    }
    async getChampionMastery(puuid) { return this._request('GET', `/lol-collections/v1/inventories/${puuid}/champion-mastery`); }
    async getGame(gameId) { return this._request('GET', `/lol-match-history/v1/games/${gameId}`); }
    async getTimeline(gameId) { return this._request('GET', `/lol-match-history/v1/games/${gameId}/timeline`); }
    async getGameFlowPhase() { return this._request('GET', '/lol-gameflow/v1/gameflow-phase'); }
    async getChampSelectSession() { return this._request('GET', '/lol-champ-select/v1/session'); }
    async getGameFlowSession() { return this._request('GET', '/lol-gameflow/v1/session'); }
    async getFriends() { return this._request('GET', '/lol-chat/v1/friends'); }
    async getConversations() { return this._request('GET', '/lol-chat/v1/conversations'); }
    async getConversationMessages(id) { return this._request('GET', `/lol-chat/v1/conversations/${id}/messages`); }
    async sendMessage(id, body) { return this._request('POST', `/lol-chat/v1/conversations/${id}/messages`, { body: body, type: 'chat' }); }
    async markMessagesAsRead(id) { return this._request('POST', `/lol-chat/v1/conversations/${id}/messages/mark-as-read`); }
    async spectate(puuid) { return this._request('POST', `/lol-spectator/v1/spectate/launch-spectator-by-puuid/${puuid}`); }
    async getReplayMetadata(gameId) { return this._request('GET', `/lol-replays/v1/metadata/${gameId}`); }
    async watchReplay(gameId) { return this._request('POST', `/lol-replays/v1/rofls/${gameId}/watch`); }
    async downloadReplay(gameId, platformId) { return this._request('POST', `/lol-replays/v1/rofls/${gameId}/download/data`, { componentId: 'replays', platformId }); }

    // Spells & Runes
    async setSummonerSpells(spell1Id, spell2Id) {
        return this._request('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id, spell2Id });
    }

    async getRunePages() {
        return this._request('GET', '/lol-perks/v1/pages');
    }

    async deleteRunePage(id) {
        return this._request('DELETE', `/lol-perks/v1/pages/${id}`);
    }

    async postRunePage(data) {
        return this._request('POST', '/lol-perks/v1/pages', data);
    }

    async putRunePage(id, data) {
        return this._request('PUT', `/lol-perks/v1/pages/${id}`, data);
    }

    async getCurrentRunePage() {
        return this._request('GET', '/lol-perks/v1/current-page');
    }

    async setCurrentRunePage(id) {
        return this._request('PUT', '/lol-perks/v1/current-page', id);
    }

    // Collections
    async getOwnedSkins(summonerId) {
        try {
            console.log(`[LCU] Fetching skins (full) for summonerId: ${summonerId} (Type: ${typeof summonerId})`);
            const res = await this._request('GET', `/lol-champions/v1/inventories/${summonerId}/skins`);

            if (!res) throw new Error("Response is null");

            // VALIDATION: Must be an array
            if (!Array.isArray(res)) {
                console.warn(`[LCU] Full skins response is NOT an array. Type: ${typeof res}. Preview: ${JSON.stringify(res).substring(0, 100)}`);
                throw new Error("Response is not an array");
            }

            if (res.length === 0) console.warn("[LCU] Full skins response is empty array.");

            console.log(`[LCU] Skins (full) success. Count: ${res.length}`);
            return res;
        } catch (e) {
            console.warn(`[LCU] Full skins fetch failed (${e.message}), falling back to minimal.`);
            console.log(`[LCU] Fetching skins (minimal) for summonerId: ${summonerId}`);
            try {
                const res = await this._request('GET', `/lol-champions/v1/inventories/${summonerId}/skins-minimal`);
                console.log(`[LCU] Skins (minimal) response type: ${Array.isArray(res) ? 'Array' : typeof res}, Length: ${Array.isArray(res) ? res.length : 'N/A'}`);
                return res;
            } catch (innerErr) {
                console.error("[LCU] Minimal skins fetch also failed", innerErr);
                return [];
            }
        }
    }
    async getOwnedWards(summonerId) {
        console.log(`[LCU] Fetching wards for summonerId: ${summonerId}`);
        const res = await this._request('GET', `/lol-collections/v1/inventories/${summonerId}/ward-skins`);
        console.log(`[LCU] Wards response length: ${Array.isArray(res) ? res.length : 'N/A'}`);
        return res;
    }
    async getOwnedIcons(summonerId) {
        console.log(`[LCU] Fetching icons for summonerId: ${summonerId}`);
        const res = await this._request('GET', `/lol-collections/v1/inventories/${summonerId}/summoner-icons`);
        console.log(`[LCU] Icons response length: ${Array.isArray(res) ? res.length : 'N/A'}`);
        return res;
    }
}

module.exports = new LCUConnector();
