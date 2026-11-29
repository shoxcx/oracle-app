const { app } = require('electron');
const scraper = require('../electron_app/scraper.cjs');
const fs = require('fs');
const path = require('path');

app.whenReady().then(async () => {
    const targetPath = path.join(__dirname, '../scraper_test_output.json');
    fs.writeFileSync(targetPath, JSON.stringify({ status: "started" }, null, 2));

    try {
        console.log("Testing scraper.getGlobalLadder('euw')...");
        fs.appendFileSync(targetPath, "\\nTesting getGlobalLadder...");
        
        const ladder = await scraper.getGlobalLadder('euw');
        console.log(`Ladder result count: ${ladder ? ladder.length : 'null'}`);
        fs.writeFileSync(targetPath, JSON.stringify({
            ladderCount: ladder ? ladder.length : null,
            ladderSample: ladder ? ladder.slice(0, 3) : null
        }, null, 2));

        console.log("Testing scraper.getRecentLPGains...");
        fs.appendFileSync(targetPath, "\\nTesting getRecentLPGains...");
        const gains = await scraper.getRecentLPGains('G2 SkewMond#3327', 'euw');
        console.log(`Gains result:`, gains);
        
        fs.appendFileSync(targetPath, "\\nGains result: " + JSON.stringify(gains, null, 2));

    } catch (e) {
        console.error("Test error:", e);
        fs.writeFileSync(targetPath, JSON.stringify({ error: e.toString(), stack: e.stack }, null, 2));
    } finally {
        app.quit();
    }
});
