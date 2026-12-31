import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {ignores: ['.local/**', 'dist/**', 'desktop/release/**', 'test-results/**', 'node_modules/**']},
  js.configs.recommended, ...ts.configs.recommended,
  { files:['desktop/preload.cjs'],languageOptions:{globals:{window:'readonly'}} },
  { files:['desktop/scripts/*.mjs'],languageOptions:{globals:{fetch:'readonly',AbortSignal:'readonly',setTimeout:'readonly'}} },
  { files:['desktop/*.cjs'], languageOptions:{sourceType:'commonjs',globals:{__dirname:'readonly',URL:'readonly',process:'readonly',console:'readonly',Buffer:'readonly',setTimeout:'readonly',clearTimeout:'readonly'}},rules:{'@typescript-eslint/no-require-imports':'off'} },
  { files:['**/*.mjs'], languageOptions:{globals:{URL:'readonly',console:'readonly',process:'readonly'}} }
)
