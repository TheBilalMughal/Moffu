import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { Link } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { signInWithEmail, signInWithGoogle } from '@/lib/auth';

function GoogleIcon() {
  return (
    <View className="w-5 h-5 rounded-full bg-white items-center justify-center mr-2">
      <Text className="text-xs font-bold" style={{ color: '#4285F4' }}>G</Text>
    </View>
  );
}

export default function LoginPage() {
  const [email,    setEmail]    = useState('');
  const [pass,     setPass]     = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [gLoading, setGLoading] = useState(false);

  const canSubmit = email.includes('@') && pass.length >= 6 && !loading;

  async function handleLogin() {
    if (!canSubmit) return;
    setLoading(true);
    const { error } = await signInWithEmail(email, pass);
    setLoading(false);
    if (error) Alert.alert("wrong email or password 🔐", error.message);
  }

  async function handleGoogle() {
    setGLoading(true);
    const { error } = await signInWithGoogle();
    setGLoading(false);
    if (error) Alert.alert('google signin failed 😔', error.message);
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-6 pt-16 pb-10"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View className="mb-8">
          <Text className="text-4xl font-bold text-white mb-1">welcome back ✌️</Text>
          <Text className="text-base text-white/50">your points are waiting.</Text>
        </View>

        {/* Google */}
        <TouchableOpacity
          onPress={handleGoogle}
          disabled={gLoading}
          className="flex-row items-center justify-center bg-surface-raised border border-surface-border rounded-xl py-3.5 mb-5"
        >
          {gLoading
            ? <ActivityIndicator size="small" color="#ffffff" />
            : (
              <>
                <GoogleIcon />
                <Text className="text-white font-semibold text-base">sign in with Google</Text>
              </>
            )
          }
        </TouchableOpacity>

        {/* Divider */}
        <View className="flex-row items-center mb-5 gap-3">
          <View className="flex-1 h-px bg-surface-border" />
          <Text className="text-white/30 text-sm">or</Text>
          <View className="flex-1 h-px bg-surface-border" />
        </View>

        {/* Email */}
        <View className="mb-4">
          <Text className="text-white/60 text-xs font-medium mb-1.5 uppercase tracking-wider">email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor="#ffffff30"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base"
          />
        </View>

        {/* Password */}
        <View className="mb-2">
          <Text className="text-white/60 text-xs font-medium mb-1.5 uppercase tracking-wider">password</Text>
          <View className="relative">
            <TextInput
              value={pass}
              onChangeText={setPass}
              placeholder="your secret sauce"
              placeholderTextColor="#ffffff30"
              secureTextEntry={!showPass}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
              className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base pr-12"
            />
            <TouchableOpacity
              onPress={() => setShowPass(s => !s)}
              className="absolute right-4 top-3.5"
            >
              <Feather name={showPass ? 'eye-off' : 'eye'} size={18} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Forgot password */}
        <View className="items-end mb-6">
          <TouchableOpacity>
            <Text className="text-brand-400 text-sm">forgot it?</Text>
          </TouchableOpacity>
        </View>

        {/* Submit */}
        <TouchableOpacity
          onPress={handleLogin}
          disabled={!canSubmit}
          className="rounded-xl py-4 items-center justify-center mb-5"
          style={{ backgroundColor: canSubmit ? '#6C55E8' : '#2A2A2A' }}
        >
          {loading
            ? <ActivityIndicator size="small" color="#ffffff" />
            : <Text className="text-white font-bold text-base">sign in</Text>
          }
        </TouchableOpacity>

        {/* Signup link */}
        <View className="flex-row justify-center">
          <Text className="text-white/40 text-sm">new here? </Text>
          <Link href="/(auth)/signup">
            <Text className="text-brand-400 text-sm font-semibold">create account</Text>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
