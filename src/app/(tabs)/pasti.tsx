// Pasti: pick the meals to cook; their ingredients go straight onto the list.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { QButton, QCard, QEmpty, QSkeleton, qEase, qText, useQ } from 'quiete';
import { SceltaPasto } from '../../components/SceltaPasto';
import { Apri, Campo, Contatore, Etichetta, Nota, Schermo } from '../../components/ui';
import { cambiaPasto, cambiaSalsa, useStato } from '../../lib/store';
import { haScelte, ingredienti, salseDi, sceltiTesto, type Dati, type Ricetta } from '../../lib/spesa';
import { C, D, S } from '../../lib/theme';

type Aperta = { id: string; modo: 'aggiungi' | 'modifica' };

/** The Breath on the first 8 cards, staggered; the rest enter together (Quiete, Motion). */
function Entrata({ i, children }: { i: number; children: React.ReactNode }) {
  const { reduce } = useQ();
  const entering = reduce ? undefined : FadeInDown.duration(D.slow).easing(qEase.soft).delay(i < 8 ? i * D.stagger : 8 * D.stagger);
  return <Animated.View entering={entering}>{children}</Animated.View>;
}

const metaRicetta = (r: Ricetta) => {
  const n = ingredienti(r).length;
  return [`${n} ${n === 1 ? 'ingrediente' : 'ingredienti'}`, r.porzioni ? `${r.porzioni} porz.` : '', r.note || ''].filter(Boolean).join(' · ');
};

function CartaPasto({ r, dati, onApri }: { r: Ricetta; dati: Dati; onApri: (a: Aperta) => void }) {
  const p = dati.piano;
  const n = p.sel[r.id] || 0;
  const sl = salseDi(r, dati.salse);
  const conScelte = haScelte(r) || sl.length > 0;
  let scelte = '';
  if (n > 0 && conScelte) {
    const s = dati.salse.find((x) => x.id === p.salsaDi[r.id]);
    const parti = sceltiTesto(r, p);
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
}

function CartaSalsa({ s, n }: { s: Ricetta; n: number }) {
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
}

export default function Pasti() {
  const { dati } = useStato();
  const [cerca, setCerca] = useState('');
  const [aperta, setAperta] = useState<Aperta | null>(null);

  const trovate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return (dati?.ricette ?? []).filter((r) => String(r.nome || '').toLowerCase().includes(q));
  }, [dati?.ricette, cerca]);

  if (!dati) {
    return (
      <Schermo tab>
        <QSkeleton box label="Carico i dati" />
      </Schermo>
    );
  }

  const scelti = Object.values(dati.piano.sel).reduce((a, b) => a + (b > 0 ? b : 0), 0);
  const riassunto = scelti
    ? `${scelti} ${scelti === 1 ? 'pasto scelto' : 'pasti scelti'}: gli ingredienti sono già nella lista.`
    : 'Tocca + sui pasti che vuoi cucinare: gli ingredienti finiscono nella lista.';
  const ricettaAperta = aperta ? dati.ricette.find((r) => r.id === aperta.id) ?? null : null;

  return (
    <>
      <Schermo tab>
        {dati.ricette.length ? (
          <>
            <Campo label="Cerca una ricetta" value={cerca} onChangeText={setCerca} returnKeyType="search" autoCorrect={false} />
            <Nota>{riassunto}</Nota>
            {trovate.length ? (
              <View style={{ gap: S[4] }}>
                {trovate.map((r, i) => (
                  <Entrata key={r.id} i={i}>
                    <CartaPasto r={r} dati={dati} onApri={setAperta} />
                  </Entrata>
                ))}
              </View>
            ) : null}
            <Apri show={trovate.length === 0}>
              <Nota>Nessuna ricetta con questo nome.</Nota>
            </Apri>
          </>
        ) : (
          <QEmpty
            title="Nessuna ricetta ancora"
            text="Aggiungi la prima nella scheda Ricette."
            action={{ label: 'Vai alle ricette', onPress: () => router.navigate('/ricette') }}
          />
        )}

        {dati.salse.length ? (
          <>
            <Etichetta>Salse</Etichetta>
            <Nota>Di solito te le propone l&apos;app quando aggiungi una ricetta. Qui puoi aggiungerne in più.</Nota>
            <View style={{ gap: S[4] }}>
              {dati.salse.map((s, i) => (
                <Entrata key={s.id} i={i}>
                  <CartaSalsa s={s} n={dati.piano.salse[s.id] || 0} />
                </Entrata>
              ))}
            </View>
          </>
        ) : null}
      </Schermo>
      <SceltaPasto ricetta={ricettaAperta} modo={aperta?.modo ?? 'aggiungi'} onChiudi={() => setAperta(null)} />
    </>
  );
}

/** How many of a meal: the sage stepper, collapsed at zero so only + shows until the meal is added. */
function Porzioni({ n, nome, onCambia }: { n: number; nome: string; onCambia: (delta: number) => void }) {
  return (
    <Contatore
      value={n}
      onChange={(v) => onCambia(v - n)}
      minusLabel={`Togli una porzione di ${nome}`}
      plusLabel={`Aggiungi ${nome}`}
      valueLabel={`${n} in lista`}
    />
  );
}
