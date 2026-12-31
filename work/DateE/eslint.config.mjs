import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {ignores: ['.local/**', 'dist/**', 'test-results/**', 'node_modules/**', 'desktop/node_modules/**', 'desktop/release/**']},
  js.configs.recommended, ...ts.configs.recommended,
  { files:['**/*.mjs'], languageOptions:{globals:{console:'readonly',process:'readonly',URL:'readonly',setTimeout:'readonly',fetch:'readonly',AbortSignal:'readonly'}} },
  {
    files:['desktop/**/*.cjs'],
    languageOptions:{
      sourceType:'commonjs',
      globals:{require:'readonly',module:'readonly',exports:'readonly',__dirname:'readonly',process:'readonly',console:'readonly',URL:'readonly',setTimeout:'readonly',clearTimeout:'readonly',window:'readonly'}
    },
    rules:{'@typescript-eslint/no-require-imports':'off'}
  }
)
