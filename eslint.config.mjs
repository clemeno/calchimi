// cme-utils' eslint.config.mjs (https://github.com/clemeno/cme-utils/blob/main/eslint.config.mjs), adapted:
// - its runtime rules (a util runs in a browser, on Node and on bun) and its bun test-table rules stay in cme-utils;
// - the core ESLint part of its TypeScript rules also covers JavaScript here, so every .js and .ts file follows them.
import tsEslintParser from '@typescript-eslint/parser'
import neostandard, { resolveIgnoresFromGitignore } from 'neostandard'
import { MAX_RETURN_STATEMENTS_PER_FUNCTION_PLUGIN } from 'cme-utils/m/max-return-statements-per-function.plugin.js'

const coreRules = {
  'func-style': ['error', 'declaration', { allowTypeAnnotation: true }],
  'no-implicit-coercion': 'error',
  'prefer-template': 'error',
}

const tsRules = {
  '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports' }],
  '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true }],
  '@typescript-eslint/no-floating-promises': [
    'error',
    {
      // camera-controls' promises only tell when a transition ends and never reject; a render loop must not wait for them
      allowForKnownSafeCalls: [
        { from: 'package', package: 'camera-controls', name: ['moveTo', 'rotateAzimuthTo', 'setFocalOffset', 'dollyTo', 'setLookAt'] },
      ],
    },
  ],
  '@typescript-eslint/prefer-optional-chain': 'error',
  '@typescript-eslint/strict-boolean-expressions': ['error', { allowString: false, allowNumber: false, allowNullableObject: false }],
  '@typescript-eslint/restrict-template-expressions': [
    'error',
    {
      allowAny: false,
      allowArray: false,
      allowBoolean: false,
      allowNever: false,
      allowNullish: false,
      allowNumber: true,
      allowRegExp: false,
    },
  ],
}

// exported, so a package config extending the list for some files keeps it whole (a rule's options replace, never merge)
export const RESTRICTED_SYNTAX_LIST = [
  {
    selector: 'BreakStatement',
    message: 'break is forbidden — refactor with if or array methods (find/some/every/findIndex). For a justified case use // eslint-disable-next-line no-restricted-syntax with a comment explaining why.',
  },
  {
    selector: 'SwitchStatement',
    message: 'switch is forbidden — use an if/else-if chain or a key→handler lookup map. For a justified case use // eslint-disable-next-line no-restricted-syntax with a comment explaining why.',
  },
  {
    selector: 'CallExpression[callee.property.name="forEach"]',
    message: 'forEach is forbidden — use a for...of loop, over GET_OBJECT_ENTRY_LIST or Array.entries() when the key or index is used.',
  },
  {
    selector: 'TSEnumDeclaration',
    message: 'TypeScript enum is forbidden — use export const values instead. No magic numbers or strings, just named constants.',
  },
  {
    selector: 'BinaryExpression[operator=/^[!=]==$/] > :matches(Identifier[name="undefined"], Literal[raw="null"])',
    message: 'test for null or undefined with IS_SET(x) from cme-utils, a type guard.',
  },
  {
    // a destructuring default fills undefined only and lets null through
    selector: 'ObjectPattern > Property > AssignmentPattern',
    message: 'default with nullish coalescing (_.y ?? 0), not a destructuring default.',
  },
  {
    // a Buffer is a Uint8Array<ArrayBufferLike>: an input typed Uint8Array<ArrayBuffer> refuses it (interfaces mirroring Web Crypto keep their narrow types)
    selector: ':function > .params TSTypeReference[typeName.name=/^(Uint8|Int8|Uint8Clamped|Uint16|Int16|Uint32|Int32|Float32|Float64|BigUint64|BigInt64)Array$/][typeArguments]',
    message: 'type a typed-array input without its buffer argument (Uint8Array, not Uint8Array<ArrayBuffer>), so a Buffer or any Uint8Array fits; copy it with new Uint8Array(x) where an API wants an ArrayBuffer-backed view.',
  },
]

const optionList = [
  // global ignores from the .gitignore (node_modules/, dist...): neostandard 0.14 applies its own `ignores` option to its layers only
  { ignores: resolveIgnoresFromGitignore() },
  ...neostandard({
    ts: true,
  }),
  {
    rules: {
      ...coreRules,
      curly: ['error', 'all'],
      // strict even against null (neostandard ignores it): IS_SET tells null or undefined apart from a value
      eqeqeq: ['error', 'always'],
      'no-plusplus': 'error',
      'no-dupe-else-if': 'error',
      'no-lonely-if': 'error',
      'no-continue': 'error',
      // an invisible character in a string or template is written as an escape (\u202f, \u200B), so it shows in the diff
      'no-irregular-whitespace': ['error', { skipStrings: false, skipTemplates: false }],
      'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX_LIST],
      yoda: 0,
      'max-params': ['warn', 1],
      '@stylistic/arrow-parens': ['error', 'as-needed'],
      '@stylistic/comma-dangle': [
        'warn',
        {
          arrays: 'always-multiline',
          objects: 'always-multiline',
          imports: 'always-multiline',
          exports: 'always-multiline',
          functions: 'never',
        },
      ],
    },
  },
  {
    plugins: { 'max-return-statements-per-function': MAX_RETURN_STATEMENTS_PER_FUNCTION_PLUGIN },
    rules: {
      'max-return-statements-per-function/max-return-statements-per-function': ['error', 1],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tsEslintParser,
      // each package (calchfront, calchback) brings its own tsconfig.json
      parserOptions: { projectService: true },
    },
    rules: tsRules,
  },
]

export default optionList
