// the root config (cme-utils', adapted), plus the browser globals, the Angular rules, and the game core's import boundary (ADR 0002)
import angular from 'angular-eslint'
import { IS_SET } from 'cme-utils'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import rootOptionList, { RESTRICTED_SYNTAX_LIST } from '../eslint.config.mjs'

// the root config's unscoped entries name plugins neostandard registers for code files only: keep them off the templates
const codeFileList = ['**/*.{js,mjs,cjs,ts}']

function TO_CODE_FILE_OPTION (v) {
  const bGlobalIgnore = Object.keys(v).every(key => ['ignores', 'name'].includes(key))
  return (bGlobalIgnore || IS_SET(v.files)) ? v : { ...v, files: codeFileList }
}

const optionList = defineConfig([
  { ignores: ['dist/**', '.angular/**'] },
  ...rootOptionList.map(TO_CODE_FILE_OPTION),
  { languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.ts'],
    extends: [angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'app', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'app', style: 'kebab-case' }],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
  {
    files: ['src/app/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@angular/*', 'three', 'three/*', 'camera-controls', '@recast-navigation/*'],
              message: 'The game core is framework-free (ADR 0002): no Angular, Three.js, camera-controls or recast.',
            },
          ],
        },
      ],
    },
  },
  {
    // a test hands a rule only frozen state, so a rule writing into its input throws (AGENTS.md, Tests); this catches a rule's output passed straight on
    files: ['src/app/game/**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...RESTRICTED_SYNTAX_LIST,
        {
          selector: 'Property[key.name="state"][value.type="CallExpression"][value.callee.name!="DEEP_FREEZE"]',
          message: 'A test hands a rule frozen state: wrap it, `state: DEEP_FREEZE<GameState>(…)`.',
        },
      ],
    },
  },
])

export default optionList
