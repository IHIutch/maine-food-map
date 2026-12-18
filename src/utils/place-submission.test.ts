import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Use the project's Node test runner.
import { test } from 'node:test'

import { contributionSchema, createDefaultSubmissionValues, creditLabel, photoCreditSchema, reviewSchema } from './place-submission'
import { restaurantSchema } from './zod/restaurant-schema'

const submission = {
  target: { kind: 'existing', slug: 'dock-kitchen' },
  photos: [{ altText: '   ' }],
  credit: { name: '', link: '' },
  email: '',
  grantsUsageRights: true,
}

test('photo-only submissions require permission and one to six photos, with optional contributor descriptions', () => {
  assert.equal(contributionSchema.parse(submission).photos[0].altText, '')
  for (const invalid of [{ photos: [] }, { photos: Array.from({ length: 7 }).fill(submission.photos[0]) }, { grantsUsageRights: false }, { email: 'bad' }, { photos: [{ altText: 'a'.repeat(501) }] }])
    assert.equal(contributionSchema.safeParse({ ...submission, ...invalid }).success, false)
})

test('a new place needs an address but can omit photos, credit and hours', () => {
  const place = { ...createDefaultSubmissionValues(), title: 'Kitchen', city: 'Rockland', streetAddress: '2 Main St', placeTypes: ['restaurant'] }
  const suggestion = { ...submission, target: { kind: 'new', place }, photos: [], grantsUsageRights: false }
  assert.equal(contributionSchema.parse(suggestion).photos.length, 0)
  place.streetAddress = ''
  assert.equal(contributionSchema.safeParse(suggestion).success, false)
})

test('credit supports anonymous, display name, Instagram profile and website, and rejects invalid links', () => {
  assert.equal(creditLabel(submission.credit), '')
  assert.equal(creditLabel({ name: 'Pat', link: 'https://example.org/' }), 'Pat')
  assert.equal(creditLabel({ name: '', link: 'https://www.instagram.com/example.name/' }), '@example.name')
  assert.equal(creditLabel({ name: '', link: 'https://example.org/photos' }), 'example.org')
  for (const link of ['bad', 'data:text/plain,hi', 'javascript:void(0)', 'https://user:password@example.org/'])
    assert.equal(photoCreditSchema.safeParse({ name: 'Kai', link }).success, false)
})

test('publication requires descriptions for selected photos and valid coordinates when supplied', () => {
  const review = { decision: 'approve', id: crypto.randomUUID(), photos: [{ id: crypto.randomUUID(), altText: '  ' }] }
  assert.equal(reviewSchema.safeParse(review).success, false)
  review.photos[0].altText = 'Fishing boats beyond the deck'
  assert.equal(reviewSchema.safeParse(review).success, true)
  assert.equal(reviewSchema.safeParse({ ...review, pin: { latitude: 0, longitude: 0 } }).success, false)
})

test('legacy empty strings do not block the restaurant photo form or nearby cards', () => {
  const place = restaurantSchema.parse({ id: 1, title: 'Test', slug: 'test', photos: '', tags: ' ', opening_hours: '' })
  assert.deepEqual(place.photos, [])
  assert.deepEqual(place.tags, [])
  assert.equal(place.opening_hours, null)
})
