const { app, BrowserWindow } = require('electron');
const fs = require('fs');

app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false });
    const url = 'https://www.leagueofgraphs.com/summoner/euw/Sheiden-1234/soloqueue';
    console.log("Loading url:", url);
    try {
        await win.loadURL(url);
        // Wait 5 seconds
        await new Promise(r => setTimeout(r, 5000));
        const html = await win.webContents.executeJavaScript('document.body.innerHTML');
        fs.writeFileSync('scratch/log_page.html', html);
        console.log("LOG PAGE HTML WRITTEN. Size:", html.length);
    } catch (e) {
        console.error("LOG PAGE ERROR:", e);
    } finally {
        app.quit();
    }
});
