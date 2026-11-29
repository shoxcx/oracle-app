const { app, BrowserWindow } = require('electron');
const fs = require('fs');

app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false, webPreferences: { webSecurity: false } });
    const url = 'https://u.gg/lol/profile/euw1/Sheiden-1234/match-history?queueType=ranked_solo_5x5';
    console.log("Loading url:", url);
    try {
        await win.loadURL(url);
        // Wait 8 seconds for client side React rendering
        await new Promise(r => setTimeout(r, 8000));
        const html = await win.webContents.executeJavaScript('document.body.innerHTML');
        fs.writeFileSync('scratch/ugg_page.html', html);
        console.log("UGG HTML DUMP WRITTEN. Size:", html.length);
    } catch (e) {
        console.error("UGG DUMP ERROR:", e);
    } finally {
        app.quit();
    }
});
