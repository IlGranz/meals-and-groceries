// First start: connect the phone to the Google Sheet once. The Sheet's impostaCodice prints a link
// (…#collega=…) that holds the script address and the secret code; the user pastes it here, or
// opens a pastiespesa://…collega=… link. From then on everything is saved on the phone too.
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QButton, QCard, qFont, qText } from 'quiete';
import { collega, leggiLink, useStato, type Collegamento } from '../lib/store';
import { mostraToast } from '../lib/toast';
import { C, S } from '../lib/theme';
import { Campo, Nota } from './ui';

export function Collega() {
  const insets = useSafeAreaInsets();
  const { sync } = useStato();
  const [testo, setTesto] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const url = Linking.useLinkingURL();

  const prova = (t: string) => {
    const cfg = leggiLink(t);
    if (!cfg) {
      setErrore('Questo non è il link del Foglio: copialo di nuovo dal registro di impostaCodice.');
      return;
    }
    collega(cfg);
    mostraToast('App collegata al tuo Foglio');
  };

  // Opened from a pastiespesa://…collega=… link: any app or web page can send such a link, so
  // ask before connecting.
  const [annullato, setAnnullato] = useState<string | null>(null);
  const daLink: Collegamento | null = url && url !== annullato ? leggiLink(url) : null;

  const incolla = async () => {
    const t = await Clipboard.getStringAsync().catch(() => '');
    if (!t) { setErrore('Negli appunti non c\'è niente: copia prima il link.'); return; }
    setTesto(t);
    setErrore(null);
    prova(t);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + S[8], paddingBottom: insets.bottom + S[6], paddingHorizontal: S[4], gap: S[5] }}
    >
      <Text style={[qText.display, qFont('800'), { color: C.ink }]}>Pasti e spesa</Text>
      <Nota>Le ricette e la lista stanno nel tuo Foglio Google «App spesa». Collega questo telefono una volta sola: poi l&apos;app funziona anche senza rete.</Nota>
      {sync.errore ? <Text style={[qText.callout, { color: C.danger }]}>{sync.errore}</Text> : null}
      <View style={{ flex: 1 }} />
      {daLink ? (
        <QCard>
          <View style={{ gap: S[3] }}>
            <Text style={[qText.headline, { color: C.ink }]}>Collegare questo Foglio?</Text>
            <Nota>Hai aperto un link di collegamento. Collega solo se l&apos;hai copiato tu dal tuo Foglio.</Nota>
            <QButton block label="Collega" onPress={() => { collega(daLink); mostraToast('App collegata al tuo Foglio'); }} />
            <QButton block variant="ghost" label="Annulla" onPress={() => setAnnullato(url)} />
          </View>
        </QCard>
      ) : null}
      <Campo
        label="Link di collegamento"
        value={testo}
        onChangeText={(t) => { setTesto(t); setErrore(null); }}
        hint="https://ilgranz.github.io/…#collega=…"
        help="Nel Foglio apri Estensioni › Apps Script, esegui impostaCodice e copia il link che compare nel registro."
        error={errore}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => prova(testo)}
      />
      <View style={{ gap: S[4] }}>
        <QButton block label="Incolla e collega" onPress={incolla} />
        {testo ? <QButton block variant="soft" label="Collega con questo link" onPress={() => prova(testo)} /> : null}
      </View>
    </ScrollView>
  );
}
