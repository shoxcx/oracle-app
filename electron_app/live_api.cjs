const https = require('https');

class LiveGameConnector {
    constructor() {
        this.baseUrl = 'https://127.0.0.1:2999/liveclientdata';
    }

    async request(endpoint, timeoutMs = 300) {
        return new Promise((resolve) => {
            let settled = false;
            const done = (val) => {
                if (settled) return;
                settled = true;
                resolve(val);
            };
            const options = { rejectUnauthorized: false, timeout: timeoutMs };
            const req = https.get(`${this.baseUrl}${endpoint}`, options, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        done(res.statusCode === 200 ? JSON.parse(data) : null);
                    } catch (e) { done(null); }
                });
            });
            req.setTimeout(timeoutMs, () => {
                try { req.destroy(); } catch {}
                done(null);
            });
            req.on('error', () => done(null));
        });
    }

    async getAllGameData() { return this.request('/allgamedata'); }
    async getActivePlayer() { return this.request('/activeplayer'); }
    async getPlayerList() { return this.request('/playerlist'); }
}

module.exports = new LiveGameConnector();
