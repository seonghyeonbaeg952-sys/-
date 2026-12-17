import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasApplicationEdits, hasInquiryEdits, losesDraft } from './publicFormNavigation.ts'

const next = path => new URL(path, 'https://example.invalid')

test('application ignores blank text and empty attachments but includes paper fields, parts and files', () => {
  const initial = { applicant_name: ' ', website: 'trap', desired_parts: [], paper_fields: {}, photo_file: null, recommendation_file: null, privacy_agreed: false }
  assert.equal(hasApplicationEdits(initial), false)
  assert.equal(hasApplicationEdits({ ...initial, paper_fields: { englishName: '  ' } }), false)
  for (const change of [
    { applicant_name: 'Example' }, { paper_fields: { englishName: 'Example' } },
    { desired_parts: ['alto'] }, { photo_file: {} }, { recommendation_file: {} },
  ]) assert.equal(hasApplicationEdits({ ...initial, ...change }), true)
})

test('inquiry defaults and empty answers do not trigger a prompt', () => {
  const initial = { name: '', email: '', phone: '', message: '  ', title: '', type: 'concert_request', privacy_agreed: false }
  assert.equal(hasInquiryEdits(initial, initial.type), false)
  assert.equal(hasInquiryEdits({ ...initial, message: 'Example' }, initial.type), true)
  assert.equal(hasInquiryEdits({ ...initial, type: 'general' }, initial.type), true)
})

test('application stays mounted through language changes and application links, not the guide', () => {
  assert.equal(losesDraft('application', next('/join?lang=en#application')), false)
  assert.equal(losesDraft('application', next('/join?section=contact&lang=en')), false)
  assert.equal(losesDraft('application', next('/join#join-guide-title')), true)
  assert.equal(losesDraft('application', next('/contact?section=join')), true)
})

test('contact tabs preserve inquiry drafts, while leaving the pledge or using legacy redirects unmounts forms', () => {
  for (const tab of ['performance', 'location', 'inquiry', 'sponsors', 'support']) {
    assert.equal(losesDraft('inquiry', next('/contact?section=' + tab)), false)
  }
  assert.equal(losesDraft('pledge', next('/contact?section=support&lang=en#support')), false)
  assert.equal(losesDraft('pledge', next('/contact#support')), true)
  assert.equal(losesDraft('pledge', next('/contact?section=inquiry&type=support#form')), true)
  for (const path of ['/contact?section=join', '/contact?section=support#form', '/join', '/']) {
    assert.equal(losesDraft('inquiry', next(path)), true)
  }
})
