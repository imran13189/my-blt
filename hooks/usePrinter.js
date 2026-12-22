// hooks/usePrinter.js
// Owns everything related to the Bluetooth thermal printer: permissions,
// device discovery, connection state, printer selection persistence, and
// the actual print call. Nothing outside this hook needs to know how any
// of that works — components just call connectAndPrint(text).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BLEPrinter, COMMANDS } from 'react-native-thermal-receipt-printer-image-qr';
import { BleManager, State } from 'react-native-ble-plx';

const PRINTER_KEY = 'SELECTED_PRINTER';

// Font A = larger, clearer characters. Measured usable width on 58mm paper
// for this printer/font combo is 32 chars — see utils/receiptFormatter.js.
const PRINT_OPTS = {
    beep: false,
    cut: true,
    encoding: 'GBK',
    widthtimes: 1,
    heighttimes: 1,
};

export const usePrinter = () => {
    // BleManager must be created once, not on every render — a bare
    // `new BleManager()` in the component body was doing that before.
    const managerRef = useRef(null);
    if (!managerRef.current) {
        managerRef.current = new BleManager();
    }

    const [printerList, setPrinterList] = useState([]);
    const [selectedPrinter, setSelectedPrinter] = useState(null);
    const [connectedPrinterMac, setConnectedPrinterMac] = useState(null);
    const [settingsVisible, setSettingsVisible] = useState(false);

    const requestPermissions = useCallback(async () => {
        if (Platform.OS !== 'android') return;

        const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        const allGranted = Object.values(granted).every(
            (status) => status === PermissionsAndroid.RESULTS.GRANTED
        );
        if (!allGranted) {
            Alert.alert('Permissions Required', 'Please enable Bluetooth permissions.');
        }
    }, []);

    const loadPrinterList = useCallback(async () => {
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
    }, []);

    const promptEnableBluetooth = useCallback(() => {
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
    }, []);

    const init = useCallback(async () => {
        await requestPermissions();

        managerRef.current.onStateChange((state) => {
            if (state === State.PoweredOn) {
                loadPrinterList();
            } else {
                promptEnableBluetooth();
            }
        }, true);
    }, [requestPermissions, loadPrinterList, promptEnableBluetooth]);

    useEffect(() => {
        init();
        const manager = managerRef.current;
        return () => manager.destroy();
        // init is stable across renders (all its deps are useCallback'd),
        // so this only needs to run once on mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const selectPrinter = useCallback(async (mac) => {
        setSelectedPrinter(mac);
        await AsyncStorage.setItem(PRINTER_KEY, mac);
        setSettingsVisible(false);
        Alert.alert('Printer Selected', `Printer with MAC ${mac} is now selected.`);
    }, []);

    const connectAndPrint = useCallback(async (text) => {
        try {
            if (!selectedPrinter) throw new Error('No printer selected.');

            if (connectedPrinterMac !== selectedPrinter) {
                await BLEPrinter.connectPrinter(selectedPrinter);
                setConnectedPrinterMac(selectedPrinter);
            }

            await BLEPrinter.printBill(
                `${COMMANDS.TEXT_FORMAT.TXT_FONT_A}${text}\n`,
                PRINT_OPTS
            );

            Alert.alert('Success', 'Printed successfully!');
        } catch (err) {
            Alert.alert('Print Error', err.message || 'Failed to print');
        }
    }, [selectedPrinter, connectedPrinterMac]);

    const openSettings = useCallback(async () => {
        await init();
        setSettingsVisible(true);
    }, [init]);

    return {
        printerList,
        settingsVisible,
        setSettingsVisible,
        selectPrinter,
        connectAndPrint,
        openSettings,
    };
};
