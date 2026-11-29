const fs = require('fs');
const cheerio = require('cheerio');

try {
    const html = fs.readFileSync('scratch/ugg_page.html', 'utf8');
    const $ = cheerio.load(html);
    
    console.log("TITLE:", $('title').text().trim());
    console.log("Match card count:", $('.match-history_match-card').length);
    
    // Look at first card
    const card = $('.match-history_match-card').first();
    if (card.length > 0) {
        console.log("--- First Card Elements ---");
        console.log("victory/defeat class:", card.attr('class'));
        console.log("KDA totals text:", card.find('.KDA-totals').text().trim());
        console.log("LP diff text:", card.find('.lp-diff-container').text().trim());
        console.log("Queue type text:", card.find('.queue-type').text().trim());
        
        // Find team-players or similar classes
        console.log("team-players class count:", card.find('.team-players').length);
        console.log("champion-face class count:", card.find('.champion-face').length);
        console.log("All image classes inside card:");
        card.find('img').each((i, img) => {
            console.log(`  Img ${i}: src="${$(img).attr('src')}" alt="${$(img).attr('alt')}" class="${$(img).attr('class')}"`);
        });
        
        // Let's print outerHTML of the match players block to see how they are structured now!
        // We can look for player list containers
        const playersContainer = card.find('.players-list, .team-players, .players, div[class*="player"]');
        console.log("Found player containers:", playersContainer.length);
        playersContainer.each((i, el) => {
            console.log(`  Container ${i}: class="${$(el).attr('class')}"`);
        });
    } else {
        console.log("No match card found!");
    }
} catch (e) {
    console.error("Parse Error:", e);
}
