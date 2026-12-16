// Pasti: pick the meals to cook; their ingredients go straight onto the list.
import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { Text, View, type ListRenderItemInfo } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { QButton, QCard, QEmpty, QNumber, QSkeleton, QStepper, qEase, qText, useQ } from 'quiete';
import { SceltaPasto } from '../../components/SceltaPasto';
import { Apri, Campo, Etichetta, Illustrazione, Nota, Schermo, SchermoElenco } from '../../components/ui';
import { cambiaPasto, cambiaSalsa, useDati } from '../../lib/store';
import { haScelte, ingredienti, salseDi, sceltiTestoDa, type Ricetta } from '../../lib/spesa';
import { C, D, S } from '../../lib/theme';

type Aperta = { id: string; modo: 'aggiungi' | 'modifica' };

/** The Breath on the first 8 cards, staggered; the rest appear as you scroll (Quiete, Motion). */
function Entrata({ i, children }: { i: number; children: React.ReactNode }) {
  const { reduce } = useQ();
  // Cards past the 8th are drawn while scrolling: they enter without the animation.
  const entering = reduce || i >= 8 ? undefined : FadeInDown.duration(D.slow).easing(qEase.soft).delay(i * D.stagger);
  return <Animated.View entering={entering}>{children}</Animated.View>;
}

const metaRicetta = (r: Ricetta) => {
  const n = ingredienti(r).length;
  return [`${n} ${n === 1 ? 'ingrediente' : 'ingredienti'}`, r.porzioni ? `${r.porzioni} porz.` : '', r.note || ''].filter(Boolean).join(' · ');
};

/** "N pasti scelti: gli ingredienti sono già nella lista." The count rolls like the one on the list
 *  (up when it grows, down when it shrinks, an undo the other way). Without picks it is one sentence. */
