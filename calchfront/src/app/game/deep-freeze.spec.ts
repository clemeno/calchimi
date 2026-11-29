import { DEEP_FREEZE } from './deep-freeze'

// every other test leans on it: a helper that froze nothing would let a mutating rule pass
describe('DEEP_FREEZE', () => {
  it('makes a write to a nested object throw', () => {
    const value = DEEP_FREEZE({ outer: { inner: [1] } })

    expect(() => { (value.outer.inner as number[]).push(2) }).toThrow(TypeError)
  })
})
