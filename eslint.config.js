// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Controls come from Quiete, so they look and behave the same in every app and change in one
// place. These rules stop a control from being rebuilt here by hand: no raw touchables, and no
// Lucide icons that Quiete already draws inside its controls (check, plus, minus, close).
const quieteControls = {
  files: ['src/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-imports': ['error', {
      paths: [
        {
          name: 'react-native',
          importNames: ['Pressable', 'TouchableOpacity', 'TouchableHighlight', 'TouchableWithoutFeedback', 'Switch', 'Button'],
          message: 'Use a Quiete control (QButton, QIconButton, QChip, QCheckRow, QStepper, QSwitch) or QPressable.',
        },
        {
          name: 'lucide-react-native',
          importNames: ['Check', 'Plus', 'Minus', 'X'],
          message: 'Quiete draws these: QIconButton icon="check" | "plus" | "minus" | "close", QCheck, QStepper.',
        },
      ],
    }],
  },
};

module.exports = defineConfig([
  expoConfig,
  quieteControls,
  { ignores: ['dist/*', 'apps-script/*'] },
]);
