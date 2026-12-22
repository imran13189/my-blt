// utils/webviewBridge.js
// Single entry point for every message the web POS sends via
// window.ReactNativeWebView.postMessage. Keeps App.js free of parsing/
// routing logic — it just wires this function to onMessage.

import { buildReceiptText } from './receiptFormatter';

export const handleWebViewMessage = async (raw, { connectAndPrint, openSettings, webViewRef }) => {
    let parsed = null;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Not JSON — fall through to the string-based handling below.
    }

    if (parsed?.type) {
        await handleJsonMessage(parsed, { connectAndPrint, openSettings });
        return;
    }

    if (raw === 'OPEN_SETTINGS') {
        await openSettings();
        return;
    }

    if (raw === 'navigationStateChange') {
        webViewRef.current?.injectJavaScript(`
            (function() {
                window.ReactNativeWebView.postMessage('canGoBack:' + (window.history.length > 1));
            })();
        `);
        return;
    }

    if (raw.startsWith('canGoBack:')) {
        const canGoBack = raw.split(':')[1] === 'true';
        if (webViewRef.current) {
            webViewRef.current.canGoBack = canGoBack;
        }
        return;
    }

    // Anything else is treated as pre-formatted receipt text sent directly
    // from the web app (bypasses buildReceiptText entirely).
    await connectAndPrint(raw);
};

const handleJsonMessage = async (parsed, { connectAndPrint, openSettings }) => {
    // NOTE: the previous version hardcoded the action to 'PRINT' regardless
    // of parsed.type, which meant every JSON message — including future
    // OPEN_SETTINGS-via-JSON messages — was treated as a print job. This
    // now correctly routes on the message's own type.
    switch (parsed.type) {
        case 'PRINT': {
            const receiptText = buildReceiptText(parsed);
            await connectAndPrint(receiptText);
            break;
        }

        case 'OPEN_SETTINGS':
            await openSettings();
            break;

        default:
            console.warn('Unknown JSON message type:', parsed.type);
    }
};
