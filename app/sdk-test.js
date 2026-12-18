
window.addEventListener("load", async function () {
    const output = document.getElementById("result");

    function log(message) {
        console.log("[SDK TEST]", message);
        output.textContent += "\n" + message;
    }

    output.textContent = "Page loaded.";

    log("URL: " + window.location.href);
    log("Referrer: " + document.referrer);
    log("Inside iframe: " + (window.self !== window.top));
    log("ZOHO available: " + !!window.ZOHO);
    log("embeddedApp available: " + !!window.ZOHO?.embeddedApp);
    log("People API available: " + !!window.ZOHO?.People?.API);

    try {
        log("Calling embeddedApp.init()...");

        await ZOHO.embeddedApp.init();

        log("SUCCESS: SDK INITIALISED.");

        const user = await ZOHO.People.API.getCurrUserInfo();

        log("USER API SUCCESS:");
        log(JSON.stringify(user, null, 2));

    } catch (error) {
        log("SDK ERROR: " + (error?.message || String(error)));
        console.error(error);
    }
});
