import js from '@eslint/js';
import globals from 'globals';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      // Legacy pre-overhaul views/components/data preserved untouched on disk until Gate 3/4
      'src/views/*.jsx',
      'src/components/dsa/**',
      'src/components/ml/**',
      'src/components/cockpit/CockpitHeader.jsx',
      'src/components/cockpit/CommandBar.jsx',
      'src/components/cockpit/GapAnalyzer.jsx',
      'src/components/cockpit/HUDRadar.jsx',
      'src/components/cockpit/InterviewMode.jsx',
      'src/components/cockpit/PatternMatrix.jsx',
      'src/components/cockpit/ProjectAutopsy.jsx',
      'src/components/cockpit/TerminalActivityLog.jsx',
      'src/components/cockpit/ThreatDetector.jsx',
      'src/components/cockpit/ToastNotifier.jsx',
      'src/data/**',
      'src/hooks/**',
      'src/utils/localStorage_migrator.js'
    ]
  },
  js.configs.recommended,
  {
    files: ['*.config.js', 'scripts/**/*.mjs', 'api/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node
      }
    }
  },
  {
    files: ['src/**/*.{js,jsx}', 'tests/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true }
      },
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks
    },
    settings: {
      react: { version: '18.3' }
    },
    rules: {
      'react/jsx-uses-react': 'off',
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
    }
  }
];
