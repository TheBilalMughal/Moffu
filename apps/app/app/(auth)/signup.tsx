import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { signUpWithEmail, signInWithGoogle } from '@/lib/auth';

function GoogleIcon() {
  // Inline SVG-like via text — using simple "G" styled
  return (
    <View className="w-5 h-5 rounded-full bg-white items-center justify-center mr-2">
      <Text className="text-xs font-bold" style={{ color: '#4285F4' }}>G</Text>
    </View>
  );
}

export default function SignupPage() {
  const router = useRouter();
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [phone,    setPhone]    = useState('');
  const [pass,     setPass]     = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [gLoading, setGLoading] = useState(false);

  const errors = {
    name:    name.trim().length > 0 && name.trim().length < 2,
    email:   email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    pass:    pass.length > 0 && pass.length < 8,
    confirm: confirm.length > 0 && confirm !== pass,
  };

  const canSubmit =
    name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    pass.length >= 8 &&
    pass === confirm &&
    !loading;

  async function handleSignup() {
    if (!canSubmit) return;
    setLoading(true);
    const { error } = await signUpWithEmail({ name: name.trim(), email, password: pass, phone: phone || undefined });
    setLoading(false);
    if (error) {
      Alert.alert('oops 😬', error.message);
      return;
    }
    Alert.alert(
      'check ur inbox 📬',
      'we sent a confirmation link to ' + email + '. click it to unlock your account.',
      [{ text: 'got it', onPress: () => router.replace('/(auth)/login') }],
    );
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
          <Text className="text-4xl font-bold text-white mb-1">join the squad 🤝</Text>
          <Text className="text-base text-white/50">scan. review. stack points. repeat.</Text>
        </View>

        {/* Google button */}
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
                <Text className="text-white font-semibold text-base">continue with Google</Text>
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

        {/* Name */}
        <View className="mb-4">
          <Text className="text-white/60 text-xs font-medium mb-1.5 uppercase tracking-wider">your name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="what do people call you?"
            placeholderTextColor="#ffffff30"
            autoCapitalize="words"
            returnKeyType="next"
            className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base"
            style={errors.name ? { borderColor: '#EF4444' } : undefined}
          />
          {errors.name && <Text className="text-red-400 text-xs mt-1">needs at least 2 chars</Text>}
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
            style={errors.email ? { borderColor: '#EF4444' } : undefined}
          />
          {errors.email && <Text className="text-red-400 text-xs mt-1">that email looks off</Text>}
        </View>

        {/* Phone (optional) */}
        <View className="mb-4">
          <View className="flex-row items-center mb-1.5 gap-2">
            <Text className="text-white/60 text-xs font-medium uppercase tracking-wider">phone</Text>
            <Text className="text-white/30 text-xs">optional</Text>
          </View>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="+92 300 0000000"
            placeholderTextColor="#ffffff30"
            keyboardType="phone-pad"
            returnKeyType="next"
            className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base"
          />
        </View>

        {/* Password */}
        <View className="mb-4">
          <Text className="text-white/60 text-xs font-medium mb-1.5 uppercase tracking-wider">password</Text>
          <View className="relative">
            <TextInput
              value={pass}
              onChangeText={setPass}
              placeholder="min 8 chars, make it spicy"
              placeholderTextColor="#ffffff30"
              secureTextEntry={!showPass}
              returnKeyType="next"
              className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base pr-12"
              style={errors.pass ? { borderColor: '#EF4444' } : undefined}
            />
            <TouchableOpacity
              onPress={() => setShowPass(s => !s)}
              className="absolute right-4 top-3.5"
            >
              <Feather name={showPass ? 'eye-off' : 'eye'} size={18} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          </View>
          {errors.pass && <Text className="text-red-400 text-xs mt-1">minimum 8 characters</Text>}
        </View>

        {/* Confirm Password */}
        <View className="mb-6">
          <Text className="text-white/60 text-xs font-medium mb-1.5 uppercase tracking-wider">confirm password</Text>
          <TextInput
            value={confirm}
            onChangeText={setConfirm}
            placeholder="type it again"
            placeholderTextColor="#ffffff30"
            secureTextEntry={!showPass}
            returnKeyType="done"
            onSubmitEditing={handleSignup}
            className="bg-surface-raised border border-surface-border rounded-xl px-4 py-3.5 text-white text-base"
            style={errors.confirm ? { borderColor: '#EF4444' } : undefined}
          />
          {errors.confirm && <Text className="text-red-400 text-xs mt-1">passwords don't match</Text>}
        </View>

        {/* Submit */}
        <TouchableOpacity
          onPress={handleSignup}
          disabled={!canSubmit}
          className="rounded-xl py-4 items-center justify-center mb-5"
          style={{ backgroundColor: canSubmit ? '#6C55E8' : '#2A2A2A' }}
        >
          {loading
            ? <ActivityIndicator size="small" color="#ffffff" />
            : <Text className="text-white font-bold text-base">{canSubmit ? "let's go 🚀" : 'fill in the blanks'}</Text>
          }
        </TouchableOpacity>

        {/* Sign in link */}
        <View className="flex-row justify-center">
          <Text className="text-white/40 text-sm">already in the squad? </Text>
          <Link href="/(auth)/login">
            <Text className="text-brand-400 text-sm font-semibold">sign in</Text>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
