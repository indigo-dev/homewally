import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', '.claude/worktrees', 'node_modules', 'android', 'public/symbols', 'public/weather-icons'] },
  {
    // Cloudflare worker and service worker run in a worker scope
    files: ['worker/**/*.js', 'public/sw.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['*.config.ts'],
    extends: [...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-restricted-globals': [
        'error',
        { name: 'confirm', message: 'Use <ConfirmDialog /> instead of native confirm() (DESIGN_SYSTEM DS-01).' },
        { name: 'alert', message: 'Use <OverlayToast /> or <ConfirmDialog /> instead of native alert() (DESIGN_SYSTEM DS-01).' },
        { name: 'prompt', message: 'Use a proper <Modal /> form instead of native prompt() (DESIGN_SYSTEM DS-01).' },
        { name: 'speechSynthesis', message: 'Use speak()/stopSpeaking() from src/native/speech.ts (DESIGN_SYSTEM DS-02).' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'confirm', message: 'Use <ConfirmDialog /> instead of window.confirm() (DESIGN_SYSTEM DS-01).' },
        {
          object: 'window',
          property: 'alert',
          message: 'Use <OverlayToast /> or <ConfirmDialog /> instead of window.alert() (DESIGN_SYSTEM DS-01).',
        },
        { object: 'window', property: 'prompt', message: 'Use a proper <Modal /> form instead of window.prompt() (DESIGN_SYSTEM DS-01).' },
        {
          object: 'window',
          property: 'speechSynthesis',
          message: 'Use speak()/stopSpeaking() from src/native/speech.ts (DESIGN_SYSTEM DS-02).',
        },
      ],
    },
  },
  {
    // The native speech bridge is the single allowed caller of Web Speech API
    files: ['src/native/speech.ts', 'src/native/speech.test.ts'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    files: ['scripts/**/*.mjs', 'backends/firebase/*.mjs', 'eslint.config.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
);
