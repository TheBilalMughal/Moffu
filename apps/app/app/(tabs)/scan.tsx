import { useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';

export default function ScanPage() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  if (!permission) {
    return <View className="flex-1 bg-surface" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 bg-surface items-center justify-center px-6" style={{ paddingTop: insets.top }}>
        <Text className="text-5xl mb-4">📷</Text>
        <Text className="text-white text-2xl font-bold text-center mb-2">camera access needed</Text>
        <Text className="text-white/50 text-base text-center mb-8">
          we need your camera to scan QR codes and earn points.
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          className="rounded-xl py-4 px-8 items-center"
          style={{ backgroundColor: '#6C55E8' }}
        >
          <Text className="text-white font-bold text-base">allow camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  function handleBarCodeScanned({ type, data }: { type: string; data: string }) {
    if (scanned) return;
    setScanned(true);
    Alert.alert(
      'qr scanned! 🎉',
      `nice. processing your points...`,
      [{ text: 'scan again', onPress: () => setScanned(false) }],
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
      >
        {/* Header overlay */}
        <View style={{ paddingTop: insets.top + 16 }} className="px-5">
          <Text className="text-white/70 text-sm">scan to earn points</Text>
          <Text className="text-white text-2xl font-bold">scan ⊕</Text>
        </View>

        {/* Viewfinder frame */}
        <View className="flex-1 items-center justify-center">
          <View
            className="w-64 h-64 relative"
            style={{ borderColor: '#6C55E8' }}
          >
            {/* Corner brackets */}
            {[
              { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
              { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
              { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
              { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
            ].map((style, i) => (
              <View key={i} style={[{ position: 'absolute', width: 28, height: 28, borderColor: '#6C55E8' }, style]} />
            ))}
          </View>

          <Text className="text-white/60 text-sm mt-6 text-center px-8">
            {scanned ? 'processing...' : 'point your camera at a QR code'}
          </Text>
        </View>

        {/* Bottom hint */}
        <View className="px-5 pb-8 items-center">
          <Text className="text-white/40 text-xs text-center">
            scan QR codes at participating businesses to earn points 🏆
          </Text>
        </View>
      </CameraView>
    </View>
  );
}
