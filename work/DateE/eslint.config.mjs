import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {ignores: ['.local/**', 'dist/**', 'desktop/release/**', 'test-results/**', 'node_modules/**']},
  js.configs.recommended, ...ts.configs.recommended,
  { files:['**/*.mjs'], languageOptions:{globals:{URL:'readonly',console:'readonly',process:'readonly'}} }
)
