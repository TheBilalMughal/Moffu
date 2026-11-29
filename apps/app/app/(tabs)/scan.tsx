import { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { supabase } from '@/lib/supabase';

const SUPABASE_URL     = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

async function awardPoints(orgId: string): Promise<{ awarded?: number; total_points?: number; tier?: string; error?: string; already_scanned?: boolean }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: 'Not signed in' };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/app-award-points`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ org_id: orgId }),
  });
  return res.json();
}

function extractOrgId(data: string): string | null {
  const stripped = data.replace('moffu_org_', '').trim();
  const uuidRe   = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRe.test(stripped) ? stripped : null;
}

export default function ScanPage() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned,    setScanned]        = useState(false);
  const [processing, setProcessing]     = useState(false);

  if (!permission) {
    return <View className="flex-1 bg-[#111111]" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 bg-[#111111] items-center justify-center px-6" style={{ paddingTop: insets.top }}>
        <View className="w-20 h-20 rounded-2xl bg-[#1A1A1A] items-center justify-center mb-6">
          <Feather name="camera" size={32} color="rgba(255,255,255,0.4)" />
        </View>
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

  async function handleBarCodeScanned({ data }: { type: string; data: string }) {
    if (scanned || processing) return;
    setScanned(true);
    setProcessing(true);

    const orgId = extractOrgId(data);
    if (!orgId) {
      setProcessing(false);
      Alert.alert('not a moffu QR', 'this QR code is not from a moffu business.', [
        { text: 'try again', onPress: () => setScanned(false) },
      ]);
      return;
    }

    const result = await awardPoints(orgId);
    setProcessing(false);

    if (result.already_scanned) {
      Alert.alert('already scanned today', 'you can only earn points from this business once per day.', [
        { text: 'ok', onPress: () => setScanned(false) },
      ]);
      return;
    }

    if (result.error) {
      Alert.alert('something went wrong', result.error, [
        { text: 'try again', onPress: () => setScanned(false) },
      ]);
      return;
    }

    Alert.alert(
      `+${result.awarded} points!`,
      `total: ${result.total_points} pts — ${result.tier} tier`,
      [{ text: 'sweet', onPress: () => setScanned(false) }],
    );
  }

  return (
    <View className="flex-1 bg-[#111111]">
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
      >
        {/* Header overlay */}
        <View style={{ paddingTop: insets.top + 16 }} className="px-5">
          <Text className="text-white/70 text-sm">scan to earn points</Text>
          <Text className="text-white text-2xl font-bold">scan</Text>
        </View>

        {/* Viewfinder frame */}
        <View className="flex-1 items-center justify-center">
          <View className="w-64 h-64 relative" style={{ borderColor: '#6C55E8' }}>
            {[
              { top: 0,    left: 0,  borderTopWidth: 3,    borderLeftWidth: 3  },
              { top: 0,    right: 0, borderTopWidth: 3,    borderRightWidth: 3 },
              { bottom: 0, left: 0,  borderBottomWidth: 3, borderLeftWidth: 3  },
              { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
            ].map((style, i) => (
              <View key={i} style={[{ position: 'absolute', width: 28, height: 28, borderColor: '#6C55E8' }, style]} />
            ))}
          </View>

          {processing ? (
            <View className="mt-6 items-center gap-2">
              <ActivityIndicator color="#6C55E8" />
              <Text className="text-white/60 text-sm">awarding points...</Text>
            </View>
          ) : (
            <Text className="text-white/60 text-sm mt-6 text-center px-8">
              {scanned ? 'processing...' : 'point your camera at a QR code'}
            </Text>
          )}
        </View>

        {/* Bottom hint */}
        <View className="px-5 pb-8 items-center">
          <Text className="text-white/40 text-xs text-center">
            scan QR codes at participating businesses to earn points
          </Text>
        </View>
      </CameraView>
    </View>
  );
}
