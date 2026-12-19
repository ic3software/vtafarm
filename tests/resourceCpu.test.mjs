import assert from 'node:assert/strict'
import test from 'node:test'
import { cpuMillicores } from '../src/lib/resourceCpu.ts'

test('CPU values without a suffix are expressed in cores', () => {
  assert.equal(cpuMillicores('1'), 1000)
  assert.equal(cpuMillicores('2'), 2000)
  assert.equal(cpuMillicores('0.25'), 250)
})

test('CPU values with a suffix keep their original scale', () => {
  assert.equal(cpuMillicores('50m'), 50)
  assert.equal(cpuMillicores('1000u'), 1)
  assert.equal(cpuMillicores('1000000n'), 1)
  assert.ok(Number.isNaN(cpuMillicores('1x')))
})
