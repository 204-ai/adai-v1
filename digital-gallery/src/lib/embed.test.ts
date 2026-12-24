import { describe, expect, it } from 'vitest'
import { readHello, readView } from './embed.ts'
import { nextMode } from './layout.ts'

const hello = { adai: 'embed-hello', keys: ['Escape', 'd'], views: ['gallery', 'vortex', 'city'] }

describe('framed by the field', () => {
  it('hands back only keys it has no use for', () => {
    expect(readHello(hello, 'http://a.example')).toEqual({ origin: 'http://a.example', keys: ['Escape', 'd'], views: ['gallery', 'vortex', 'city'] })
    expect(readHello({ ...hello, keys: [' ', 'v', 'd', 3] }, 'http://a.example')?.keys).toEqual(['d'])
  })
  it('never offers the field inside the field', () => {
    const host = readHello({ ...hello, views: ['field', 'city', 'gallery', 'nope'] }, 'http://a.example')!
    expect(host.views).toEqual(['gallery', 'city'])
    expect(nextMode('city', host.views)).toBe('gallery')
    expect(readView({ adai: 'embed-view', view: 'field' }, host)).toBeNull()
    expect(readView({ adai: 'embed-view', view: 'city' }, host)).toBe('city')
  })
  it('ignores anything else', () => {
    for (const d of [null, 'x', {}, { ...hello, keys: 'd' }, { ...hello, views: ['field'] }, { ...hello, views: undefined }]) expect(readHello(d, 'http://a.example')).toBeNull()
  })
})
