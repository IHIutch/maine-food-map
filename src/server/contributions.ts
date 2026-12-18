import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { timingSafeEqual } from 'node:crypto'
import process from 'node:process'
import { z } from 'zod'

import { withDb } from '../db/client'
import { placeSubmissions } from '../db/schema'
import { pendingSubmissions, reviewSubmission, saveSubmission, submissionsEnabled } from '../db/submissions'
import { contributionSchema, MAX_PHOTO_COUNT, reviewSchema } from '../utils/place-submission'

const maxBytes = 1_000_000
const key = (id: string) => `contributions/${id}`

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function isReviewer(request: Request) {
  if (!submissionsEnabled())
    return false
  const encode = new TextEncoder()
  const expected = encode.encode(`Bearer ${process.env.CONTRIBUTION_REVIEW_TOKEN}`)
  const actual = encode.encode(request.headers.get('Authorization') ?? '')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

async function deletePhotos(photos: { id: string }[]) {
  if (!photos.length)
    return
  try {
    await env.PHOTOS.delete(photos.map(photo => key(photo.id)))
  }
  catch {
    console.error('Photo cleanup failed', photos.map(photo => photo.id))
  }
}

async function validPhoto(file: FormDataEntryValue) {
  if (!(file instanceof File) || file.size > maxBytes || file.size < 20)
    return false
  const header = new Uint8Array(await file.slice(0, 20).arrayBuffer())
  if (file.type === 'image/jpeg') {
    const end = new Uint8Array(await file.slice(-2).arrayBuffer())
    return header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF && end[0] === 0xFF && end[1] === 0xD9
  }
  return file.type === 'image/webp' && new TextDecoder().decode(header.slice(0, 4)) === 'RIFF' && new DataView(header.buffer).getUint32(4, true) === file.size - 8
    && /^WEBPVP8[ LX]$/.test(new TextDecoder().decode(header.slice(8, 16)))
}

export async function submit(request: Request) {
  if (!submissionsEnabled())
    return json({ error: 'Submissions are temporarily unavailable.' }, 503)
  const limited = await env.SUBMISSION_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' })
  if (!limited.success)
    return json({ error: 'Please wait a minute before submitting again.' }, 429)
  const length = Number(request.headers.get('Content-Length'))
  if (!length || length > MAX_PHOTO_COUNT * maxBytes + 64_000)
    return json({ error: 'Check the upload size and try again.' }, 413)

  const form = await request.formData().catch(() => null)
  const raw = form?.get('submission')
  if (!form || typeof raw !== 'string' || raw.length > 48_000)
    return json({ error: 'Invalid submission.' }, 400)
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  }
  catch { return json({ error: 'Invalid submission.' }, 400) }
  const result = contributionSchema.safeParse(payload)
  if (!result.success)
    return json({ error: result.error.issues[0].message }, 400)
  const files = form.getAll('photo')
  if (files.length !== result.data.photos.length || !(await Promise.all(files.map(validPhoto))).every(Boolean))
    return json({ error: 'Check the attached photos and try again.' }, 400)

  const photos = result.data.photos.map(photo => ({ ...photo, id: crypto.randomUUID() }))
  try {
    for (const [index, file] of files.entries()) {
      if (file instanceof File)
        await env.PHOTOS.put(key(photos[index].id), file.stream(), { httpMetadata: { contentType: file.type } })
    }
    if (!await withDb(db => saveSubmission(db, result.data, photos))) {
      await deletePhotos(photos)
      return json({ error: 'We could not find that restaurant.' }, 404)
    }
    return json({ ok: true }, 201)
  }
  catch {
    await deletePhotos(photos)
    console.error('Contribution storage failed')
    return json({ error: 'Could not save your submission. Please try again.' }, 503)
  }
}

export async function moderate(request: Request) {
  if (!isReviewer(request))
    return json({ error: 'Review access required.' }, 403)
  if (request.method === 'GET')
    return json(await withDb(pendingSubmissions))
  const length = Number(request.headers.get('Content-Length'))
  if (!length || length > 32_000)
    return json({ error: 'Invalid review.' }, 400)
  const review = reviewSchema.safeParse(await request.json().catch(() => null))
  if (!review.success)
    return json({ error: 'Check photo descriptions and Maine coordinates.' }, 400)
  const result = await withDb(db => reviewSubmission(db, review.data))
  if ('error' in result)
    return json(result, 409)
  await deletePhotos(result.discarded)
  return json({ ok: true })
}

export async function servePhoto(request: Request, submissionId: string, photoId: string) {
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!submissionsEnabled() || !z.uuid().safeParse(submissionId).success || !z.uuid().safeParse(photoId).success)
    return missing()
  const [row] = await withDb(db => db.select({ status: placeSubmissions.status, photos: placeSubmissions.photos })
    .from(placeSubmissions)
    .where(eq(placeSubmissions.id, submissionId)))
  if (!row?.photos.some(photo => photo.id === photoId) || (row.status !== 'approved' && !(row.status === 'pending' && isReviewer(request))))
    return missing()
  const object = await env.PHOTOS.get(key(photoId))
  return object
    ? new Response(object.body, { headers: {
        'Content-Type': object.httpMetadata?.contentType ?? 'image/webp',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': row.status === 'approved' ? 'public, max-age=3600' : 'private, no-store',
      } })
    : missing()
}
