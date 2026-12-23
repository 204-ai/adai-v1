// The gallery inside A(DAI)'s field, the other way round from ui/Field.tsx: the field's profile step frames one of the
// 3D views. A framed page keeps the keyboard once it is clicked, so the field asks for the keys it needs back, and
// names the views it offers (never `field`: that would frame the field inside itself). It posts
//
//   { adai: 'embed-hello', keys: ['Escape', 'd'], views: ['gallery', 'vortex', 'city'] }
//
// and is told { adai: 'embed-view', view, work } now and at every change, and { adai: 'embed-key', key } for a key the
// gallery has no use for. { adai: 'embed-view', view } from it switches the view and keeps the work on stage.
import { MODES, type Mode } from './layout.ts'

export interface Host {
  origin: string
  keys: string[]
  views: Mode[]
}

/** the only keys a framing page may have: Escape (once nothing here is left to close) and keys unused here */
const HANDABLE = ['Escape', 'd']

const views = (v: unknown): Mode[] => (Array.isArray(v) ? MODES.filter((m) => m !== 'field' && v.includes(m)) : [])

export function readHello(data: unknown, origin: string): Host | null {
  const d = data as { adai?: unknown; keys?: unknown; views?: unknown } | null
  if (d?.adai !== 'embed-hello' || !Array.isArray(d.keys)) return null
  const offered = views(d.views)
  return offered.length ? { origin, keys: HANDABLE.filter((k) => (d.keys as unknown[]).includes(k)), views: offered } : null
}

export function readView(data: unknown, host: Host): Mode | null {
  const d = data as { adai?: unknown; view?: unknown } | null
  return d?.adai === 'embed-view' ? (host.views.find((m) => m === d.view) ?? null) : null
}
