import { Stack, ThemeProvider, DefaultTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QToast, QTopBar, QuieteProvider, qTabBarSpace, useQTransitions } from 'quiete';
import { Collega } from '../components/Collega';
import { avviaSincronizzazione, useCollegamento, useVibrazione } from '../lib/store';
import { APP_THEME, C, S } from '../lib/theme';
import { chiudiToast, useToast } from '../lib/toast';

// The splash stays up until the first screen has drawn from the data saved on the phone.
SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: C.accentInk, background: C.bg, card: C.bg, text: C.ink, border: C.line },
};

type HeaderProps = {
  navigation: { goBack: () => void };
  route: { name: string };
  options: { title?: string; headerRight?: (props: { canGoBack: boolean }) => React.ReactNode };
  back?: unknown;
};
/** The one header of the app: the Quiete top bar, floating, with the screen's title and action. */
export function Testata({ navigation, route, options, back }: HeaderProps) {
  const insets = useSafeAreaInsets();
  return <QTopBar title={options.title ?? route.name} onBack={back ? navigation.goBack : undefined} right={options.headerRight?.({ canGoBack: !!back })} topInset={insets.top} />;
}

function ToastHost() {
  const t = useToast();
  const insets = useSafeAreaInsets();
  if (!t) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: S[4], right: S[4], bottom: qTabBarSpace(insets.bottom) }}>
      <QToast
        key={t.id}
        message={t.testo}
        actionLabel={t.azione?.etichetta}
        onAction={t.azione?.fn}
        onHide={() => chiudiToast(t.id)}
      />
    </View>
  );
}

export default function RootLayout() {
  const collegamento = useCollegamento();
  const vibrazione = useVibrazione();
  const { stack } = useQTransitions();

  useEffect(() => {
    // Hide the splash on the first frame, then start talking to the Sheet: the network never
    // delays the first screen.
    const id = requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
      avviaSincronizzazione();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <QuieteProvider theme={APP_THEME} haptics={vibrazione}>
      <ThemeProvider value={navTheme}>
        <StatusBar style="dark" />
        {collegamento ? (
          <Stack screenOptions={{ ...stack, header: (p) => <Testata {...p} />, headerTransparent: true, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="ricetta" options={{ title: 'Ricetta' }} />
            <Stack.Screen name="informazioni" options={{ title: 'Informazioni' }} />
          </Stack>
        ) : (
          <Collega />
        )}
        <ToastHost />
      </ThemeProvider>
    </QuieteProvider>
  );
}
