import React, { useEffect, useState, useRef } from 'react';
import {
    Alert,
    PermissionsAndroid,
    Platform,
    SafeAreaView,
    StatusBar,
    View,
    Text,
    TouchableOpacity,
    FlatList,
    StyleSheet,
    Modal,
    Linking,
    BackHandler,
    ActivityIndicator
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView } from 'react-native-webview';
import {
    BLEPrinter,
    COMMANDS,
} from 'react-native-thermal-receipt-printer-image-qr';
import { BleManager, State } from 'react-native-ble-plx';


const PRINTER_KEY = 'SELECTED_PRINTER';

const App = () => {
      const [loading, setLoading] = useState(true);
    const [printerList, setPrinterList] = useState([]);
    const [connectedPrinterMac, setConnectedPrinterMac] = useState(null);
    const [selectedPrinter, setSelectedPrinter] = useState(null);
    const [settingsVisible, setSettingsVisible] = useState(false);
    const webViewRef = useRef(null);

  const manager = new BleManager();

const init = async () => {
    await requestPermissions();

    manager.onStateChange((state) => {
        if (state === State.PoweredOn) {
            initializePrinterList();
        } else {
            Alert.alert(
                'Bluetooth Disabled',
                'Please enable Bluetooth to use the printer.',
                [
                    {
                        text: 'Open Settings',
                        onPress: () => {
                            if (Platform.OS === 'android') {
                                Linking.openSettings();
                            } else {
                                Linking.openURL('App-Prefs:root=Bluetooth');
                            }
                        },
                    },
                    { text: 'Cancel', style: 'cancel' },
                ]
            );
        }
    }, true);
};

const initializePrinterList = async () => {
    try {
        BLEPrinter.init();
        const devices = await BLEPrinter.getDeviceList();
        setPrinterList(devices);

        const savedMac = await AsyncStorage.getItem(PRINTER_KEY);
        if (savedMac) {
            setSelectedPrinter(savedMac);
        }

        if (devices.length === 0) {
            Alert.alert('No Devices', 'No Bluetooth printers found.');
        }
    } catch (err) {
        Alert.alert('Error', err.message || 'Failed to initialize printer');
    }
};

useEffect(() => {
   init();
    return () => manager.destroy(); // Cleanup
}, []);

useEffect(() => {
    const backAction = async () => {
        if (webViewRef.current && webViewRef.current.canGoBack) {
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

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);

    return () => backHandler.remove();
}, []);


    const requestPermissions = async () => {
        if (Platform.OS === 'android') {
            const granted = await PermissionsAndroid.requestMultiple([
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
                PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            ]);
            const allGranted = Object.values(granted).every(
                status => status === PermissionsAndroid.RESULTS.GRANTED
            );
            if (!allGranted) {
                Alert.alert('Permissions Required', 'Please enable Bluetooth permissions.');
            }
        }
    };

    const connectAndPrint = async (text) => {
        try {
            const mac = selectedPrinter;
            if (!mac) throw new Error('No printer selected.');

            if (connectedPrinterMac !== mac) {
                await BLEPrinter.connectPrinter(mac);
                setConnectedPrinterMac(mac);
            }

            const opts = {
                beep: false,
                cut: false,
                encoding: 'GBK',
                widthtimes: 1,
                heighttimes: 1,
            };

            await BLEPrinter.printText(`${COMMANDS.TEXT_FORMAT.TXT_FONT_A}${text}\n`, opts);
            await BLEPrinter.printBill(`${COMMANDS.TEXT_FORMAT.TXT_FONT_A}Thank you!\n`, opts);

            Alert.alert('Success', 'Printed successfully!');
        } catch (err) {
            Alert.alert('Print Error', err.message || 'Failed to print');
        }
    };

    const onMessage = async (e) => {
        const msg = e.nativeEvent.data;

        if (msg === 'OPEN_SETTINGS') {
            init();
            setSettingsVisible(true);
        } else if (msg === 'navigationStateChange') {
            // Check if we can actually go back
            if (webViewRef.current) {
                webViewRef.current.injectJavaScript(`
                    (function() {
                        window.ReactNativeWebView.postMessage('canGoBack:' + (window.history.length > 1));
                    })();
                `);
            }
        } else if (msg.startsWith('canGoBack:')) {
            const canGoBack = msg.split(':')[1] === 'true';
            if (webViewRef.current) {
                webViewRef.current.canGoBack = canGoBack;
            }
        } else {
            await connectAndPrint(msg);
        }
    };


    const selectPrinter = async (mac) => {
        setSelectedPrinter(mac);
        await AsyncStorage.setItem(PRINTER_KEY, mac);
        setSettingsVisible(false);
        Alert.alert('Printer Selected', `Printer with MAC ${mac} is now selected.`);
    };

    const renderPrinterItem = ({ item }) => (
        <TouchableOpacity
            style={styles.printerItem}
            onPress={() => selectPrinter(item.inner_mac_address)}
        >
            <Text style={styles.printerText}>
                {item.device_name} ({item.inner_mac_address})
            </Text>
        </TouchableOpacity>
    );

    return (
      <SafeAreaView style={styles.safeArea}>
            {/* WebView */}
            <View style={{ flex: 1 }}>
                {loading && (
                    <ActivityIndicator
                        size="large"
                        color="#0000ff"
                        style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: [{ translateX: -15 }, { translateY: -15 }],
                            zIndex: 1,
                        }}
                    />
                )}
                <WebView
                    ref={webViewRef}
                    source={{ uri: 'https://nexbillpos.com/sales' }}
                    javaScriptEnabled
                    domStorageEnabled
                    onMessage={onMessage}
                    onNavigationStateChange={(navState) => {
                        webViewRef.current.canGoBack = navState.canGoBack;
                    }}
                    style={{ flex: 1 }}
                    androidLayerType="hardware"
                    setSupportMultipleWindows={false}
                    onLoadEnd={() => setLoading(false)}
                    injectedJavaScript={`
                        (function() {
                            window.addEventListener('popstate', function() {
                                window.ReactNativeWebView.postMessage('navigationStateChange');
                            });
                            window.addEventListener('load', function() {
                                window.ReactNativeWebView.postMessage('navigationStateChange');
                            });
                            true;
                        })();
                    `}
                />
            </View>

            {/* Settings Modal */}
            <Modal visible={settingsVisible} animationType="slide">
                <SafeAreaView style={{ flex: 1, padding: 20 }}>
                    <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Select a Printer</Text>
                    <FlatList
                        data={printerList}
                        keyExtractor={item => item.inner_mac_address}
                        renderItem={renderPrinterItem}
                        ListEmptyComponent={
                            <Text>No printers found.</Text>
                        }
                    />
                    <TouchableOpacity
                        style={{
                            marginTop: 20,
                            padding: 10,
                            backgroundColor: 'black',
                            borderRadius: 5,
                            alignItems: 'center',
                        }}
                        onPress={() => setSettingsVisible(false)}
                    >
                        <Text style={{ color: 'white' }}>Close</Text>
                    </TouchableOpacity>
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
        backgroundColor: '#fff',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 10,
        backgroundColor: '#f2f2f2',
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    settingsButton: {
        padding: 8,
        backgroundColor: '#007AFF',
        borderRadius: 5,
    },
    settingsText: {
        color: '#fff',
        fontWeight: 'bold',
    },
    webView: {
        flex: 1,
    },
    modalContainer: {
        flex: 1,
        padding: 20,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 10,
    },
    printerItem: {
        padding: 15,
        borderBottomColor: '#ccc',
        borderBottomWidth: 1,
    },
    printerText: {
        fontSize: 16,
    },
    noDeviceText: {
        textAlign: 'center',
        marginTop: 20,
        fontSize: 16,
        color: 'gray',
    },
    closeButton: {
        marginTop: 20,
        padding: 15,
        backgroundColor: '#ff3b30',
        borderRadius: 5,
        alignItems: 'center',
    },
    closeText: {
        color: '#fff',
        fontWeight: 'bold',
    },
});

export default App;
