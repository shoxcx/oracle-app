const scraper = require('../electron_app/scraper.cjs');

// Let's mock runBrowserTask to capture the callback's javascript code!
const originalRunBrowserTask = scraper.runBrowserTask;

scraper.runBrowserTask = async function(url, callback, options) {
    console.log("Mocked runBrowserTask called for URL:", url);
    const mockWin = {
        isDestroyed: () => false,
        webContents: {
            executeJavaScript: async (code) => {
                console.log("\n--- EXECUTED JAVASCRIPT CODE ---");
                console.log(code);
                console.log("--------------------------------\n");
                return "MOCK_SUCCESS";
            }
        }
    };
    try {
        await callback(mockWin);
    } catch(e) {
        console.error("Callback error:", e);
    }
};

console.log("Starting print_evaluated_string...");
scraper.getGlobalLadder('euw');
