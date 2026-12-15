import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { QChip, QDeleteButton, QEmpty, QTopBarAction, qText } from 'quiete';
import { Apri, Campo, Schermo } from '../components/ui';
import { ingredienti, leggiIngredienti, rigaTesto } from '../lib/spesa';
import { eliminaRicetta, salvaRicetta, useStato } from '../lib/store';
import { C, S } from '../lib/theme';
import { mostraToast } from '../lib/toast';

export default function RicettaScreen() {
  const params = useLocalSearchParams<{ tipo?: string; id?: string }>();
  const tipo = params.tipo === 'salse' ? 'salse' : 'ricette';
  const id = params.id || null;
  const salsa = tipo === 'salse';
  const parola = salsa ? 'salsa' : 'ricetta';
  const { dati } = useStato();
  const navigation = useNavigation();

  const esistente = id ? dati?.[tipo].find((r) => r.id === id) : undefined;
  // The record as it was when the editor opened: a sync while typing must not reset the fields.
  const primo = useRef(esistente);
  const [nome, setNome] = useState(esistente?.nome ?? '');
  const [porzioni, setPorzioni] = useState(esistente?.porzioni ? String(esistente.porzioni) : '');
  const [testo, setTesto] = useState(ingredienti(esistente).map(rigaTesto).join('\n'));
  const [note, setNote] = useState(esistente?.note ?? '');
  const [salse, setSalse] = useState<string[]>(Array.isArray(esistente?.salse) ? esistente.salse : []);
  const [errore, setErrore] = useState<string | null>(null);

  // Always the latest values, for the Salva button drawn by the top bar.
  const salvaRef = useRef(() => {});
  const salva = () => {
    const n = nome.trim();
    if (!n) {
      setErrore(`Scrivi il nome della ${parola}`);
      return;
    }
    const p = parseInt(porzioni, 10);
    salvaRicetta(tipo, id, {
      nome: n,
      porzioni: p > 0 ? p : null,
      note: note.trim(),
      ingredienti: leggiIngredienti(testo, primo.current ?? esistente),
      ...(salsa ? null : { salse }),
    });
    mostraToast(salsa ? 'Salsa salvata' : 'Ricetta salvata');
    router.back();
  };
  useEffect(() => { salvaRef.current = salva; });

  const mancante = !!id && !!dati && !esistente;
  useEffect(() => {
    navigation.setOptions({
      title: (id ? 'Modifica ' : 'Nuova ') + parola,
      headerRight: mancante ? undefined : () => <QTopBarAction label="Salva" onPress={() => salvaRef.current()} />,
    });
  }, [navigation, id, salsa, parola, mancante]);

  if (mancante) {
    return (
      <Schermo>
        <QEmpty
          title={salsa ? 'Questa salsa non c\'è più' : 'Questa ricetta non c\'è più'}
          action={{ label: 'Torna indietro', onPress: () => router.back() }}
        />
      </Schermo>
    );
  }

  const tutteSalse = dati?.salse ?? [];
  return (
    <Schermo>
      <View style={{ gap: S[4] }}>
        <Campo
          label="Nome"
          value={nome}
          onChangeText={(t) => { setNome(t); if (errore) setErrore(null); }}
          error={errore}
          autoCapitalize="sentences"
          returnKeyType="next"
        />
        <Campo label="Porzioni" value={porzioni} onChangeText={(t) => setPorzioni(t.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Campo
          label="Ingredienti"
          value={testo}
          onChangeText={setTesto}
          multiline
          hint="200 g petto di pollo"
          help="Uno per riga: prima quantità e unità, poi il nome. Per le alternative una riga con | in mezzo, es. «Pesce: 400 g nasello | 400 g merluzzo». Sale, olio e spezie finiscono da soli tra le basi di casa."
          autoCapitalize="none"
        />
        <Apri show={!salsa && tutteSalse.length > 0} gap={S[4]}>
          <View style={{ gap: S[3] }}>
            <Text style={[qText.headline, { color: C.ink }]}>Salse da proporre</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S[2], rowGap: S[4] }}>
              {tutteSalse.map((s) => (
                <QChip
                  key={s.id}
                  label={s.nome}
                  on={salse.includes(s.id)}
                  onPress={() => setSalse((x) => (x.includes(s.id) ? x.filter((y) => y !== s.id) : [...x, s.id]))}
                />
              ))}
            </View>
          </View>
        </Apri>
        <Campo label="Note" value={note} onChangeText={setNote} />
      </View>
      {id ? (
        <View style={{ marginTop: S[4], alignItems: 'center' }}>
          <QDeleteButton
            label="Elimina"
            confirmLabel="Conferma"
            cancelLabel="Annulla"
            onConfirm={() => {
              eliminaRicetta(tipo, id);
              mostraToast(salsa ? 'Salsa eliminata' : 'Ricetta eliminata');
              router.back();
            }}
          />
        </View>
      ) : null}
    </Schermo>
  );
}