function Riassunto({ scelti }: { scelti: number }) {
  if (!scelti) return <Nota>Tocca + sui pasti che vuoi cucinare: gli ingredienti finiscono nella lista.</Nota>;
  const resto = `${scelti === 1 ? 'pasto scelto' : 'pasti scelti'}: gli ingredienti sono già nella lista.`;
  return (
    <View accessible accessibilityLabel={`${scelti} ${resto}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <QNumber value={scelti} style={qText.body} color={C.inkMuted} />
      <Text style={[qText.body, { color: C.inkMuted }]}> {resto}</Text>
    </View>
  );
}

type Scelte = Record<string, number> | undefined;

/** One meal's card. It gets only what it shows (its count, its picks, the sauces), not the whole
 *  data, so it draws again only when one of those changes. */
const CartaPasto = memo(function CartaPasto({ r, n, scelteDi, salsaId, salse, onApri }: {
  r: Ricetta; n: number; scelteDi: Scelte; salsaId: string | undefined; salse: Ricetta[]; onApri: (a: Aperta) => void;
}) {
  const sl = salseDi(r, salse);
  const conScelte = haScelte(r) || sl.length > 0;
  let scelte = '';
  if (n > 0 && conScelte) {
    const s = salse.find((x) => x.id === salsaId);
    const parti = sceltiTestoDa(r, scelteDi);
    if (s) parti.push('con ' + s.nome);
    else if (sl.length) parti.push('senza salsa');
    scelte = parti.join(' · ');
  }
  const cambia = (delta: number) => {
    if (delta > 0 && n === 0 && conScelte) onApri({ id: r.id, modo: 'aggiungi' });
    else cambiaPasto(r.id, delta);
  };
  return (
    <QCard tint={n > 0 ? 'accent' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
        <View style={{ flex: 1, gap: S[1] }}>
          <Text style={[qText.headline, { color: C.ink }]}>{r.nome}</Text>
          <Text numberOfLines={2} style={[qText.caption, { color: C.inkMuted }]}>{metaRicetta(r)}</Text>
          <Apri show={!!scelte} gap={S[1]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S[2] }}>
              <Text style={[qText.caption, { color: C.accentInk, flexShrink: 1 }]}>{scelte}</Text>
              <QButton variant="ghost" small label="Cambia" onPress={() => onApri({ id: r.id, modo: 'modifica' })} style={{ marginLeft: -S[3] }} />
            </View>
          </Apri>
        </View>
        <Porzioni n={n} nome={r.nome} onCambia={cambia} />
      </View>
    </QCard>
  );
});

const CartaSalsa = memo(function CartaSalsa({ s, n }: { s: Ricetta; n: number }) {
  const meta = s.note || `${ingredienti(s).length} ingredienti`;
  return (
    <QCard tint={n > 0 ? 'accent' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
        <View style={{ flex: 1, gap: S[1] }}>
          <Text style={[qText.headline, { color: C.ink }]}>{s.nome}</Text>
          <Text numberOfLines={2} style={[qText.caption, { color: C.inkMuted }]}>{meta}</Text>
        </View>
        <Porzioni n={n} nome={s.nome} onCambia={(d) => cambiaSalsa(s.id, d)} />
      </View>
    </QCard>
  );
});

export default function Pasti() {
  const dati = useDati();
  const [cerca, setCerca] = useState('');
  const [aperta, setAperta] = useState<Aperta | null>(null);

  const trovate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return (dati?.ricette ?? []).filter((r) => String(r.nome || '').toLowerCase().includes(q));
  }, [dati?.ricette, cerca]);

  const piano = dati?.piano;
  const salse = dati?.salse;
  const renderRicetta = useCallback(({ item: r, index }: ListRenderItemInfo<Ricetta>) => (
    <Entrata i={index}>
      <CartaPasto r={r} n={piano?.sel[r.id] || 0} scelteDi={piano?.scelte[r.id]} salsaId={piano?.salsaDi[r.id]} salse={salse ?? []} onApri={setAperta} />
    </Entrata>
  ), [piano, salse]);

  if (!dati) {
    return (
      <Schermo tab>
        <QSkeleton box label="Carico i dati" />
      </Schermo>
    );
  }

  const scelti = Object.values(dati.piano.sel).reduce((a, b) => a + (b > 0 ? b : 0), 0);
  const ricettaAperta = aperta ? dati.ricette.find((r) => r.id === aperta.id) ?? null : null;

  // What comes before the first card and after the last one scrolls with the cards. These are
  // elements, not components: a component made here would be mounted again at every render and
  // the search field would lose the keyboard.
  const testa = dati.ricette.length ? (
    <View style={{ gap: S[5], marginBottom: S[5] }}>
      <Campo label="Cerca una ricetta" value={cerca} onChangeText={setCerca} returnKeyType="search" autoCorrect={false} />
      {scelti || trovate.length === 0 ? (
        <Riassunto scelti={scelti} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <Illustrazione source={require('../../../assets/empty/meals-pasti.png')} width={94} />
          <View style={{ flex: 1 }}><Riassunto scelti={scelti} /></View>
        </View>
      )}
      <Apri show={trovate.length === 0}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <Illustrazione source={require('../../../assets/poses/basket-attention.png')} width={72} ratio={1} />
          <Nota style={{ flex: 1 }}>Nessuna ricetta con questo nome.</Nota>
        </View>
      </Apri>
    </View>
  ) : (
    <View style={{ marginBottom: S[5] }}>
      <Illustrazione source={require('../../../assets/empty/meals-ricette.png')} width={132} />
      <QEmpty
        title="Nessuna ricetta ancora"
        text="Aggiungi la prima nella scheda Ricette."
        action={{ label: 'Vai alle ricette', onPress: () => router.navigate('/ricette') }}
      />
    </View>
  );
  const coda = dati.salse.length ? (
    <View style={{ gap: S[5], marginTop: S[5] }}>
      <Etichetta>Salse</Etichetta>
      <Nota>Di solito te le propone l&apos;app quando aggiungi una ricetta. Qui puoi aggiungerne in più.</Nota>
      <View style={{ gap: S[4] }}>
        {dati.salse.map((s, i) => (
          <Entrata key={s.id} i={i}>
            <CartaSalsa s={s} n={dati.piano.salse[s.id] || 0} />
          </Entrata>
        ))}
      </View>
    </View>
  ) : undefined;

  return (
    <>
      <SchermoElenco
        tab
        data={trovate}
        keyExtractor={(r: Ricetta) => r.id}
        renderItem={renderRicetta}
        ListHeaderComponent={testa}
        ListFooterComponent={coda}
        initialNumToRender={10}
        windowSize={7}
      />
      <SceltaPasto ricetta={ricettaAperta} modo={aperta?.modo ?? 'aggiungi'} onChiudi={() => setAperta(null)} />
    </>
  );
}

/** How many of a meal: Quiete's soft stepper, collapsed at zero so only + shows until the meal is added. */
const Porzioni = memo(function Porzioni({ n, nome, onCambia }: { n: number; nome: string; onCambia: (delta: number) => void }) {
  return (
    <QStepper
      soft
      collapse
      roll
      value={n}
      onChange={(v) => onCambia(v - n)}
      label={nome}
      minusLabel={`Togli una porzione di ${nome}`}
      plusLabel={`Aggiungi ${nome}`}
      valueLabel={`${n} in lista`}
    />
  );
});
