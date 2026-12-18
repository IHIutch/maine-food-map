import { createFileRoute, useLoaderData } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useState } from 'react'

import type { pendingSubmissions } from '../db/submissions'
import type { PlaceSuggestion, Review, SubmittedPhoto } from '../utils/place-submission'

import { button, displayHeading, eyebrow, fieldLabel, formSection, input, metaLabel } from '../components/ui'
import { creditLabel, DAYS } from '../utils/place-submission'

type Submission = Awaited<ReturnType<typeof pendingSubmissions>>[number]
const ReviewMap = lazy(() => import('../components/review-map'))

export const Route = createFileRoute('/admin')({
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }, { title: 'Review contributions | Maine Food Map' }] }),
  component: Admin,
})

function ReviewPhoto({ batch, photo, token, index }: { batch: string, photo: SubmittedPhoto, token: string, index: number }) {
  const [src, setSrc] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [included, setIncluded] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    async function load() {
      const response = await fetch(`/photos/${batch}/${photo.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      })
      if (!response.ok)
        throw new Error('Preview unavailable')
      const blob = await response.blob()
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(blob)
        setSrc(url)
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setSrc('failed')
    })
    return () => {
      controller.abort()
      if (url)
        URL.revokeObjectURL(url)
    }
  }, [batch, photo.id, token])

  return (
    <div className="grid gap-4 border-t border-stone-200 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-32 items-center justify-center rounded-lg bg-stone-100">
        {src && src !== 'failed'
          ? <img className="max-h-80 w-full object-contain" alt={photo.altText || `Submitted photo ${index + 1}`} src={src} onLoad={() => setLoaded(true)} onError={() => setSrc('failed')} />
          : <p className="p-3 text-sm text-stone-600">{src ? 'Could not load this photo. Exclude it or refresh.' : 'Loading photo…'}</p>}
      </div>
      <div className="space-y-4">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" name="include" value={photo.id} checked={included} onChange={event => setIncluded(event.target.checked)} className="size-4 accent-blueberry-500" />
          Publish this photo
        </label>
        {included && !loaded && <input type="hidden" name="unavailable" value={photo.id} />}
        {included
          ? (
              <label className="block">
                <span className={fieldLabel()}>Photo description</span>
                <textarea className={input({ className: 'min-h-28' })} name={photo.id} defaultValue={photo.altText} maxLength={500} required />
                {!photo.altText && <span className="text-sm text-stone-600">The contributor skipped this. Add alt text before publishing.</span>}
              </label>
            )
          : <p className="text-sm text-red-800">This photo will be deleted when you approve the submission.</p>}
      </div>
    </div>
  )
}

function PlaceDetails({ place }: { place: PlaceSuggestion }) {
  const [showMap, setShowMap] = useState(false)
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  return (
    <section className="space-y-5">
      <p>{[place.streetAddress, place.city, 'ME', place.postalCode].filter(Boolean).join(', ')}</p>
      <div className="flex flex-wrap gap-2">
        {[...new Set([...place.placeTypes, ...place.cuisines, ...place.tags])].map(tag => <span className="rounded-full bg-stone-100 px-3 py-1 text-sm" key={tag}>{tag}</span>)}
      </div>
      {place.description && <p className="whitespace-pre-wrap">{place.description}</p>}
      {place.website && <a href={place.website} className="block text-blueberry-700 underline" target="_blank" rel="noopener noreferrer ugc">{place.website}</a>}
      {place.phone && <p>{place.phone}</p>}
      <div className="divide-y divide-stone-100">
        {place.hours.map(row => (
          <div key={row.day} className="flex justify-between py-1 text-sm">
            <span>{DAYS[row.day].label}</span>
            <span className="capitalize tabular-nums">{row.status === 'open' ? `${row.open} – ${row.close}${row.open > row.close ? ' (next day)' : ''}` : row.status}</span>
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl bg-stone-50 p-4">
        <h3 className="font-semibold">Confirm the location</h3>
        <p className="text-sm text-stone-600">Check the directory for duplicates. Zoom in and click the map to place the pin, or enter coordinates.</p>
        {showMap
          ? (
              <Suspense fallback={<p>Loading map…</p>}>
                <ReviewMap
                  latitude={latitude}
                  longitude={longitude}
                  onPick={(lat, lng) => {
                    setLatitude(lat)
                    setLongitude(lng)
                  }}
                />
              </Suspense>
            )
          : <button type="button" className={button({ scheme: 'outline' })} onClick={() => setShowMap(true)}>Choose on map</button>}
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={fieldLabel()}>Latitude</span>
            <input name="latitude" value={latitude} onChange={event => setLatitude(event.target.value)} className={input()} type="number" min="42.9" max="47.5" step="any" required />
          </label>
          <label>
            <span className={fieldLabel()}>Longitude</span>
            <input name="longitude" value={longitude} onChange={event => setLongitude(event.target.value)} className={input()} type="number" min="-71.2" max="-66.8" step="any" required />
          </label>
        </div>
      </div>
    </section>
  )
}

function ReviewForm({ item, token, busy, onReview }: {
  item: Submission
  token: string
  busy: boolean
  onReview: (review: Review) => void
}) {
  const { id, title, slug, place, photos, credit, email, submittedAt } = item
  const [rejecting, setRejecting] = useState(false)
  const [warning, setWarning] = useState('')
  const label = creditLabel(credit)
  return (
    <form
      className={formSection({ className: 'min-w-0 space-y-6 break-words' })}
      onSubmit={(event) => {
        event.preventDefault()
        if (busy || rejecting)
          return
        const data = new FormData(event.currentTarget)
        if (data.has('unavailable')) {
          setWarning('Wait for the selected photos to load or exclude any unavailable images.')
          return
        }
        const selected = data.getAll('include').map(key => ({ id: String(key), altText: String(data.get(String(key))).trim() }))
        if (!place && !selected.length) {
          setWarning('Select a photo to publish or reject the submission.')
          return
        }
        setWarning('')
        onReview({
          decision: 'approve',
          id,
          photos: selected,
          pin: place ? { latitude: Number(data.get('latitude')), longitude: Number(data.get('longitude')) } : undefined,
        })
      }}
    >
      <header>
        <p className={eyebrow({ bar: true })}>{place ? 'New place' : 'Photo contribution'}</p>
        <h2 className="mt-2 font-pretrona text-3xl font-semibold">{place?.title ?? title}</h2>
        <p className="mt-2 text-sm text-stone-600">
          {new Date(submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })}
          {' ET · '}
          {email || 'No contact email'}
        </p>
      </header>
      {place
        ? <PlaceDetails place={place} />
        : <a className="block text-blueberry-700 underline" target="_blank" rel="noreferrer" href={`/places/${slug}`}>View current listing</a>}
      {!!photos.length && (
        <section>
          <h3 className="font-medium">
            {label ? 'Photo by ' : 'Anonymous photos'}
            {credit.link ? <a className="text-blueberry-700 underline" target="_blank" href={credit.link} rel="ugc noopener noreferrer">{label}</a> : label}
          </h3>
          {credit.link && <p className="text-sm text-stone-600">{credit.link}</p>}
          <p className="my-3 text-sm text-stone-600">Check the credit and descriptions. Unchecked photos will be deleted.</p>
          {photos.map((photo, index) => <ReviewPhoto key={photo.id} photo={photo} batch={id} token={token} index={index} />)}
        </section>
      )}
      {warning && <p role="alert" className="text-sm text-red-800">{warning}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-5">
        {rejecting
          ? (
              <>
                <p className="w-full text-sm text-red-800">Reject the entire submission? Any attached photos will be deleted.</p>
                <button type="button" className={button({ scheme: 'outline' })} onClick={() => setRejecting(false)}>Cancel</button>
                <button type="button" className={button({ scheme: 'stone' })} disabled={busy} onClick={() => onReview({ decision: 'reject', id })}>Confirm rejection</button>
              </>
            )
          : (
              <>
                <button type="submit" className={button()} disabled={busy}>Approve and publish</button>
                <button type="button" className={button({ scheme: 'outline' })} disabled={busy} onClick={() => setRejecting(true)}>Reject submission</button>
              </>
            )}
      </div>
    </form>
  )
}

function Admin() {
  const enabled = useLoaderData({ from: '__root__' })
  const [token, setToken] = useState('')
  const [queue, setQueue] = useState<Submission[] | null>(null)
  const [activeId, setActiveId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const current = queue?.find(item => item.id === activeId) ?? queue?.[0]

  async function request(review?: Review) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const response = await fetch('/api/review', {
        method: review ? 'POST' : 'GET',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: review && JSON.stringify(review),
      })
      const result = await response.json() as Submission[] | { error?: string }
      if (!response.ok) {
        setError((!Array.isArray(result) && result.error) || 'Please try again.')
        if (response.status === 403) {
          setQueue(null)
          setToken('')
        }
      }
      else if (Array.isArray(result)) {
        setQueue(result)
      }
      else {
        setQueue(items => items?.filter(item => item.id !== review?.id) ?? null)
        setMessage(review?.decision === 'approve' ? 'Contribution published.' : 'Submission rejected.')
      }
      window.scrollTo({ top: 0 })
    }
    catch { setError('Could not reach the review queue. Try again.') }
    finally { setBusy(false) }
  }

  if (!enabled)
    return <main className="mx-auto max-w-xl px-5 py-16">Review is unavailable. Configure the Worker’s review token to enable submissions.</main>

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-10 sm:px-6">
      <div className={`mx-auto space-y-6 ${queue ? 'max-w-6xl' : 'mt-12 max-w-md'}`}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className={displayHeading({ className: 'text-4xl' })}>Review submissions</h1>
          {queue && (
            <div className="flex gap-3">
              <button className={button({ scheme: 'outline' })} disabled={busy} onClick={() => void request()}>Refresh queue</button>
              <button
                className={button({ scheme: 'stone' })}
                disabled={busy}
                onClick={() => {
                  setToken('')
                  setQueue(null)
                  setActiveId('')
                  setMessage('')
                  setError('')
                }}
              >
                Lock
              </button>
            </div>
          )}
        </header>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-blueberry-50 p-4 text-blueberry-800">{message}</p>}
        {!queue
          ? (
              <form
                className={formSection({ className: 'space-y-4' })}
                onSubmit={(event) => {
                  event.preventDefault()
                  void request()
                }}
              >
                <label className="block">
                  <span className={fieldLabel()}>Review token</span>
                  <input type="password" required autoComplete="off" className={input()} value={token} onChange={event => setToken(event.target.value)} />
                </label>
                <button className={button()} disabled={busy} type="submit">Open queue</button>
                <p className="text-sm text-stone-600">The token stays in memory until you leave this page or lock the queue.</p>
              </form>
            )
          : current
            ? (
                <div className="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
                  <aside className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:self-start">
                    <p className={metaLabel()}>{`Awaiting review · ${queue.length} in this batch`}</p>
                    <div className="flex max-h-[66vh] gap-2 overflow-auto lg:flex-col">
                      {queue.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={busy}
                          aria-pressed={item.id === current.id}
                          className="w-56 shrink-0 cursor-pointer rounded-xl border border-stone-200 bg-white p-4 text-left aria-pressed:border-blueberry-500 aria-pressed:bg-blueberry-50 lg:w-full"
                          onClick={() => {
                            setActiveId(item.id)
                            setError('')
                            setMessage('')
                            window.scrollTo({ top: 0 })
                          }}
                        >
                          <span className="block truncate font-medium">{item.place?.title ?? item.title}</span>
                          <span className="mt-1 block text-sm text-stone-600">
                            {item.place ? 'New place' : 'Existing place'}
                            {' '}
                            ·
                            {' '}
                            {item.photos.length}
                            {' '}
                            {item.photos.length === 1 ? 'photo' : 'photos'}
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="text-sm text-stone-600">Oldest first. Switching submissions discards unsubmitted edits.</p>
                  </aside>
                  <ReviewForm key={current.id} item={current} token={token} busy={busy} onReview={review => void request(review)} />
                </div>
              )
            : <p>No more items in this batch. Refresh to check for more.</p>}
      </div>
    </main>
  )
}
