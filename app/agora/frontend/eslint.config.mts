import globals from "globals";
import tseslint from "typescript-eslint";
import pluginReact from "eslint-plugin-react";
import pluginA11y from "eslint-plugin-jsx-a11y";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    // Artefactos generados: nunca lintearlos
    ignores: ["dist/", "coverage/", "dev-dist/"],
  },
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    languageOptions: {
      globals: globals.browser,
    },
    settings: {
      react: { version: 'detect' } // ✅ FIX: Elimina warning React
    }
  },
  tseslint.configs.recommended,
  {
    ...pluginReact.configs.flat.recommended,
    rules: {
      ...pluginReact.configs.flat.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
    }
  },
  pluginA11y.flatConfigs.recommended,
  {
    rules: {
      // ✅ FIX: any pasa a warn (no rompe CI)
      '@typescript-eslint/no-explicit-any': 'warn',
      // a11y: solo warn para no bloquear CI en código existente
      // (deuda registrada en Fase 0 del plan de profesionalización:
      //  48 labels sin control asociado, 6 autofocus, 2 media sin captions)
      'jsx-a11y/click-events-have-key-events': 'warn',
      'jsx-a11y/no-static-element-interactions': 'warn',
      'jsx-a11y/label-has-associated-control': 'warn',
      'jsx-a11y/no-autofocus': 'warn',
      'jsx-a11y/media-has-caption': 'warn',
      // Bonus: unused vars más permisivo para refactor
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { 
          argsIgnorePattern: '^_', 
          varsIgnorePattern: '^_', 
          caughtErrorsIgnorePattern: '^_' 
        }
      ]
    }
  }
]);
