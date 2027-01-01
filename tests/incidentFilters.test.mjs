import assert from 'node:assert/strict'
import test from 'node:test'
import { clearIncidentFilters, incidentFilters, withIncidentFilters } from '../src/pages/portal/incidentFilters.ts'

test('incident lists default to all time while explicit time ranges still work', () => {
  for (const query of ['', 'range=all', 'range=invalid&status=unknown&page=-1&unread=false']) {
    assert.deepEqual(incidentFilters(new URLSearchParams(query)), {
      range: 'all', status: undefined, unread: false, page: 1,
    })
  }
  for (const range of ['24h', '7d', '30d']) {
    assert.equal(incidentFilters(new URLSearchParams({ range })).range, range)
  }
})

test('changing unread only resets the page and preserves range and status during pagination', () => {
  const original = new URLSearchParams('tab=incidents&range=24h&status=resolved&page=3')
  const filtered = withIncidentFilters(original, { unread: true })
  assert.equal(filtered.toString(), 'tab=incidents&range=24h&status=resolved&unread=true')
  assert.equal(original.get('page'), '3')
  const next = withIncidentFilters(filtered, { page: 2 })
  assert.deepEqual(incidentFilters(next), { range: '24h', status: 'resolved', unread: true, page: 2 })
  assert.equal(withIncidentFilters(next, { unread: false }).toString(), 'tab=incidents&range=24h&status=resolved')
})

test('view unread incidents removes conflicting filters and leaving the tab clears incident parameters', () => {
  const params = new URLSearchParams('tab=incidents&range=7d&status=firing&page=2&other=keep')
  const unread = withIncidentFilters(params, { range: 'all', status: undefined, unread: true })
  assert.equal(unread.toString(), 'tab=incidents&other=keep&unread=true')
  clearIncidentFilters(unread)
  assert.equal(unread.toString(), 'tab=incidents&other=keep')
})
