/** Host half: persists the global-pinned session ids and serves the same-origin state route. */
import { createPinScopeHandler, defaultStateFile, PinScopeStore, ROUTE } from './host.js'

export const inject = ['webServer']

export function apply(ctx) {
  const store = new PinScopeStore(defaultStateFile())
  const handler = createPinScopeHandler(store)
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler,
  }), 'pin-scopes: host state route')
}

export { PinScopeStore } from './host.js'
