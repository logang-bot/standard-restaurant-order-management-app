import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  { ignores: ['dist', 'target', 'src-tauri', 'backend', 'node_modules'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { react, 'react-hooks': reactHooks },
    settings: { react: { version: 'detect' } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // All user-visible text comes from src/strings/es.ts, never from JSX literals.
      'react/jsx-no-literals': ['error', { noStrings: true, ignoreProps: true }],
      // The app's own dialog grows out of its button and goes back into it.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'radix-ui',
              importNames: ['Dialog', 'AlertDialog'],
              message: 'Use @/components/ui/dialog, which has the motion of every dialog.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/ui/dialog.tsx'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // Tests may write expected text directly.
    files: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'react/jsx-no-literals': 'off' },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,ts}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
)
