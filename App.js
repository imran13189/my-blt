import React, { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    View,
} from 'react-native';
import { WebView } from 'react-native-webview';

import { usePrinter } from './hooks/usePrinter';
import { useWebViewBackHandler } from './hooks/useWebViewBackHandler';
import { handleWebViewMessage } from './utils/webviewBridge';
import PrinterSettingsModal from './components/PrinterSettingsModal';

const POS_URL = 'https://nexbillpos.com/sales';

const INJECTED_NAV_LISTENER = `
    (function() {
        window.addEventListener('popstate', function() {
            window.ReactNativeWebView.postMessage('navigationStateChange');
        });
        window.addEventListener('load', function() {
            window.ReactNativeWebView.postMessage('navigationStateChange');
        });
        true;
    })();
`;

const App = () => {
    const [loading, setLoading] = useState(true);
    const webViewRef = useRef(null);

    const {
        printerList,
        settingsVisible,
        setSettingsVisible,
        selectPrinter,
        connectAndPrint,
        openSettings,
    } = usePrinter();

    useWebViewBackHandler(webViewRef);

    const onMessage = useCallback(
        (e) => {
            handleWebViewMessage(e.nativeEvent.data, {
                connectAndPrint,
                openSettings,
                webViewRef,
            });
        },
        [connectAndPrint, openSettings]
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.webViewContainer}>
                {loading && (
                    <ActivityIndicator size="large" color="#0000ff" style={styles.loadingIndicator} />
                )}
                <WebView
                    ref={webViewRef}
                    source={{ uri: POS_URL }}
                    javaScriptEnabled
                    domStorageEnabled
                    onMessage={onMessage}
                    onNavigationStateChange={(navState) => {
                        if (webViewRef.current) {
                            webViewRef.current.canGoBack = navState.canGoBack;
                        }
                    }}
                    onError={({ nativeEvent }) => console.warn('WebView error: ', nativeEvent)}
                    onHttpError={({ nativeEvent }) => console.warn('HTTP error: ', nativeEvent)}
                    style={styles.webView}
                    androidLayerType="hardware"
                    setSupportMultipleWindows={false}
                    onLoadEnd={() => setLoading(false)}
                    injectedJavaScript={INJECTED_NAV_LISTENER}
                />
            </View>

            <PrinterSettingsModal
                visible={settingsVisible}
                printers={printerList}
                onSelectPrinter={selectPrinter}
                onClose={() => setSettingsVisible(false)}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
        backgroundColor: '#fff',
    },
    webViewContainer: {
        flex: 1,
    },
    webView: {
        flex: 1,
    },
    loadingIndicator: {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: [{ translateX: -15 }, { translateY: -15 }],
        zIndex: 1,
    },
});

export default App;
