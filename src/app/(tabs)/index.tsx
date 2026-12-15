// Lista: what to buy, grouped by aisle, and the one main action of the app, sending it on WhatsApp.
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { Copy, Send } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QButton, QCard, QCheckRow, QDeleteButton, QEmpty, QIconButton, QSheet, QSkeleton, qTabBarSpace, qText, useQ, useQSheet } from 'quiete';
import { UltimaSpunta } from '../../components/UltimaSpunta';
import { Apri, Campo, Etichetta, Illustrazione, Nota, Schermo, StatoSync } from '../../components/ui';
import { daPrendere, formatQta, listaDi, maiuscola, messaggio, numeroWhatsApp, REPARTI, type Voce } from '../../lib/spesa';
import { aggiornaDalFoglio, aggiungiExtra, leggiStato, rimettiExtra, spunta, svuotaLista, togliExtra, useDati, useSync } from '../../lib/store';
import { C, ICON, R, S } from '../../lib/theme';
import { mostraToast } from '../../lib/toast';
import { isLastPurchase, type Completion } from '../../lib/ultimaSpunta';

const perNome = (a: Voce, b: Voce) => a.nome.localeCompare(b.nome, 'it');

function togli(v: Voce) {
  const tolti = togliExtra(v.extra);
  mostraToast('Tolto: ' + maiuscola(v.nome), { etichetta: 'Annulla', fn: () => rimettiExtra(tolti) });
}

type Registra = (k: string, node: ComponentRef<typeof View> | null) => void;
const stessa = (a: Voce, b: Voce) =>
  a.k === b.k && a.nome === b.nome && a.q === b.q && a.u === b.u && a.base === b.base &&
  a.src.join('|') === b.src.join('|') && a.extra.join('|') === b.extra.join('|');

/** One line of the list. Memoized: ticking a product draws that line again, not the whole list
 *  (a line's `Voce` is a new object at every change, so it is compared by its content). */
const RigaVoce = memo(function RigaVoce({ v, on, last, onCheck, registra }: {
  v: Voce; on: boolean; last: boolean; onCheck: (v: Voce, on: boolean) => void; registra: Registra;
}) {
  const ref = useCallback((node: ComponentRef<typeof View> | null) => registra(v.k, node), [registra, v.k]);
  return (
    <View collapsable={false} ref={ref}>
      <QCheckRow
        title={maiuscola(v.nome)}
        meta={v.src.join(', ') || undefined}
        value={formatQta(v.q, v.u) || undefined}
        on={on}
        // Bought products are struck through; house basics are ticked when missing, so they are
        // muted while not ticked and never struck.
        strike={!v.base}
        muted={v.base ? !on : on}
        last={last}
        onPress={() => onCheck(v, on)}
        trailing={v.extra.length ? <QIconButton flat icon="close" label={`Togli ${v.nome}`} color={C.inkMuted} onPress={() => togli(v)} /> : undefined}
      />
    </View>
  );
}, (a, b) => a.on === b.on && a.last === b.last && a.onCheck === b.onCheck && a.registra === b.registra && stessa(a.v, b.v));

// For the start-up measurement (tools/misura-avvio.js): one line in the log when the list is on
// screen with data.
let pronta = false;
function segnaPronta() {
  if (pronta) return;
  pronta = true;
  requestAnimationFrame(() => console.log('SPESA_PRONTA'));
}

