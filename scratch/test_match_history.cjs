const { app } = require('electron');
const scraper = require('../electron_app/scraper.cjs');
const fs = require('fs');

app.whenReady().then(async () => {
    try {
        console.log("Testing scraper.getMatchHistory('Sheiden#1234', 'euw')...");
        const result = await scraper.getMatchHistory('ext~Sheiden#1234~euw', 'euw');
        console.log("MATCH HISTORY RESULT:", JSON.stringify(result, null, 2).substring(0, 1000));
        fs.writeFileSync('scratch/match_history_output.json', JSON.stringify(result, null, 2));
    } catch (e) {
        console.error("Match History Test Error:", e);
        fs.writeFileSync('scratch/match_history_output.json', JSON.stringify({ error: e.toString(), stack: e.stack }));
    } finally {
        app.quit();
    }
});
