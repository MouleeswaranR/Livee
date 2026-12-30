import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {ignores: ['.local/**', 'dist/**', 'test-results/**', 'node_modules/**']},
  js.configs.recommended, ...ts.configs.recommended,
  { files:['**/*.mjs'], languageOptions:{globals:{console:'readonly',process:'readonly'}} }
)
