// components/PrinterSettingsModal.jsx
// Pure presentational component — all printer state and logic lives in
// usePrinter(); this just renders the list and forwards taps.

import React from 'react';
import { Modal, SafeAreaView, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';

const PrinterSettingsModal = ({ visible, printers, onSelectPrinter, onClose }) => (
    <Modal visible={visible} animationType="slide">
        <SafeAreaView style={styles.container}>
            <Text style={styles.title}>Select a Printer</Text>
            <FlatList
                data={printers}
                keyExtractor={(item) => item.inner_mac_address}
                renderItem={({ item }) => (
                    <TouchableOpacity
                        style={styles.printerItem}
                        onPress={() => onSelectPrinter(item.inner_mac_address)}
                    >
                        <Text style={styles.printerText}>
                            {item.device_name} ({item.inner_mac_address})
                        </Text>
                    </TouchableOpacity>
                )}
                ListEmptyComponent={<Text style={styles.noDeviceText}>No printers found.</Text>}
            />
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
        </SafeAreaView>
    </Modal>
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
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
        padding: 10,
        backgroundColor: 'black',
        borderRadius: 5,
        alignItems: 'center',
    },
    closeText: {
        color: '#fff',
        fontWeight: 'bold',
    },
});

export default PrinterSettingsModal;
