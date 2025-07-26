import React, { useEffect, useState } from 'react';
import {
    Alert,
    PermissionsAndroid,
    Platform,
    SafeAreaView,
    StatusBar,
    View,
    StyleSheet 
} from 'react-native';
import { WebView } from 'react-native-webview';
import {
    BLEPrinter,
    COMMANDS,
} from 'react-native-thermal-receipt-printer-image-qr';

const App = () => {
    const [printerList, setPrinterList] = useState([]);
    const [connectedPrinterMac, setConnectedPrinterMac] = useState(null);

    useEffect(() => {
        const init = async () => {
            await requestPermissions();
            try {
                BLEPrinter.init();
                const devices = await BLEPrinter.getDeviceList();

                if (devices.length === 0) {
                    Alert.alert('No Devices', 'No Bluetooth printers found.');
                } else {
                    setPrinterList(devices);
                    const names = devices
                        .map(d => `${d.device_name} (${d.inner_mac_address})`)
                        .join('\n');
                    Alert.alert('Found Printers', names);
                }
            } catch (err) {
                Alert.alert('Error', err.message || 'Failed to initialize printer');
            }
        };
        init();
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
            if (!connectedPrinterMac) {
                if (printerList.length === 0) throw new Error('No available devices');

                const mac = printerList[0].inner_mac_address;
                await BLEPrinter.connectPrinter('66:32:A6:70:90:3F');
                setConnectedPrinterMac('66:32:A6:70:90:3F');
            }

            const opts = { beep: false, cut: false, encoding: 'GBK',widthtimes: 1,heighttimes: 1 };
  
            await BLEPrinter.printText(`${COMMANDS.TEXT_FORMAT.TXT_FONT_A}${text}\n`, opts);
            await BLEPrinter.printBill(`${COMMANDS.TEXT_FORMAT.TXT_FONT_A}Thank you!\n`, opts);

            Alert.alert('Success', 'Printed successfully!');
        } catch (err) {
            Alert.alert('Print Error', err.message || 'Failed to print');
        }
    };

    const onMessage = async (e) => {
        const msg = e.nativeEvent.data;
       
            await connectAndPrint(msg);
        
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <WebView
                source={{ uri: 'https://nexbillpos.com' }}
                javaScriptEnabled
                domStorageEnabled
                onMessage={onMessage}
                style={styles.webView}
                androidLayerType="hardware"
                setSupportMultipleWindows={false}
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
  webView: {
    flex: 1,
  },
});


export default App;
