import { FlatCompat } from '@eslint/eslintrc';
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
export default [...compat.extends('next/core-web-vitals', 'next/typescript'), { ignores: ['.next/**', 'worker/**', 'next-env.d.ts', '*.config.mjs'] }];
