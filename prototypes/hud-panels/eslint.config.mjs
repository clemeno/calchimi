// the root config, plus the browser globals this page runs with; build output and the Angular cache stay out
import globals from 'globals'
import rootOptionList from '../../eslint.config.mjs'

export default [{ ignores: ['dist/**', '.angular/**'] }, ...rootOptionList, { languageOptions: { globals: globals.browser } }]
