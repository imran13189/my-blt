// hooks/useWebViewBackHandler.js
// Routes the Android hardware back button into the WebView's own history
// first, and only exits the app once there's nowhere left to go back to.

import { useEffect } from 'react';
import { BackHandler } from 'react-native';

export const useWebViewBackHandler = (webViewRef) => {
    useEffect(() => {
        const backAction = () => {
            if (webViewRef.current?.canGoBack) {
                webViewRef.current.injectJavaScript(`
                    (function() {
                        if (window.history && window.history.length > 1) {
                            window.history.back();
                            return true;
                        }
                        return false;
                    })();
                `);
                return true;
            }
            BackHandler.exitApp();
            return true;
        };

        const subscription = BackHandler.addEventListener('hardwareBackPress', backAction);
        return () => subscription.remove();
    }, [webViewRef]);
};
