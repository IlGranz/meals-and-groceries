import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { QButton, QCard, QEmpty, QMascotMotion, QSkeleton, qEase, useQ } from 'quiete';
import { motion } from '../../../assets/motion/motion';
import { Etichetta, Illustrazione, Nota, Schermo } from '../../components/ui';
import { ingredienti, isGruppo, type Ricetta } from '../../lib/spesa';
import { useDati } from '../../lib/store';
import { useSchermoVisibile } from '../../lib/useSchermoVisibile';
import { D, S } from '../../lib/theme';

type Tipo = 'ricette' | 'salse';

/** The ingredient names on one line, alternatives as "a / b", cut at about 90 characters. */
function anteprima(r: Ricetta) {
  const t = ingredienti(r).map((i) => (isGruppo(i) ? i.opzioni.map((o) => o.nome).join(' / ') : i.nome)).join(', ');
  return t.length > 90 ? t.slice(0, 89).trimEnd() + '…' : t;
}

const apri = (tipo: Tipo, id?: string) => router.push({ pathname: '/ricetta', params: id ? { tipo, id } : { tipo } });

/** `mascotte`: false when another mascot is already on the screen (one at a time). */
function Elenco({ tipo, voci, vuoto, mascotte = true }: { tipo: Tipo; voci: Ricetta[]; vuoto: { titolo: string; testo?: string }; mascotte?: boolean }) {
  const { reduce } = useQ();
  const visibile = useSchermoVisibile();
  if (!voci.length) {
    return (
      <View>
        {!mascotte ? null : tipo === 'ricette'
          ? <Illustrazione source={require('../../../assets/empty/meals-ricette.png')} width={132} />
          : <View style={{ alignSelf: 'center' }}><QMascotMotion motion={motion} size={96} paused={!visibile} tapHappy /></View>}
        <QEmpty title={vuoto.titolo} text={vuoto.testo} />
      </View>
    );
  }
  return (
    <View style={{ gap: S[4] }}>
      {voci.map((r, i) => (
        <Animated.View
          key={r.id}
          entering={reduce || i >= 8 ? undefined : FadeInDown.duration(D.slow).easing(qEase.soft).delay(i * D.stagger)}
        >
          <QCard title={r.nome} meta={anteprima(r) || 'Nessun ingrediente'} onPress={() => apri(tipo, r.id)} />
        </Animated.View>
      ))}
    </View>
  );
}

export default function RicetteScreen() {
  const dati = useDati();
  return (
    <Schermo tab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S[4] }}>
        <QButton label="Nuova ricetta" onPress={() => apri('ricette')} />
        <QButton variant="soft" label="Nuova salsa" onPress={() => apri('salse')} />
      </View>
      {dati ? (
        <>
          <Etichetta>Ricette</Etichetta>
          <Elenco tipo="ricette" voci={dati.ricette} vuoto={{ titolo: 'Nessuna ricetta ancora', testo: 'Aggiungi la prima.' }} />
          <Etichetta>Salse</Etichetta>
          <Elenco tipo="salse" mascotte={dati.ricette.length > 0} voci={dati.salse} vuoto={{ titolo: 'Nessuna salsa ancora' }} />
          <Nota>Puoi anche chiedere a Claude di aggiungere una ricetta: scrive nel Foglio e l&apos;app si aggiorna da sola.</Nota>
        </>
      ) : (
        <QSkeleton box label="Carico i dati" />
      )}
    </Schermo>
  );
}
