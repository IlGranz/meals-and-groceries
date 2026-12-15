// The sheet that asks, for a meal with alternatives or sauces, which ones to use (Quiete, Sheet:
// a short task that belongs to the current screen). One page; the choices are chips that act as
// radio buttons. Every option of a group is visible at once: the chips wrap onto more rows instead
// of scrolling sideways (the owner's choice; Quiete's Chip guideline says a scrolling row).
import { useState } from 'react';
import { Text, View } from 'react-native';
import { QButton, QChip, QSheet, qText, useQSheet } from 'quiete';
import { Apri } from './ui';
import { scegli, useStato } from '../lib/store';
import { formatQta, ingredienti, isGruppo, maiuscola, salseDi, type Ing, type Ricetta } from '../lib/spesa';
import { C, S } from '../lib/theme';
import { mostraToast } from '../lib/toast';

type Modo = 'aggiungi' | 'modifica';

export function SceltaPasto({ ricetta, modo, onChiudi }: { ricetta: Ricetta | null; modo: Modo; onChiudi: () => void }) {
  // The sheet keeps showing the last recipe while it slides away, after the parent clears it.
  // Adjusted during render when the parent opens a recipe (React: "storing information from
  // previous renders"), so a new opening starts with fresh choices. A background refresh hands a
  // new object for the same recipe while the sheet is open: that only updates what is shown and
  // keeps the choices already made.
  const [mostrata, setMostrata] = useState<Ricetta | null>(ricetta);
  const [prima, setPrima] = useState<Ricetta | null>(ricetta);
  const [chiave, setChiave] = useState(0);
  if (ricetta !== prima) {
    setPrima(ricetta);
    if (ricetta) {
      setMostrata(ricetta);
      if (ricetta.id !== prima?.id) setChiave((k) => k + 1);
    }
  }

  return (
    <QSheet
      visible={ricetta != null}
      onClose={onChiudi}
      label={mostrata?.nome ?? 'Scegli'}
      pages={[mostrata ? <Pagina key={chiave} ricetta={mostrata} modo={modo} /> : <View key="vuota" />]}
    />
  );
}

const etichetta = (o: Ing) => {
  const q = formatQta(o.qta, o.unita);
  return maiuscola(o.nome) + (q ? ` · ${q}` : '');
};

function Pagina({ ricetta, modo }: { ricetta: Ricetta; modo: Modo }) {
  const sheet = useQSheet();
  const { dati } = useStato();
  const piano = dati?.piano;
  const salse = salseDi(ricetta, dati?.salse ?? []);
  const gruppi = ingredienti(ricetta)
    .map((r, gi) => ({ r, gi }))
    .filter((x) => isGruppo(x.r));

  // The choices of this opening only: they reach the plan when confirmed.
  const [scelte, setScelte] = useState<Record<string, number>>(() => {
    const prima = piano?.scelte[ricetta.id] ?? {};
    const out: Record<string, number> = {};
    for (const { gi } of gruppi) out[gi] = prima[gi] ?? 0;
    return out;
  });
  const [salsa, setSalsa] = useState<string>(() =>
    piano && ricetta.id in piano.salsaDi ? piano.salsaDi[ricetta.id] : salse[0]?.id ?? '',
  );

  const conferma = () => {
    scegli(ricetta.id, scelte, salse.length ? salsa : null, modo === 'aggiungi');
    mostraToast(modo === 'aggiungi' ? 'Aggiunto alla lista' : 'Scelte salvate');
    sheet.close();
  };

  return (
    <View style={{ gap: S[5], paddingBottom: S[2] }}>
      <Text style={[qText.title2, { color: C.ink }]}>{ricetta.nome}</Text>
      {gruppi.map(({ r, gi }) => {
        if (!isGruppo(r)) return null;
        return (
          <View key={gi} style={{ gap: S[3] }}>
            <Text style={[qText.headline, { color: C.ink }]}>{r.scelta || 'Scegli'}</Text>
            <Riga>
              {r.opzioni.map((o, oi) => {
                const on = (scelte[gi] ?? 0) === oi;
                return <QChip key={oi} label={etichetta(o)} on={on} onPress={() => setScelte((s) => ({ ...s, [gi]: oi }))} />;
              })}
            </Riga>
          </View>
        );
      })}
      <Apri show={salse.length > 0}>
        <View style={{ gap: S[3] }}>
          <Text style={[qText.headline, { color: C.ink }]}>Vuoi aggiungere la salsa?</Text>
          <Riga>
            {salse.map((s) => (
              <QChip key={s.id} label={s.nome} on={salsa === s.id} onPress={() => setSalsa(s.id)} />
            ))}
            <QChip label="No, senza salsa" on={salsa === ''} onPress={() => setSalsa('')} />
          </Riga>
        </View>
      </Apri>
      <View style={{ gap: S[2], marginTop: S[2] }}>
        <QButton block label={modo === 'aggiungi' ? 'Aggiungi alla lista' : 'Salva le scelte'} onPress={conferma} />
        <QButton block variant="ghost" label="Annulla" onPress={sheet.close} />
      </View>
    </View>
  );
}

/** The chips of one group, wrapping onto as many rows as they need: space-2 between chips (Quiete,
 *  Chip) and space-4 between rows, so the raised chips' shadows never touch (Quiete, Space). */
function Riga({ children }: { children: React.ReactNode }) {
  return (
    <View testID="opzioni" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S[2], rowGap: S[4], paddingVertical: S[2] }}>
      {children}
    </View>
  );
}
