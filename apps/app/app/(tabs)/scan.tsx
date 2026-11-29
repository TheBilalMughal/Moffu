import { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator, Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { supabase } from '@/lib/supabase';

const SUPABASE_URL      = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

async function awardPoints(orgId: string) {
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

async function redeemPoints(orgId: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: 'Not signed in' };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/app-redeem-points`, {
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

const VIEWFINDER_SIZE = 256;

function ScanLine() {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, VIEWFINDER_SIZE - 2],
  });

  return (
    <Animated.View
      style={[styles.scanLine, { transform: [{ translateY }] }]}
    />
  );
}

type Mode = 'earn' | 'redeem';

export default function ScanPage() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned,    setScanned]        = useState(false);
  const [processing, setProcessing]     = useState(false);
  const [mode,       setMode]           = useState<Mode>('earn');

  if (!permission) {
    return <View className="flex-1 bg-surface dark:bg-[#111111]" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 bg-surface dark:bg-[#111111] items-center justify-center px-6" style={{ paddingTop: insets.top }}>
        <View className="w-20 h-20 rounded-2xl bg-surface-raised dark:bg-[#1A1A1A] items-center justify-center mb-6">
          <Feather name="camera" size={32} color="#6C55E8" />
        </View>
        <Text className="text-[#111827] dark:text-white text-2xl font-bold text-center mb-2">Camera Access Needed</Text>
        <Text className="text-[#6B7280] dark:text-white/50 text-base text-center mb-8">
          We need your camera to scan QR codes and earn points.
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          className="rounded-xl py-4 px-8 items-center"
          style={{ backgroundColor: '#6C55E8' }}
        >
          <Text className="text-white font-bold text-base">Allow Camera</Text>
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
      Alert.alert('Not a Moffu QR', 'This QR code is not from a Moffu business.', [
        { text: 'Try Again', onPress: () => setScanned(false) },
      ]);
      return;
    }

    if (mode === 'redeem') {
      const result = await redeemPoints(orgId);
      setProcessing(false);

      if (result.no_points) {
        Alert.alert('No Points', 'You have no points to redeem yet. Scan QR codes to earn points first.', [
          { text: 'Ok', onPress: () => setScanned(false) },
        ]);
        return;
      }
      if (result.already_pending) {
        Alert.alert('Already Pending', 'You already have a pending redemption at this business today.', [
          { text: 'Ok', onPress: () => setScanned(false) },
        ]);
        return;
      }
      if (result.error) {
        Alert.alert('Something Went Wrong', result.error, [
          { text: 'Try Again', onPress: () => setScanned(false) },
        ]);
        return;
      }

      Alert.alert(
        `${result.discount_pct}% Discount!`,
        `Show this code to the cashier:\n\n${result.code}\n\n${result.points_used} pts redeemed at ${result.business_name}`,
        [{ text: 'Done', onPress: () => setScanned(false) }],
      );
      return;
    }

    // Earn mode
    const result = await awardPoints(orgId);
    setProcessing(false);

    if (result.already_scanned) {
      Alert.alert('Already Scanned Today', 'You can only earn points from this business once per day.', [
        { text: 'Ok', onPress: () => setScanned(false) },
      ]);
      return;
    }
    if (result.error) {
      Alert.alert('Something Went Wrong', result.error, [
        { text: 'Try Again', onPress: () => setScanned(false) },
      ]);
      return;
    }

    Alert.alert(
      `+${result.awarded} Points!`,
      `Total: ${result.total_points} pts — ${result.tier} tier`,
      [{ text: 'Sweet', onPress: () => setScanned(false) }],
    );
  }

  const isRedeem = mode === 'redeem';

  return (
    <View style={StyleSheet.absoluteFill}>
      <CameraView
        style={StyleSheet.absoluteFill}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* Header */}
          <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.55)', paddingBottom: 0 }}>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>
              {isRedeem ? 'Use Your Discount' : 'Scan to Earn Points'}
            </Text>
            <Text style={{ color: '#fff', fontSize: 24, fontWeight: 'bold', marginBottom: 16 }}>Scan</Text>
          </View>
        </View>

        {/* Mode toggle — interactive, so NOT inside pointerEvents="none" */}
        <View
          style={{
            position: 'absolute',
            top: insets.top + 70,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
          pointerEvents="box-none"
        >
          <View style={styles.toggleContainer}>
            <TouchableOpacity
              onPress={() => setMode('earn')}
              style={[styles.toggleBtn, !isRedeem && styles.toggleActive]}
            >
              <Text style={[styles.toggleText, !isRedeem && styles.toggleTextActive]}>Earn Points</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode('redeem')}
              style={[styles.toggleBtn, isRedeem && styles.toggleActive]}
            >
              <Text style={[styles.toggleText, isRedeem && styles.toggleTextActive]}>Redeem Discount</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Dark overlay + viewfinder */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* Middle row */}
          <View style={{ flex: 1, flexDirection: 'row', marginTop: insets.top + 120 }}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
            <View style={{ width: VIEWFINDER_SIZE, height: VIEWFINDER_SIZE }}>
              {[
                { top: 0,    left: 0,  borderTopWidth: 3,    borderLeftWidth: 3  },
                { top: 0,    right: 0, borderTopWidth: 3,    borderRightWidth: 3 },
                { bottom: 0, left: 0,  borderBottomWidth: 3, borderLeftWidth: 3  },
                { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
              ].map((s, i) => (
                <View key={i} style={[{ position: 'absolute', width: 28, height: 28, borderColor: isRedeem ? '#10b981' : '#6C55E8' }, s]} />
              ))}
              <ScanLine />
            </View>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
          </View>

          {/* Footer */}
          <View style={{ backgroundColor: 'rgba(0,0,0,0.55)', paddingBottom: insets.bottom + 32, paddingTop: 24, alignItems: 'center', paddingHorizontal: 24, flex: 1, justifyContent: 'flex-start' }}>
            {processing ? (
              <>
                <ActivityIndicator color={isRedeem ? '#10b981' : '#6C55E8'} />
                <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, marginTop: 8 }}>
                  {isRedeem ? 'Redeeming Discount...' : 'Awarding Points...'}
                </Text>
              </>
            ) : (
              <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, textAlign: 'center' }}>
                {scanned
                  ? 'Processing...'
                  : isRedeem
                  ? 'Scan a business QR code to use your discount'
                  : 'Point your camera at a QR code'}
              </Text>
            )}
          </View>
        </View>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  scanLine: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 2,
    backgroundColor: '#6C55E8',
    opacity: 0.85,
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  toggleBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  toggleActive: {
    backgroundColor: '#6C55E8',
  },
  toggleText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '600',
  },
  toggleTextActive: {
    color: '#fff',
  },
});
