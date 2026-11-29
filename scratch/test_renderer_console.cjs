const { app, BrowserWindow } = require('electron');
const scraper = require('../electron_app/scraper.cjs');

app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false });
    
    // Capture console messages from the renderer!
    win.webContents.on('console-message', (event, level, message, line, sourceId) => {
        console.log(`[RENDERER CONSOLE] Line ${line}: ${message} (${sourceId})`);
    });

    try {
        console.log("Starting scraper.getGlobalLadder('euw')...");
        const res = await scraper.getGlobalLadder('euw');
        console.log("Result length:", res ? res.length : "null");
    } catch(e) {
        console.error("Error caught:", e);
    } finally {
        app.quit();
    }
});
