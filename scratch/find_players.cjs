const fs = require('fs');
const cheerio = require('cheerio');

try {
    const html = fs.readFileSync('scratch/ugg_page.html', 'utf8');
    const $ = cheerio.load(html);
    
    const card = $('.match-history_match-card').first();
    console.log("Card HTML structure:");
    
    // Find all elements with class champion-face inside the first card
    const faces = card.find('.champion-face');
    console.log("Found champion-faces inside first card:", faces.length);
    
    faces.each((i, el) => {
        const parent = $(el).parent();
        const grandparent = parent.parent();
        const img = $(el).find('img');
        console.log(`Face ${i}:`);
        console.log(`  Img: alt="${img.attr('alt')}" src="${img.attr('src')}"`);
        console.log(`  Parent: name=${el.parent.name} class="${parent.attr('class')}" id="${parent.attr('id')}"`);
        console.log(`  Grandparent: name=${el.parent.parent.name} class="${grandparent.attr('class')}"`);
    });
} catch (e) {
    console.error(e);
}
