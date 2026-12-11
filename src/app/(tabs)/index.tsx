// Lista: what to buy, grouped by aisle, and the one main action of the app, sending it on WhatsApp.
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Copy, Send } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QButton, QCard, QCheckRow, QDeleteButton, QIconButton, QSheet, QSkeleton, qTabBarSpace, qText, useQSheet } from 'quiete';
import { Campo, Etichetta, Nota, Schermo, StatoSync } from '../../components/ui';
import { costruisciLista, daPrendere, formatQta, maiuscola, messaggio, numeroWhatsApp, REPARTI, type Voce } from '../../lib/spesa';
import { aggiornaDalFoglio, aggiungiExtra, rimettiExtra, spunta, svuotaLista, togliExtra, useStato } from '../../lib/store';
import { C, ICON, R, S } from '../../lib/theme';
import { mostraToast } from '../../lib/toast';

const perNome = (a: Voce, b: Voce) => a.nome.localeCompare(b.nome, 'it');

// For the start-up measurement (tools/misura-avvio.js): one line in the log when the list is on
// screen with data.
let pronta = false;
function segnaPronta() {
  if (pronta) return;
  pronta = true;
  requestAnimationFrame(() => console.log('SPESA_PRONTA'));
}

export default function Lista() {
  const { dati, sync } = useStato();
  const insets = useSafeAreaInsets();
  const [nuovo, setNuovo] = useState('');
  const [anteprima, setAnteprima] = useState(false);

  const voci = useMemo(() => (dati ? costruisciLista(dati) : []), [dati]);
  const testo = useMemo(() => (dati ? messaggio(voci, dati) : ''), [voci, dati]);
  useEffect(() => { if (dati) segnaPronta(); }, [dati]);

  if (!dati) {
    return (
      <Schermo tab>
        <StatoSync sync={sync} onRiprova={aggiornaDalFoglio} />
        <QSkeleton box label="Carico i dati" />
      </Schermo>
    );
  }

  const p = dati.piano;
  const normali = voci.filter((v) => !v.base);
  const basi = voci.filter((v) => v.base).sort(perNome);
  const todo = voci.filter((v) => daPrendere(v, p)).length;
  const pasti = Object.values(p.sel).reduce((a, b) => a + (b > 0 ? b : 0), 0);

  const aggiungi = () => {
    const it = aggiungiExtra(nuovo);
    if (!it) return;
    setNuovo('');
    mostraToast('Aggiunto: ' + maiuscola(it.nome));
  };
  const togli = (v: Voce) => {
    const tolti = togliExtra(v.extra);
    mostraToast('Tolto: ' + maiuscola(v.nome), { etichetta: 'Annulla', fn: () => rimettiExtra(tolti) });
  };
  const apriWhatsApp = () => {
    Linking.openURL('https://wa.me/' + numeroWhatsApp(dati.impostazioni.telefono) + '?text=' + encodeURIComponent(testo)).catch(() =>
      mostraToast('Non riesco ad aprire WhatsApp: copia il messaggio e incollalo tu'),
    );
  };
  const copia = async () => {
    await Clipboard.setStringAsync(testo);
    mostraToast('Messaggio copiato');
  };

  const riga = (v: Voce, i: number, n: number) => {
    const on = v.base ? !!p.servono[v.k] : !!p.presi[v.k];
    return (
      <QCheckRow
        key={v.k}
        title={maiuscola(v.nome)}
        meta={v.src.join(', ') || undefined}
        value={formatQta(v.q, v.u) || undefined}
        on={on}
        // Bought products are struck through; house basics are ticked when missing, so they are
        // muted while not ticked and never struck.
        strike={!v.base}
        muted={v.base ? !on : on}
        last={i === n - 1}
        onPress={() => spunta(v.k, v.base, !on)}
        trailing={v.extra.length ? <QIconButton flat icon="close" label={`Togli ${v.nome}`} color={C.inkMuted} onPress={() => togli(v)} /> : undefined}
      />
    );
  };

  // Room for the floating WhatsApp button above the tab bar.
  const spazioBottone = testo ? 52 + S[4] : 0;

  return (
    <View style={{ flex: 1 }}>
      <Schermo tab extraBottom={spazioBottone}>
        <StatoSync sync={sync} onRiprova={aggiornaDalFoglio} />

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S[3] }}>
          <Campo
            style={{ flex: 1 }}
            label="Aggiungi un prodotto"
            hint="2 l latte"
            value={nuovo}
            onChangeText={setNuovo}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={aggiungi}
          />
          <QIconButton icon="plus" label="Aggiungi alla lista" color={C.accentInk} onPress={aggiungi} />
        </View>

        {voci.length ? (
          <Text style={[qText.headline, { color: C.ink }]}>
            {todo ? `${todo} da prendere` : 'Hai preso tutto'}
            <Text style={{ color: C.inkMuted }}>{pasti ? ` · da ${pasti} ${pasti === 1 ? 'pasto' : 'pasti'}` : ''}</Text>
          </Text>
        ) : (
          <View style={{ gap: S[4] }}>
            <Nota>La lista è vuota. Scegli i pasti della settimana oppure aggiungi un prodotto qui sopra.</Nota>
            <QButton variant="soft" label="Scegli i pasti" onPress={() => router.navigate('/pasti')} />
          </View>
        )}

        {REPARTI.map((rep) => {
          const g = normali.filter((v) => v.rep === rep).sort(perNome);
          if (!g.length) return null;
          return (
            <View key={rep} style={{ gap: S[3] }}>
              <Etichetta>{rep}</Etichetta>
              <QCard style={{ paddingVertical: S[1] }}>{g.map((v, i) => riga(v, i, g.length))}</QCard>
            </View>
          );
        })}

        {basi.length ? (
          <View style={{ gap: S[3] }}>
            <Etichetta>Basi di casa</Etichetta>
            <Nota>Di solito ci sono già: spunta solo quelle che mancano e finiscono nel messaggio.</Nota>
            <QCard style={{ paddingVertical: S[1] }}>{basi.map((v, i) => riga(v, i, basi.length))}</QCard>
          </View>
        ) : null}

        {voci.length ? (
          <View style={{ gap: S[4], alignItems: 'flex-start', marginTop: S[2] }}>
            {testo ? <QButton variant="ghost" label="Vedi il messaggio" onPress={() => setAnteprima(true)} /> : null}
            <QDeleteButton
              label="Svuota la lista"
              confirmLabel="Conferma"
              cancelLabel="Annulla"
              onConfirm={() => { svuotaLista(); mostraToast('Lista svuotata: le ricette restano'); }}
            />
          </View>
        ) : null}
      </Schermo>

      {testo ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: S[4], right: S[4], bottom: qTabBarSpace(insets.bottom) - S[2], flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <QButton block label="Manda su WhatsApp" icon={(c) => <Send size={20} color={c} strokeWidth={1.75} />} onPress={apriWhatsApp} style={{ flex: 1 }} />
          <QIconButton icon={(c, size) => <Copy size={size} color={c} strokeWidth={ICON.stroke} />} label="Copia il messaggio" onPress={copia} />
        </View>
      ) : null}

      <QSheet visible={anteprima} onClose={() => setAnteprima(false)} label="Messaggio per WhatsApp" pages={[<Anteprima key="m" testo={testo} onCopia={copia} />]} />
    </View>
  );
}

/** The message as the person doing the shopping will read it. */
function Anteprima({ testo, onCopia }: { testo: string; onCopia: () => void }) {
  const sheet = useQSheet();
  return (
    <View style={{ gap: S[4] }}>
      <Text style={[qText.title2, { color: C.ink }]}>Il messaggio</Text>
      <View style={{ backgroundColor: C.tintCool, borderRadius: R.lg, borderBottomLeftRadius: R.sm, padding: S[4], maxHeight: 360 }}>
        <Text selectable style={[qText.callout, { color: C.ink }]}>{testo}</Text>
      </View>
      <QButton block variant="soft" label="Copia il messaggio" onPress={() => { onCopia(); sheet.close(); }} />
    </View>
  );
}
