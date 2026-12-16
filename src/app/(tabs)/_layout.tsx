import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { BookOpen, ListChecks, Settings2, UtensilsCrossed } from 'lucide-react-native';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QBadge, QFloatingTabBar, useQTransitions, type QTabItem } from 'quiete';
import { daPrendere, listaDi } from '../../lib/spesa';
import { useDati } from '../../lib/store';
import { C, ICON } from '../../lib/theme';
import { Testata } from '../_layout';

const ICONE = { index: ListChecks, pasti: UtensilsCrossed, ricette: BookOpen, altro: Settings2 } as const;

/** How many products are still to buy, for the number on the Lista tab. */
function useDaPrendere() {
  const dati = useDati();
  return useMemo(() => (dati ? listaDi(dati).filter((v) => daPrendere(v, dati.piano)).length : 0), [dati]);
}

/** The Quiete tab bar, floating at the bottom within thumb reach, icons only (24px) as in the gym
 *  app; the titles stay as the tabs' accessibility labels. */
function BarraSchede({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const n = useDaPrendere();
  const items: QTabItem[] = state.routes.map((route) => {
    const Icona = ICONE[route.name as keyof typeof ICONE] ?? ListChecks;
    return {
      label: descriptors[route.key].options.title ?? route.name,
      icon: (color, size) => {
        const icona = <Icona color={color} size={size} strokeWidth={ICON.stroke} />;
        return route.name === 'index' ? <QBadge n={n}>{icona}</QBadge> : icona;
      },
    };
  });
  return (
    <QFloatingTabBar
      iconOnly
      // The dimple sits low on the right: the counter on the Lista icon takes the top right.
      dimple="bottom"
      bottomInset={insets.bottom}
      items={items}
      index={state.index}
      onChange={(i) => {
        const route = state.routes[i];
        const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!ev.defaultPrevented) navigateToTab(route.key);
      }}
    />
  );
}

export default function TabsLayout() {
  const { tabs } = useQTransitions();
  return (
    <Tabs
      tabBar={(p) => <BarraSchede {...p} />}
      screenOptions={{
        ...tabs,
        header: (p) => <Testata {...p} />,
        headerTransparent: true,
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Lista' }} />
      <Tabs.Screen name="pasti" options={{ title: 'Pasti' }} />
      <Tabs.Screen name="ricette" options={{ title: 'Ricette' }} />
      <Tabs.Screen name="altro" options={{ title: 'Altro' }} />
    </Tabs>
  );
}
