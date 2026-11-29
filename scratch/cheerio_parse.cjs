const fs = require('fs');
const cheerio = require('cheerio');

try {
    const html = fs.readFileSync('opgg.html', 'utf8');
    const $ = cheerio.load(html);
    
    console.log("Parsing rows in opgg.html with Cheerio...");
    
    const rows = $('tbody tr').slice(0, 5);
    rows.each((idx, row) => {
        console.log(`\n--- Row ${idx + 1} ---`);
        const cells = $(row).find('td');
        console.log(`Cells count: ${cells.length}`);
        
        cells.each((cIdx, cell) => {
            const text = $(cell).text().trim().replace(/\s+/g, ' ');
            const htmlSnippet = $(cell).html().substring(0, 300);
            console.log(`Cell ${cIdx}: Text="${text}" HTML="${htmlSnippet}"`);
        });
        
        // Try selector
        const nameLink = $(row).find('a[href*="/summoners/euw/"]');
        console.log(`NameLink exists: ${nameLink.length > 0}`);
        if (nameLink.length > 0) {
            console.log(`NameLink href: "${nameLink.attr('href')}" text: "${nameLink.text().trim()}"`);
        }
    });
    
} catch (e) {
    console.error("Error:", e);
}
