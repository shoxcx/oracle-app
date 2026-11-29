const fs = require('fs');
const cheerio = require('cheerio');

try {
    const html = fs.readFileSync('scratch/ugg_page.html', 'utf8');
    const $ = cheerio.load(html);
    
    const card = $('.match-history_match-card').first();
    const entry = card.find('.summoner-entry').first();
    
    console.log("ENTRY HTML:");
    console.log(entry.html());
} catch (e) {
    console.error(e);
}
