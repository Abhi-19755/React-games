import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/dist', '**/node_modules', '**/public', 'tools/forge/**'] },
  ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }], '@typescript-eslint/no-non-null-assertion': 'off', 'no-console': ['error', { allow: ['log', 'error', 'warn'] }], eqeqeq: 'error', 'no-restricted-syntax': ['error', { selector: "MemberExpression[object.name='Math'][property.name='random']", message: 'Use the seeded generator where a fight is decided.' }] } },
  { files: ['apps/**', 'tools/**', 'tests/**'], rules: { 'no-restricted-syntax': 'off' } },
);
