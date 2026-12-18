import type { ReactNode } from 'react'

import { FileUpload } from '@ark-ui/react/file-upload'
import { useRef, useState } from 'react'

import type { Contribution, PlaceSuggestion } from '../utils/place-submission'

import { downscaleImage } from '../utils/image'
import { ACCEPTED_PHOTO_TYPES, ALT_TEXT_GUIDANCE, contributionSchema, creditLabel, MAX_PHOTO_COUNT, MAX_PHOTO_SIZE, PHOTO_PERMISSION, photoCreditSchema } from '../utils/place-submission'
import { button, fieldError, fieldHint, fieldLabel, formSection, input } from './ui'

interface ImageDraft {
  id: string
  file: File
  altText: string
}

type Props = { slug: string, children?: never } | { getPlace: () => Promise<PlaceSuggestion | null>, children: ReactNode }

export default function ContributionForm(props: Props) {
  const [photos, setPhotos] = useState<ImageDraft[]>([])
  const [credit, setCredit] = useState({ name: '', link: '' })
  const [email, setEmail] = useState('')
  const [permission, setPermission] = useState(false)
  const [reminded, setReminded] = useState(false)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const existing = 'slug' in props
  const missing = photos.filter(photo => !photo.altText.trim())
  const parsedCredit = photoCreditSchema.safeParse(credit)
  const label = parsedCredit.success && creditLabel(parsedCredit.data)

  function focusFeedback() {
    requestAnimationFrame(() => feedbackRef.current?.focus())
  }

  async function send() {
    if (busy)
      return
    setError('')
    let target: Contribution['target']
    if ('slug' in props) {
      target = { kind: 'existing', slug: props.slug }
    }
    else {
      const place = await props.getPlace()
      if (!place)
        return
      target = { kind: 'new', place }
    }
    const result = contributionSchema.safeParse({
      target,
      photos: photos.map(({ altText }) => ({ altText })),
      grantsUsageRights: permission,
      credit,
      email: email.trim(),
    })
    if (!result.success) {
      setError(result.error.issues[0].message)
      focusFeedback()
      return
    }
    if (missing.length && !reminded) {
      setReminded(true)
      focusFeedback()
      return
    }

    setBusy(true)
    try {
      const body = new FormData()
      body.set('submission', JSON.stringify(result.data))
      for (const photo of photos) {
        const blob = await downscaleImage(photo.file).catch(() => null)
        if (!blob || !['image/webp', 'image/jpeg'].includes(blob.type)) {
          setError(`Could not prepare ${photo.file.name}. Try another image.`)
          focusFeedback()
          return
        }
        body.append('photo', blob, blob.type === 'image/jpeg' ? 'photo.jpg' : 'photo.webp')
      }
      const response = await fetch('/api/submissions', { method: 'POST', body })
      const answer = await response.json() as { ok?: boolean, error?: string }
      if (response.ok && answer.ok) {
        setDone(true)
        setPhotos([])
      }
      else {
        setError(answer.error || 'Could not submit. Please try again.')
      }
    }
    catch {
      setError('Could not send your submission. Check your connection and try again.')
    }
    finally {
      setBusy(false)
      focusFeedback()
    }
  }

  if (done) {
    return (
      <div ref={feedbackRef} role="status" tabIndex={-1} className="rounded-2xl bg-blueberry-50 p-6 text-blueberry-900">
        <h2 className="font-pretrona text-2xl font-semibold">Thanks for sharing!</h2>
        <p className="mt-2">We received your submission. We’ll review it before it appears on the map.</p>
      </div>
    )
  }

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      void send()
    }}
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-6">
        {props.children}
        <fieldset className={formSection()}>
          <legend className="px-1 font-pretrona text-2xl font-semibold">
            Photos
            {!existing && ' (optional)'}
          </legend>
          <FileUpload.Root
            acceptedFiles={photos.map(photo => photo.file)}
            accept={[...ACCEPTED_PHOTO_TYPES]}
            maxFiles={MAX_PHOTO_COUNT}
            maxFileSize={MAX_PHOTO_SIZE}
            onFileChange={({ acceptedFiles, rejectedFiles }) => {
              const next = acceptedFiles.map(file => photos.find(photo => photo.file === file) ?? { id: crypto.randomUUID(), file, altText: '' })
              if (!next.length || next.some(photo => !photos.includes(photo))) {
                setPermission(false)
                setReminded(false)
              }
              if (!next.length)
                setCredit({ name: '', link: '' })
              setPhotos(next)
              setError('')
              setFileError(rejectedFiles.length ? 'Some files could not be added. Check the file type, size and number of photos.' : '')
            }}
          >
            <FileUpload.HiddenInput aria-label="Choose photos" />
            <FileUpload.Dropzone className="flex flex-col items-center rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center data-dragging:border-blueberry-500">
              <span aria-hidden className="icon-[material-symbols--add-photo-alternate-outline-rounded] size-8 text-blueberry-600" />
              <FileUpload.Trigger className={button({ scheme: 'outline', className: 'my-3' })}>Choose photos</FileUpload.Trigger>
              <p className="text-sm text-stone-600">Drop up to six JPEG, PNG or WebP photos here. 10 MB each.</p>
            </FileUpload.Dropzone>
            {fileError && <p role="alert" className={fieldError()}>{fileError}</p>}
            <FileUpload.ItemGroup className="grid gap-4">
              {photos.map((photo, index) => (
                <FileUpload.Item key={photo.id} file={photo.file} className="mt-4 grid gap-4 border-t border-stone-200 pt-4 md:grid-cols-[9rem_1fr]">
                  <FileUpload.ItemPreview>
                    <FileUpload.ItemPreviewImage className="max-h-56 w-full rounded-xl bg-stone-100 object-contain" alt="" />
                  </FileUpload.ItemPreview>
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={photo.id} className="text-sm font-semibold">
                        {`Describe photo ${index + 1}`}
                        {' '}
                        (optional)
                      </label>
                      <FileUpload.ItemDeleteTrigger type="button" className="cursor-pointer text-sm text-blueberry-700 underline" aria-label={`Remove photo ${index + 1}`}>Remove</FileUpload.ItemDeleteTrigger>
                    </div>
                    <p id={`hint-${photo.id}`} className="my-2 text-sm text-stone-600">
                      {ALT_TEXT_GUIDANCE}
                      {' '}
                      This helps people who use screen readers.
                    </p>
                    <textarea
                      id={photo.id}
                      value={photo.altText}
                      maxLength={500}
                      aria-describedby={`hint-${photo.id}`}
                      className={input({ className: 'min-h-24' })}
                      placeholder="A lobster roll in a toasted bun with fries on a red picnic table."
                      onChange={(event) => {
                        const altText = event.target.value
                        setPhotos(photos.map(item => item.id === photo.id ? { ...item, altText } : item))
                      }}
                    />
                  </div>
                </FileUpload.Item>
              ))}
            </FileUpload.ItemGroup>
          </FileUpload.Root>
          {photos.length > 0 && (
            <div className="mt-6 grid gap-4 border-t border-stone-200 pt-5">
              <div>
                <h3 className="font-medium">How should we credit you?</h3>
                <p className={fieldHint()}>This credit appears with each approved photo. Leave both fields blank to stay anonymous.</p>
              </div>
              <label>
                <span className={fieldLabel()}>Name or handle (optional)</span>
                <input className={input()} maxLength={100} value={credit.name} onChange={event => setCredit({ ...credit, name: event.target.value })} />
              </label>
              <label>
                <span className={fieldLabel()}>Instagram or website link (optional)</span>
                <input className={input()} type="url" maxLength={500} value={credit.link} placeholder="https://www.instagram.com/yourname/" onChange={event => setCredit({ ...credit, link: event.target.value })} />
              </label>
              {label && (
                <p className="text-sm">
                  Photo by
                  {' '}
                  {credit.link ? <a className="text-blueberry-700 underline" href={credit.link} rel="noopener noreferrer ugc" target="_blank">{label}</a> : label}
                </p>
              )}
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" required checked={permission} onChange={event => setPermission(event.target.checked)} className="mt-0.5 size-4 shrink-0" />
                {PHOTO_PERMISSION}
              </label>
            </div>
          )}
        </fieldset>
        <label>
          <span className={fieldLabel()}>Email address (optional)</span>
          <input className={input()} type="email" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
          <span className={fieldHint()}>Only for questions about your submission. Your email stays private.</span>
        </label>
        <div ref={feedbackRef} tabIndex={-1} className="space-y-3">
          {error && <p role="alert" className={fieldError()}>{error}</p>}
          {reminded && missing.length > 0 && (
            <div role="status" className="rounded-xl bg-blueberry-50 p-4 text-sm text-blueberry-900">
              <p>Help people who use screen readers by adding a short description to each photo.</p>
              <button type="button" className="mt-2 cursor-pointer font-semibold underline" onClick={() => document.getElementById(missing[0].id)?.focus()}>Add a description</button>
            </div>
          )}
          <button type="submit" className={button({ size: 'lg' })} disabled={busy}>
            {busy ? 'Sending…' : reminded && missing.length ? 'Submit without all descriptions' : existing ? 'Submit photos' : 'Submit a place'}
          </button>
          <p className={fieldHint()}>We review all contributions before publishing.</p>
        </div>
      </fieldset>
    </form>
  )
}
