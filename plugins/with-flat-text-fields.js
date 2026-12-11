// Text fields without Android's own underline. The Expo template gives every EditText the
// material background (rn_edit_text_material), which draws a dark line inside Quiete's flat
// field border; `underlineColorAndroid` does not remove it. Quiete fields draw their own border,
// so the app theme sets no native background at all.
const { withAndroidStyles } = require('expo/config-plugins');

module.exports = (config) =>
  withAndroidStyles(config, (cfg) => {
    const app = cfg.modResults.resources.style?.find((s) => s.$.name === 'AppTheme');
    if (app) {
      app.item = (app.item || []).filter((i) => i.$.name !== 'android:editTextBackground');
      app.item.push({ $: { name: 'android:editTextBackground' }, _: '@android:color/transparent' });
    }
    return cfg;
  });