export default function Lista() {
  const dati = useDati();
  const sync = useSync();
  const insets = useSafeAreaInsets();
  const [nuovo, setNuovo] = useState('');
  const [anteprima, setAnteprima] = useState(false);
  const { reduce } = useQ();
  const [completion, setCompletion] = useState<Completion | null>(null);
  const root = useRef<ComponentRef<typeof View>>(null);
  const dock = useRef<ComponentRef<typeof View>>(null);
  const rows = useRef(new Map<string, ComponentRef<typeof View>>());
  const registra = useCallback<Registra>((k, node) => {
    if (node) rows.current.set(k, node); else rows.current.delete(k);
  }, []);
  const generation = useRef(0);
  const focused = useRef(false);
  const finishCompletion = useCallback(() => setCompletion(null), []);
  const cancelCompletion = useCallback(() => {
    generation.current++;
    setCompletion(null);
  }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; cancelCompletion(); };
  }, [cancelCompletion]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') cancelCompletion(); });
    return () => sub.remove();
  }, [cancelCompletion]);

  // Ticks a product. Reads the data as they are now, not as of the last render, so the one
  // handler the rows get never changes.
  const onCheck = useCallback(async (v: Voce, on: boolean) => {
    const id = ++generation.current;
    const ora = leggiStato().dati;
    if (!ora) return;
    if (reduce || !isLastPurchase(listaDi(ora), ora.piano, v)) {
      spunta(v.k, v.base, !on);
      return;
    }
    // Measure BEFORE the mutation removes the WhatsApp dock or shortens the scroller.
    // Window coordinates include the current scroll offset; subtract the overlay's origin.
    const [row, origin, button] = await Promise.all([
      measure(rows.current.get(v.k)), measure(root.current), measure(dock.current),
    ]);
    if (generation.current !== id || !focused.current) return;
    const current = leggiStato().dati;
    if (!current) return;
    const currentList = listaDi(current);
    if (!currentList.some(item => item.k === v.k) || current.piano.presi[v.k]) return;
    const last = isLastPurchase(currentList, current.piano, v);
    spunta(v.k, false, true);
    if (last && row && origin && button) {
      setCompletion({ id, from: { x: row.x + 14 - origin.x, y: row.y + row.height / 2 - origin.y },
        target: { x: origin.width * (264 / 390), y: button.y + button.height - origin.y }, width: origin.width });
    }
  }, [reduce]);

  const voci = useMemo(() => (dati ? listaDi(dati) : []), [dati]);
  // The list split in aisles and sorted once for each version of the list, not at every render.
  const gruppi = useMemo(() => {
    const normali = voci.filter((v) => !v.base);
    return {
      perReparto: REPARTI.map((rep) => normali.filter((v) => v.rep === rep).sort(perNome)),
      basi: voci.filter((v) => v.base).sort(perNome),
    };
  }, [voci]);
  const testo = useMemo(() => (dati ? messaggio(voci, dati) : ''), [voci, dati]);
  const remaining = dati ? voci.filter(v => daPrendere(v, dati.piano)).length : 0;
  useEffect(() => { if (remaining > 0 || reduce) generation.current++; }, [remaining, reduce]);
  if (completion && (!dati || !voci.length || remaining > 0 || reduce)) setCompletion(null);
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
  const basi = gruppi.basi;
  const todo = remaining;
  const pasti = Object.values(p.sel).reduce((a, b) => a + (b > 0 ? b : 0), 0);

  const aggiungi = () => {
    const it = aggiungiExtra(nuovo);
    if (!it) return;
    setNuovo('');
    mostraToast('Aggiunto: ' + maiuscola(it.nome));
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

  const riga = (v: Voce, i: number, n: number) => (
    <RigaVoce
      key={v.k}
      v={v}
      on={v.base ? !!p.servono[v.k] : !!p.presi[v.k]}
      last={i === n - 1}
      onCheck={onCheck}
      registra={registra}
    />
  );

  // Room for the floating WhatsApp button above the tab bar.
  const spazioBottone = testo ? 52 + S[4] : 0;

  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }} onLayout={cancelCompletion}>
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

        <Apri show={voci.length > 0}>
          <Text style={[qText.headline, { color: C.ink }]}>
            {todo ? `${todo} da prendere` : 'Hai preso tutto'}
            <Text style={{ color: C.inkMuted }}>{pasti ? ` · da ${pasti} ${pasti === 1 ? 'pasto' : 'pasti'}` : ''}</Text>
          </Text>
        </Apri>
        <Apri show={voci.length === 0}>
          <Illustrazione source={require('../../../assets/empty/meals-spesa.png')} width={148} />
          <QEmpty
            title="La lista è vuota"
            text="Scegli i pasti della settimana oppure aggiungi un prodotto qui sopra."
          />
          <View style={{ alignItems: 'center' }}>
            <QButton label="Scegli i pasti" onPress={() => router.navigate('/pasti')} />
          </View>
        </Apri>

        {/* Each aisle keeps its place and unfolds when its first product comes and folds when its last one goes. */}
        {REPARTI.map((rep, ri) => {
          const g = gruppi.perReparto[ri];
          return (
            <Apri key={rep} show={g.length > 0}>
              <View style={{ gap: S[3] }}>
                <Etichetta>{rep}</Etichetta>
                <QCard style={{ paddingVertical: S[1] }}>{g.map((v, i) => riga(v, i, g.length))}</QCard>
              </View>
            </Apri>
          );
        })}

        <Apri show={basi.length > 0}>
          <View style={{ gap: S[3] }}>
            <Etichetta>Basi di casa</Etichetta>
            <Nota>Di solito ci sono già: spunta solo quelle che mancano e finiscono nel messaggio.</Nota>
            <QCard style={{ paddingVertical: S[1] }}>{basi.map((v, i) => riga(v, i, basi.length))}</QCard>
          </View>
        </Apri>

        <Apri show={voci.length > 0}>
          <View style={{ alignItems: 'center', marginTop: S[2] }}>
            <Apri show={!!testo} gap={S[4]}>
              <QButton variant="ghost" label="Vedi il messaggio" onPress={() => setAnteprima(true)} />
            </Apri>
            <View style={{ marginTop: S[4] }}>
              <QDeleteButton
                label="Svuota la lista"
                confirmLabel="Conferma"
                cancelLabel="Annulla"
                onConfirm={() => { svuotaLista(); mostraToast('Lista svuotata: le ricette restano'); }}
              />
            </View>
          </View>
        </Apri>
      </Schermo>

      {testo ? (
        <View ref={dock} collapsable={false} pointerEvents="box-none" style={{ position: 'absolute', left: S[4], right: S[4], bottom: qTabBarSpace(insets.bottom) - S[2], flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <QButton block label="Manda su WhatsApp" icon={(c) => <Send size={20} color={c} strokeWidth={1.75} />} onPress={apriWhatsApp} style={{ flex: 1 }} />
          <QIconButton icon={(c, size) => <Copy size={size} color={c} strokeWidth={ICON.stroke} />} label="Copia il messaggio" onPress={copia} />
        </View>
      ) : null}

      {completion ? <UltimaSpunta key={completion.id} event={completion} onDone={finishCompletion} /> : null}
      <QSheet visible={anteprima} onClose={() => setAnteprima(false)} label="Messaggio per WhatsApp" pages={[<Anteprima key="m" testo={testo} onCopia={copia} />]} />
    </View>
  );
}

type Bounds = { x: number; y: number; width: number; height: number };
function measure(view: ComponentRef<typeof View> | null | undefined): Promise<Bounds | null> {
  return new Promise(resolve => {
    if (!view) { resolve(null); return; }
    // A detached native view may never call back; the purchase must still be applied.
    const timeout = setTimeout(() => resolve(null), 150);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timeout);
      resolve(width && height ? { x, y, width, height } : null);
    });
  });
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
