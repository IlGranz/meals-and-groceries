import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** True while the screen is the one in view. Mascot motion uses it to stop when the screen is covered. */
export function useSchermoVisibile() {
  const [visibile, setVisibile] = useState(true);
  useFocusEffect(useCallback(() => {
    setVisibile(true);
    return () => setVisibile(false);
  }, []));
  return visibile;
}
