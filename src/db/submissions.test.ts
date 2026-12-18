import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
// eslint-disable-next-line test/no-import-node-test -- Use the project's Node test runner.
import { test } from 'node:test'

import { contributionSchema, createDefaultSubmissionValues, PHOTO_PERMISSION } from '../utils/place-submission'
import { relations } from './relations'
import { placeSubmissions, restaurants } from './schema'
import { approvedPhotos, pendingSubmissions, reviewSubmission, saveSubmission } from './submissions'

test('both contribution paths keep unpublished photos and contact information private', async () => {
  const client = new PGlite()
  try {
    const baseline = readFileSync(new URL('../../drizzle/20261127155059_existing_schema/migration.sql', import.meta.url), 'utf8')
    await client.exec(baseline.slice(baseline.indexOf('/*') + 2, baseline.lastIndexOf('*/')))
    await client.exec(readFileSync(new URL('../../drizzle/20261218014328_community_submissions/migration.sql', import.meta.url), 'utf8'))
    const db = drizzle({ client, relations })
    await db.insert(restaurants).values({ title: 'Original', slug: 'original' })
    const photos = [{ id: crypto.randomUUID(), altText: 'A lobster roll' }, { id: crypto.randomUUID(), altText: '' }]
    const credit = { name: 'Kai', link: 'https://example.org/' }
    const data = contributionSchema.parse({
      target: { kind: 'existing', slug: 'original' },
      email: 'private@example.org',
      grantsUsageRights: true,
      photos,
      credit,
    })
    assert.equal(await saveSubmission(db, { ...data, target: { kind: 'existing', slug: 'missing' } }, photos), false)
    assert.equal(await saveSubmission(db, data, photos), true)
    const [pending] = await pendingSubmissions(db)
    assert.equal(pending.slug, 'original')
    assert.equal(pending.email, data.email)
    assert.equal((await db.select().from(placeSubmissions))[0].permission, PHOTO_PERMISSION)
    assert.deepEqual(await approvedPhotos(db, 1), [])
    const approve = { id: pending.id, decision: 'approve' as const }
    assert.ok('error' in await reviewSubmission(db, { ...approve, photos: [] }))
    assert.ok('error' in await reviewSubmission(db, { ...approve, photos: [{ id: crypto.randomUUID(), altText: 'Other' }] }))
    assert.deepEqual(await reviewSubmission(db, { ...approve, photos: [photos[0]] }), { discarded: [photos[1]] })
    assert.deepEqual(await approvedPhotos(db, 1), [{ url: `/photos/${pending.id}/${photos[0].id}`, altText: photos[0].altText, credit }])
    assert.ok('error' in await reviewSubmission(db, { decision: 'reject', id: pending.id }))

    const place = { ...createDefaultSubmissionValues(), title: 'Blue Dock', streetAddress: '1 Wharf St', city: 'Portland', placeTypes: ['cafe'] }
    place.hours[1] = { day: 1, status: 'open', open: '18:00', close: '01:00' }
    const suggestion = contributionSchema.parse({ ...data, target: { kind: 'new', place }, photos: [photos[1]] })
    await saveSubmission(db, suggestion, [photos[1]])
    const [draft] = await pendingSubmissions(db)
    const selected = [{ ...photos[1], altText: 'Blue awning above the entrance' }]
    const review = { decision: 'approve' as const, id: draft.id, photos: selected }
    assert.ok('error' in await reviewSubmission(db, review))
    assert.equal((await db.select().from(restaurants)).length, 1)
    const pin = { latitude: 43.65, longitude: -70.25 }
    assert.deepEqual(await reviewSubmission(db, { ...review, pin }), { discarded: [] })
    const published = await db.query.restaurants.findFirst({ where: { slug: 'blue-dock' } })
    assert.equal(published?.rating, null)
    assert.equal(published?.latitude, pin.latitude)
    assert.deepEqual(JSON.parse(published?.opening_hours ?? 'null'), [{ day: 1, open: '18:00', close: '01:00' }])
    assert.equal((await approvedPhotos(db, published!.id))[0].altText, selected[0].altText)

    await saveSubmission(db, suggestion, photos.slice(1))
    const [duplicate] = await pendingSubmissions(db)
    assert.ok('error' in await reviewSubmission(db, { ...review, id: duplicate.id, pin }))
    assert.deepEqual(await reviewSubmission(db, { id: duplicate.id, decision: 'reject' }), { discarded: [photos[1]] })
    assert.deepEqual(await pendingSubmissions(db), [])
    assert.equal((await db.select().from(restaurants)).length, 2)
  }
  finally {
    await client.close()
  }
})
