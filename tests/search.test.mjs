import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forms, has } from '../src/app.js'

test('plurals find the singular', () => {
  assert.ok(has('a restaurant menu', 'menus'))
  assert.ok(has('a box to fold', 'boxes'))
  assert.ok(has('a party invitation', 'parties'))
  assert.ok(has('a bench sketch', 'sketches'))
  assert.ok(has('a glass jar', 'glasses'))
})

test('a term still matches as typed, even when short', () => {
  assert.ok(has('menu', 'm'))
  assert.ok(has('qr code', 'qr'))
  assert.ok(has('a glass jar', 'glass'))
})

test('loose singulars do not match', () => {
  assert.ok(!has('paste the list', 'pass'))
  assert.ok(!has('a mesa', 'mess'))
  assert.ok(!has('a bus stop', 'is'))
  assert.deepEqual(forms('glass'), ['glass', 'glass', 'glass', 'glass'])
})
