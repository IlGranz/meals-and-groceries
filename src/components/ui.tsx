// The few layout pieces of this app that are not controls: the screen, a group label with this
// app's spacing, a muted sentence and the sync status line. Every control (chips, check rows, icon
// buttons, the stepper, the badge, the skeleton) comes from Quiete; do not build one here.
import { CloudAlert, CloudCheck, CloudOff, RefreshCw, type LucideIcon } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, type ScrollViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QField, QLabel, QPressable, qTabBarSpace, qText, qTopBarHeight } from 'quiete';
import { C, ICON, S, TOUCH } from '../lib/theme';
import type { Sync } from '../lib/store';

/* ---------- the text field ---------- */

/** QField without Android's own underline: QField leaves the platform default, which draws a dark
 *  line inside the flat Quiete border. A fix to move into Quiete's QField. */
export function Campo(props: React.ComponentProps<typeof QField>) {
  return <QField underlineColorAndroid="transparent" {...props} />;
}

/* ---------- the screen ---------- */

/** A scrolling screen under the floating top bar and, on tab screens, over the floating tab bar.
 *  The content starts below the top bar's blocks and passes under them while scrolling (Quiete,
 *  TopBar); fields stay above the keyboard. `extraBottom`: room for something floating at the
 *  bottom, like the WhatsApp button. */
export function Schermo({ children, tab, extraBottom = 0, ...rest }: { children: ReactNode; tab?: boolean; extraBottom?: number } & ScrollViewProps) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        {...rest}
        contentContainerStyle={{
          paddingTop: qTopBarHeight(insets.top) + S[2],
          paddingHorizontal: S[4],
          paddingBottom: (tab ? qTabBarSpace(insets.bottom) : insets.bottom + S[6]) + extraBottom,
          gap: S[5],
        }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Quiete's group label, with the spacing this app uses above a group of rows. */
export function Etichetta({ children }: { children: string }) {
  return <QLabel style={{ marginBottom: -S[2], marginLeft: S[1] }}>{children}</QLabel>;
}

/** A sentence in ink-muted, under a title or for an empty state. */
export function Nota({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <Text style={[qText.body, { color: C.inkMuted }, style]}>{children}</Text>;
}

const ora = (t: number) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** Where the data stand, always as icon + words (Quiete: states never by color alone). Calm in
 *  ink-muted when all is saved; warning when changes are waiting; danger when the Sheet refused. */
export function StatoSync({ sync, onRiprova }: { sync: Sync; onRiprova: () => void }) {
  let Icona: LucideIcon = CloudCheck, colore = C.inkMuted, testo = '';
  if (sync.stato === 'errore' || sync.errore) {
    Icona = CloudAlert; colore = C.danger; testo = sync.errore ?? 'Non riesco a salvare: riprovo tra poco.';
  } else if (sync.stato === 'offline') {
    Icona = CloudOff; colore = C.warning;
    testo = sync.inAttesa ? `Sei offline: ${sync.inAttesa === 1 ? 'una modifica parte' : sync.inAttesa + ' modifiche partono'} appena torna la rete.` : 'Sei offline: vedi i dati salvati sul telefono.';
  } else if (sync.stato === 'invio' || sync.inAttesa) {
    Icona = RefreshCw; testo = sync.inAttesa ? 'Salvo nel Foglio…' : 'Aggiorno dal Foglio…';
  } else {
    testo = sync.ultima ? `Tutto salvato nel Foglio · ${ora(sync.ultima)}` : 'Tutto salvato nel Foglio';
  }
  const problema = sync.stato === 'offline' || sync.stato === 'errore' || !!sync.errore;
  return (
    <QPressable
      onPress={problema ? onRiprova : undefined}
      disabled={!problema}
      squash={[0.99, 0.97]}
      accessibilityRole={problema ? 'button' : 'none'}
      accessibilityLabel={problema ? `${testo} Tocca per riprovare.` : testo}
      style={{ flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: problema ? TOUCH : 24 }}
    >
      <Icona size={18} color={colore} strokeWidth={ICON.stroke} />
      <Text style={[qText.caption, { color: colore, flex: 1 }]}>{testo}{problema ? ' Tocca per riprovare.' : ''}</Text>
    </QPressable>
  );
}
