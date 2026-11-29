const fs = require('fs');
const cheerio = require('cheerio');

try {
    const html = fs.readFileSync('scratch/log_page.html', 'utf8');
    const $ = cheerio.load(html);
    
    console.log("TITLE:", $('title').text().trim());
    console.log("RecentGamesTable count:", $('.recentGamesTable').length);
    console.log("Any table count:", $('table').length);
    
    // List class names of all tables
    $('table').each((i, el) => {
        console.log(`Table ${i}: class="${$(el).attr('class')}" id="${$(el).attr('id')}"`);
    });
    
    // Search for some elements like victoryDefeatText or any games
    console.log("victoryDefeatText count:", $('.victoryDefeatText').length);
    console.log("gameDuration count:", $('.gameDuration').length);
    console.log("kills count:", $('.kills').length);
    
    // Check if there is some other text or if it's a GDPR / challenge page
    if (html.includes("Challenge") || html.includes("Cloudflare")) {
        console.log("Page contains Cloudflare/Challenge!");
    } else {
        console.log("No Cloudflare/Challenge text found in HTML!");
    }
} catch (e) {
    console.error("Parse Error:", e);
}
