import { loadI18n } from './load-i18n.mjs'
loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ width: 0, height: 0, getContext: () => null }) }
