const { app, BrowserWindow } = require('electron');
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
            const data = await win.webContents.executeJavaScript(`
                (() => {
                    const clean = t => t ? t.innerText.trim() : "";
                    
                    const table = document.querySelector('table');
                    if (!table) return [];

                    const rows = Array.from(table.querySelectorAll('tbody tr')).slice(0, 100);

                    return rows.map((row, idx) => {
                        const cells = Array.from(row.querySelectorAll('td'));
                        if (cells.length < 3) return null;

                        const nameLink = cells[1] ? cells[1].querySelector('a') : null;
                        if (!nameLink) return null;

                        const fullName = clean(nameLink);
                        const searchName = fullName;
                        
                        const lpText = clean(cells[3]);
                        const lp = parseInt(lpText.replace(/[^0-9]/g, '')) || 0;

                        let statsText = '';
                        for (let i = cells.length - 1; i >= 0; i--) {
                            const cText = clean(cells[i]);
                            if (cText.match(/[0-9]+[%WVL]/i)) {
                                statsText = cText;
                                break;
                            }
                        }
                        if (!statsText) statsText = clean(cells[cells.length - 1]) || '';
                        
                        statsText = statsText.replace(/,/g, '').replace(/[ \\t\\r\\n]+/g, ' '); 
                        const nums = statsText.match(/[0-9]+/g);
                        
                        const wins = (nums && nums.length > 0) ? parseInt(nums[0]) : 0;
                        const losses = (nums && nums.length > 1) ? parseInt(nums[1]) : 0;

                        let iconId = Math.floor(Math.random() * 50) + 1;
                        const img = row.querySelector('img[src*="profileIcon"], img[src*="profile_icons"], img[src*="profile_icon"]');
                        if (img && img.src) {
                            const idNums = img.src.match(/[0-9]+/g);
                            if (idNums && idNums.length > 0) {
                                iconId = parseInt(idNums[idNums.length - 1]);
                            }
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
                    }).filter(i => i !== null);
                })()
            `);
            fs.writeFileSync('scratch/fixed_ladder_output.json', JSON.stringify(data, null, 2));
            console.log("FIXED LADDER SUCCESS. Entry count:", data.length);
        } catch(err) {
            console.error("FIXED LADDER ERROR:", err);
            fs.writeFileSync('scratch/fixed_ladder_output.json', JSON.stringify({ error: err.toString(), stack: err.stack }, null, 2));
        } finally {
            app.quit();
        }
    }, 10000);
});
