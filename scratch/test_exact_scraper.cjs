const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false });
    await win.loadURL('https://www.op.gg/leaderboards/tier?region=euw');
    
    // Auto-handle consent
    setTimeout(async () => {
        try {
            await win.webContents.executeJavaScript(`
                (() => {
                    const btn = document.querySelector('#accept-btn') || document.querySelector('.qc-cmp2-footer button[mode="primary"]');
                    if (btn) btn.click();
                })()
            `);
        } catch(e) {}
    }, 2000);

    setTimeout(async () => {
        const region = 'euw';
        try {
            // This is the EXACT JS payload from scraper.cjs (lines 823-874 in scraper_old.cjs / scraper.cjs)
            const data = await win.webContents.executeJavaScript(`
                (() => {
                    try {
                        const clean = t => t ? t.innerText.trim() : "";
                        
                        const table = document.querySelector('table');
                        if (!table) return [];

                        const rows = Array.from(table.querySelectorAll('tbody tr')).slice(0, 100);

                        return rows.map((row, idx) => {
                            try {
                                const cells = Array.from(row.querySelectorAll('td'));
                                if (cells.length < 3) return null;

                                // OP.GG Ranking structure (Approximate)
                                const nameLink = row.querySelector('a[href*="/summoners/${region.toLowerCase()}/"]');
                                if (!nameLink) return null;

                                const fullName = clean(nameLink);
                                const searchName = fullName; // Keep the tag (e.g. "Name#TAG")
                                
                                // LP
                                const lpText = clean(cells[3]);
                                const lp = parseInt(lpText.replace(/[^0-9]/g, '')) || 0;

                                // Winrate / Stats
                                const statsText = clean(cells[5]); 
                                const wins = parseInt(statsText.match(/(\\d+)W/)?.[1]) || 0;
                                const losses = parseInt(statsText.match(/(\\d+)L/)?.[1]) || 0;

                                // 4. Icon ID Extraction
                                let iconId = Math.floor(Math.random() * 50) + 1;
                                const img = row.querySelector('img[src*="profileIcon"], img[src*="profile_icons"]');
                                if (img && img.src) {
                                    // Extract number from URL like ...profileIcon6268.jpg or .../profile_icons/6268.jpg
                                    const idMatch = img.src.match(/profile(?:Icon|_icons)\\\\/?(\\\\d+)/);
                                    if (idMatch) iconId = parseInt(idMatch[1]);
                                }

                                return {
                                    summonerName: searchName,
                                    summonerId: searchName,
                                    leaguePoints: lp,
                                    wins: wins,
                                    losses: losses,
                                    iconId: iconId,
                                    region: '${region.toUpperCase()}'
                                };
                            } catch(err) {
                                return { error: "Row error at " + idx + ": " + err.toString(), stack: err.stack };
                            }
                        }).filter(i => i !== null);
                    } catch(e) {
                        return { error: "Global error: " + e.toString(), stack: e.stack };
                    }
                })()
            `);
            fs.writeFileSync('scratch/exact_scraper_output.json', JSON.stringify(data, null, 2));
            console.log("EXACT OUTPUT:", data.slice(0, 3));
        } catch(err) {
            console.error("EXACT ERROR:", err);
            fs.writeFileSync('scratch/exact_scraper_output.json', JSON.stringify({ error: err.toString(), stack: err.stack }, null, 2));
        } finally {
            app.quit();
        }
    }, 10000);
});
