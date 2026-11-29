// the root config, plus the browser globals this page runs with
import globals from 'globals'
import rootOptionList from '../../eslint.config.mjs'

export default [...rootOptionList, { languageOptions: { globals: globals.browser } }]
