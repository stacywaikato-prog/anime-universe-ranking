import { FlatCompat } from '@eslint/eslintrc';
import nextPlugin from '@next/eslint-plugin-next';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
  ...compat.extends('next/typescript'),
  // Registered directly so `next build` detects the Next.js plugin (and its rules run).
  {
    plugins: { '@next/next': nextPlugin },
    rules: { ...nextPlugin.configs.recommended.rules, ...nextPlugin.configs['core-web-vitals'].rules },
  },
  ...compat.extends('plugin:react-hooks/recommended'),
  { ignores: ['.next/**', 'worker/**', 'next-env.d.ts'] },
];
