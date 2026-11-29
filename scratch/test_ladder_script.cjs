const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false });
    await win.loadURL('https://www.op.gg/leaderboards/tier?region=euw');
    
    // Auto-handle consent popups (GDPR)
    setTimeout(async () => {
        try {
            await win.webContents.executeJavaScript(`
                (() => {
                    const btn = document.querySelector('#accept-btn') || document.querySelector('.qc-cmp2-footer button[mode="primary"]');
                    if (btn) {
                        btn.click();
                        console.log("Clicked consent!");
                    }
                })()
            `);
        } catch(e) {}
    }, 2000);

    setTimeout(async () => {
        const result = await win.webContents.executeJavaScript(`
            (() => {
                const logs = [];
                try {
                    const clean = t => t ? t.innerText.trim() : "";
                    
                    logs.push("Finding table...");
                    const table = document.querySelector('table');
                    if (!table) {
                        logs.push("Table not found!");
                        return { logs };
                    }
                    logs.push("Table found!");

                    logs.push("Finding rows...");
                    const rows = Array.from(table.querySelectorAll('tbody tr')).slice(0, 10);
                    logs.push("Rows found: " + rows.length);

                    const region = 'euw';
                    const data = rows.map((row, idx) => {
                        try {
                            const cells = Array.from(row.querySelectorAll('td'));
                            if (cells.length < 3) {
                                logs.push("Row " + idx + " cell length < 3");
                                return null;
                            }

                            logs.push("Row " + idx + ": cell count=" + cells.length);
                            
                            // Let's check nameLink selector
                            // const nameLink = row.querySelector('a[href*="/summoners/euw/"]');
                            // Let's make it robust! Search for any link in cells[1]
                            const nameLink = cells[1].querySelector('a');
                            if (!nameLink) {
                                logs.push("Row " + idx + ": nameLink not found");
                                return null;
                            }
                            logs.push("Row " + idx + ": nameLink found, href=" + nameLink.href);

                            const fullName = clean(nameLink);
                            const searchName = fullName;
                            
                            // LP
                            const lpText = clean(cells[3]);
                            const lp = parseInt(lpText.replace(/[^0-9]/g, '')) || 0;

                            // Winrate / Stats
                            // Wait, in cell 6: "166W85L66%"
                            const statsText = clean(cells[6]); 
                            logs.push("Row " + idx + ": statsText=" + statsText);
                            
                            const wins = parseInt(statsText.match(/(\\d+)W/)?.[1]) || 0;
                            const losses = parseInt(statsText.match(/(\\d+)L/)?.[1]) || 0;

                            // 4. Icon ID Extraction
                            let iconId = Math.floor(Math.random() * 50) + 1;
                            const img = row.querySelector('img[src*="profileIcon"], img[src*="profile_icons"], img[src*="profile_icon"]');
                            if (img && img.src) {
                                const idMatch = img.src.match(/profile(?:Icon|_icons|_icon)\\/?(\\d+)/);
                                if (idMatch) iconId = parseInt(idMatch[1]);
                            }

                            return {
                                summonerName: searchName,
                                summonerId: searchName,
                                leaguePoints: lp,
                                wins: wins,
                                losses: losses,
                                iconId: iconId,
                                region: 'EUW'
                            };
                        } catch(rowErr) {
                            logs.push("Row " + idx + " error: " + rowErr.toString());
                            return null;
                        }
                    }).filter(i => i !== null);

                    return { logs, data };
                } catch(e) {
                    logs.push("Global error: " + e.toString());
                    return { logs, error: e.toString() };
                }
            })()
        `);

        console.log("LOGS:", result.logs);
        console.log("DATA SAMPLE:", result.data ? result.data.slice(0, 2) : "none");
        fs.writeFileSync('scratch/ladder_debug_logs.json', JSON.stringify(result, null, 2));
        app.quit();
    }, 10000);
});
