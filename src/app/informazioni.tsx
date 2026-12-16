// Informazioni, from Altro: the app's name and the version that is running, signed by Quiete.
// Three taps on the basket: Sassolino rises among the vegetables and stays until you leave.
import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QAbout, qTopBarHeight } from 'quiete';
import { motion } from '../../assets/motion/motion';
import { S } from '../lib/theme';

const art = {
  idle: motion.idle.frames[0],
  pose: require('../../assets/poses/basket-happy.png'),
  pebble: require('../../assets/poses/pebble-idle.png'),
  happy: motion.happy,
};

export default function Informazioni() {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: qTopBarHeight(insets.top) + S[2], paddingHorizontal: S[4], paddingBottom: insets.bottom + S[6] }}>
      <QAbout scene="meals" art={art} name="Pasti e spesa" version={`Versione ${Constants.expoConfig?.version ?? ''}`.trim()} focused={focused} mascotLabel="Il cestino" />
    </ScrollView>
  );
}
