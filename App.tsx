import { NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_700Bold, useFonts } from '@expo-google-fonts/noto-sans-kr';
import { BlackHanSans_400Regular } from '@expo-google-fonts/black-han-sans';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RouteSearchScreen } from './src/screens/RouteSearchScreen';

export default function App() {
  const [loaded] = useFonts({ BlackHanSans_400Regular, NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_700Bold });
  if (!loaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <RouteSearchScreen />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
