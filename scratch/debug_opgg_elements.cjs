const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(async () => {
    const targetPath = path.join(__dirname, '../opgg_debug_info.json');
    fs.writeFileSync(targetPath, JSON.stringify({ status: "started" }, null, 2));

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
                        return "CLICKED";
                    }
                    return "NOT_FOUND";
                })()
            `);
        } catch(e) {
            fs.appendFileSync(targetPath, "\\nConsent error: " + e.toString());
        }
    }, 2000);

    // Wait and run analysis
    setTimeout(async () => {
        try {
            const info = await win.webContents.executeJavaScript(`
                (() => {
                    const results = {};
                    results.title = document.title;
                    results.hasTable = !!document.querySelector('table');
                    results.tablesCount = document.querySelectorAll('table').length;
                    results.hasTbody = !!document.querySelector('tbody');
                    results.hasTr = !!document.querySelector('tr');
                    
                    results.allTables = Array.from(document.querySelectorAll('table')).map(t => ({
                        id: t.id,
                        className: t.className,
                        headers: Array.from(t.querySelectorAll('th')).map(h => h.innerText.trim())
                    }));
                    
                    results.bodyClasses = document.body.className;
                    results.outerHTMLSnippet = document.body.outerHTML.substring(0, 1000);
                    results.innerTextSnippet = document.body.innerText ? document.body.innerText.substring(0, 1000) : "No inner text";
                    
                    const links = Array.from(document.querySelectorAll('a')).map(a => a.href).filter(h => h.includes('summoner'));
                    results.summonerLinks = links.slice(0, 10);
                    
                    return results;
                })()
            `);
            fs.writeFileSync(targetPath, JSON.stringify(info, null, 2));
        } catch(err) {
            fs.writeFileSync(targetPath, JSON.stringify({ error: err.toString() }, null, 2));
        } finally {
            app.quit();
        }
    }, 10000);
});
