import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { QButton, QCard, QDeleteButton, QHapticTester, QSwitch, QUnfold, qText } from 'quiete';
import { Campo, Etichetta, Nota, Schermo, StatoSync } from '../../components/ui';
import { aggiornaDalFoglio, impostaVibrazione, salvaImpostazioni, scollega, useDati, useSync, useVibrazione } from '../../lib/store';
import { C, S } from '../../lib/theme';

export default function AltroScreen() {
  const dati = useDati();
  const sync = useSync();
  const vibrazione = useVibrazione();
  const imp = dati?.impostazioni;
  const [telefono, setTelefono] = useState(imp?.telefono ?? '');
  const [saluto, setSaluto] = useState(imp?.saluto ?? '');
  const [modifico, setModifico] = useState<'telefono' | 'saluto' | null>(null);

  // Follow the Sheet (data arriving, a change made elsewhere) except in the field being typed in.
  // Adjusted during render when new settings arrive (React: "storing information from previous renders").
  const [viste, setViste] = useState(imp);
  if (imp !== viste) {
    setViste(imp);
    if (imp && modifico !== 'telefono') setTelefono(imp.telefono);
    if (imp && modifico !== 'saluto') setSaluto(imp.saluto);
  }

  const fine = (campo: 'telefono' | 'saluto', valore: string) => {
    setModifico(null);
    const v = valore.trim();
    if (v !== (imp?.[campo] ?? '')) salvaImpostazioni({ [campo]: v });
  };

  return (
    <Schermo tab>
      <Etichetta>Messaggio</Etichetta>
      <QCard>
        <View style={{ gap: S[4] }}>
          <Campo
            label="Numero di chi fa la spesa"
            value={telefono}
            onChangeText={setTelefono}
            keyboardType="phone-pad"
            hint="333 123 4567"
            onFocus={() => setModifico('telefono')}
            onEndEditing={(e) => fine('telefono', e.nativeEvent.text)}
          />
          <Campo
            label="Saluto iniziale"
            value={saluto}
            onChangeText={setSaluto}
            hint="Ciao mamma! Ecco la lista:"
            onFocus={() => setModifico('saluto')}
            onEndEditing={(e) => fine('saluto', e.nativeEvent.text)}
          />
        </View>
      </QCard>

      <Etichetta>App</Etichetta>
      <QCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[4] }}>
          <View style={{ flex: 1 }}>
            <Text style={[qText.body, { color: C.ink }]}>Vibrazione</Text>
            <Text style={[qText.caption, { color: C.inkMuted }]}>Una piccola vibrazione a ogni tocco</Text>
          </View>
          <QSwitch label="Vibrazione" value={vibrazione} onValueChange={impostaVibrazione} />
        </View>
        <QUnfold show={vibrazione}>
          <View style={{ gap: S[2], paddingTop: S[4] }}>
            <Text style={[qText.caption, { color: C.inkMuted }]}>Prova le intensità</Text>
            <QHapticTester />
          </View>
        </QUnfold>
      </QCard>

      <Etichetta>Foglio Google</Etichetta>
      <QCard>
        <View style={{ gap: S[4] }}>
          {/* The line grows from 24 to 44px when something is wrong: its height eases (Unfold). */}
          <QUnfold show>
            <StatoSync sync={sync} onRiprova={aggiornaDalFoglio} />
          </QUnfold>
          <QButton variant="soft" small label="Aggiorna ora" onPress={aggiornaDalFoglio} />
          <Nota>Le ricette e la lista stanno nel tuo Foglio «App spesa». Se scolleghi il telefono, i dati restano nel Foglio.</Nota>
          <View style={{ alignItems: 'center' }}>
            <QDeleteButton label="Scollega" confirmLabel="Conferma" cancelLabel="Annulla" onConfirm={scollega} />
          </View>
        </View>
      </QCard>

      <View style={{ alignItems: 'center', gap: S[2] }}>
        <QButton variant="soft" small label="Informazioni" onPress={() => router.push('/informazioni')} />
        <Text style={[qText.caption, { color: C.inkMuted, textAlign: 'center' }]}>
          Pasti e spesa {Constants.expoConfig?.version ?? ''}
        </Text>
      </View>
    </Schermo>
  );
}
