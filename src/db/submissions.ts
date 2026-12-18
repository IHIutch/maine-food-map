import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

import { and, asc, desc, eq } from 'drizzle-orm'
import process from 'node:process'

import type { Contribution, PlaceSuggestion, Review, SubmittedPhoto } from '../utils/place-submission'
import type { relations } from './relations'

import { PHOTO_PERMISSION } from '../utils/place-submission'
import { placeSubmissions, restaurants } from './schema'

type Database = PgAsyncDatabase<PgQueryResultHKT, typeof relations>

export function submissionsEnabled() {
  return (process.env.CONTRIBUTION_REVIEW_TOKEN?.length ?? 0) >= 32
}

export async function saveSubmission(db: Database, data: Contribution, photos: SubmittedPhoto[]) {
  const { target } = data
  let restaurantId = null
  if (target.kind === 'existing') {
    const [place] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, target.slug))
    if (!place)
      return false
    restaurantId = place.id
  }
  await db.insert(placeSubmissions).values({
    restaurant_id: restaurantId,
    place: target.kind === 'new' ? target.place : null,
    photos,
    credit: photos.length ? data.credit : { name: '', link: '' },
    permission: photos.length ? PHOTO_PERMISSION : null,
    email: data.email || null,
  })
  return true
}

export async function approvedPhotos(db: Database, restaurantId: number) {
  const batches = await db.select({
    id: placeSubmissions.id,
    photos: placeSubmissions.photos,
    credit: placeSubmissions.credit,
  }).from(placeSubmissions).where(and(
    eq(placeSubmissions.restaurant_id, restaurantId),
    eq(placeSubmissions.status, 'approved'),
  )).orderBy(desc(placeSubmissions.reviewed_at))
  return batches.flatMap(batch => batch.photos.map(photo => ({
    url: `/photos/${batch.id}/${photo.id}`,
    altText: photo.altText,
    credit: batch.credit,
  })))
}

export async function pendingSubmissions(db: Database) {
  return db.select({
    id: placeSubmissions.id,
    place: placeSubmissions.place,
    title: restaurants.title,
    slug: restaurants.slug,
    photos: placeSubmissions.photos,
    credit: placeSubmissions.credit,
    email: placeSubmissions.email,
    submittedAt: placeSubmissions.submitted_at,
  }).from(placeSubmissions).leftJoin(restaurants, eq(placeSubmissions.restaurant_id, restaurants.id)).where(eq(placeSubmissions.status, 'pending')).orderBy(asc(placeSubmissions.submitted_at)).limit(20)
}

function restaurantValues(place: PlaceSuggestion, pin: NonNullable<Extract<Review, { decision: 'approve' }>['pin']>) {
  const slug = place.title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const hours = place.hours.flatMap(({ day, status, open, close }) => {
    if (status === 'unknown')
      return []
    return [{ day, open: status === 'open' ? open : '00:00', close: status === 'open' ? close : '00:00' }]
  })
  return {
    ...pin,
    public_id: crypto.randomUUID(),
    slug: slug || 'place',
    title: place.title,
    description: place.description || null,
    street_address: place.streetAddress,
    city: place.city,
    state: 'ME',
    postal_code: place.postalCode || null,
    address: `${place.streetAddress}, ${place.city}, ME ${place.postalCode}`.trim(),
    phone: place.phone || null,
    website: place.website || null,
    tags: JSON.stringify([...new Set([...place.tags, ...place.cuisines, ...place.placeTypes])]),
    opening_hours: hours.length ? JSON.stringify(hours) : null,
    formatted_data_updated: new Date().toISOString(),
  }
}

export async function reviewSubmission(db: Database, review: Review) {
  return db.transaction(async (tx) => {
    const [submission] = await tx.select().from(placeSubmissions).where(and(eq(placeSubmissions.id, review.id), eq(placeSubmissions.status, 'pending'))).for('update')
    if (!submission)
      return { error: 'This submission has already been reviewed or does not exist.' }

    const photos = review.decision === 'approve' ? review.photos : []
    const included = new Set(photos.map(photo => photo.id))
    const discarded = submission.photos.filter(photo => !included.has(photo.id))
    if (included.size !== photos.length || photos.length + discarded.length !== submission.photos.length)
      return { error: 'Choose photos from this submission only.' }

    let restaurantId = submission.restaurant_id
    if (review.decision === 'approve') {
      if (submission.place) {
        if (!review.pin)
          return { error: 'Confirm the map coordinates before publishing.' }
        const values = restaurantValues(submission.place, review.pin)
        const [created] = await tx.insert(restaurants).values(values).onConflictDoNothing({ target: restaurants.slug }).returning({ id: restaurants.id })
        if (!created)
          return { error: 'That restaurant slug already exists. Check for a duplicate before publishing.' }
        restaurantId = created.id
      }
      else if (!photos.length) {
        return { error: 'Choose a photo to publish or reject this submission.' }
      }
    }

    await tx.update(placeSubmissions).set({
      status: review.decision === 'approve' ? 'approved' : 'rejected',
      restaurant_id: restaurantId,
      photos,
      reviewed_at: new Date().toISOString(),
    }).where(eq(placeSubmissions.id, review.id))
    return { discarded }
  })
}
