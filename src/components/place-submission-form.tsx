import { useForm } from '@tanstack/react-form'
import * as React from 'react'

import type { PlaceSubmissionHour } from '../utils/place-submission'

import { createDefaultSubmissionValues, CUISINES, DAYS, PLACE_TYPES, placeSubmissionSchema } from '../utils/place-submission'
import ContributionForm from './contribution-form'
import { button, fieldError, fieldHint, fieldLabel, formSection, input } from './ui'

function flattenErrors(errors: readonly unknown[]): string[] {
  const messages = errors.flatMap((error): string[] => {
    if (!error)
      return []
    if (typeof error === 'string')
      return [error]
    if (Array.isArray(error))
      return flattenErrors(error)
    if (typeof error === 'object' && 'message' in error && typeof error.message === 'string')
      return [error.message]
    return []
  })

  return [...new Set(messages)]
}

function FieldErrors({
  errors,
  id,
  show,
}: {
  errors: readonly unknown[]
  id: string
  show: boolean
}) {
  const messages = show ? flattenErrors(errors) : []
  if (messages.length === 0)
    return null

  return (
    <div id={id} className={fieldError()} role="alert">
      {messages.join(' ')}
    </div>
  )
}

function ToggleChoices({
  choices,
  describedBy,
  invalid = false,
  legendId,
  onBlur,
  onChange,
  values,
}: {
  choices: readonly { value: string, label: string }[]
  describedBy?: string
  invalid?: boolean
  legendId: string
  onBlur: () => void
  onChange: (values: string[]) => void
  values: string[]
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-labelledby={legendId}>
      {choices.map(choice => (
        <button
          key={choice.value}
          type="button"
          className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 aria-pressed:border-blueberry-500 aria-pressed:bg-blueberry-50 aria-pressed:text-blueberry-800"
          aria-pressed={values.includes(choice.value)}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onBlur={onBlur}
          onClick={() => onChange(values.includes(choice.value)
            ? values.filter(value => value !== choice.value)
            : [...values, choice.value])}
        >
          {choice.label}
        </button>
      ))}
    </div>
  )
}

function hourError(hour: PlaceSubmissionHour) {
  if (hour.status !== 'open')
    return null
  if (!hour.open || !hour.close)
    return 'Add both an opening and closing time.'
  if (hour.open === hour.close)
    return 'Enter different opening and closing times.'
  return null
}

export function PlaceSubmissionForm() {
  const [defaultValues] = React.useState(createDefaultSubmissionValues)
  const [showErrorSummary, setShowErrorSummary] = React.useState(false)
  const [tagDraft, setTagDraft] = React.useState('')

  const form = useForm({
    defaultValues,
    validators: {
      onChange: placeSubmissionSchema,
      onSubmit: placeSubmissionSchema,
    },
    onSubmitInvalid: () => {
      setShowErrorSummary(true)
      requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>('[aria-invalid="true"]')
        firstInvalid?.focus()
      })
    },
  })

  return (
    <main className="min-h-[calc(100dvh-4rem)] bg-stone-50">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-pretrona text-4xl font-semibold tracking-tight sm:text-5xl">Suggest a Maine food spot</h1>
        <p className="mt-3 mb-8 text-stone-600">Tell us where to find it and what makes it worth a stop. Already on the map? Add photos directly from its listing.</p>
        <ContributionForm getPlace={async () => {
          await form.handleSubmit()
          if (!form.state.isValid)
            return null
          setShowErrorSummary(false)
          return form.state.values
        }}
        >
          {showErrorSummary && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-950" role="alert" aria-live="assertive">
              <p className="font-semibold">A few details still need attention.</p>
              <p className="mt-1 text-sm">The first incomplete field is focused. Review the messages below and try again.</p>
            </div>
          )}

          <fieldset className={formSection()}>
            <legend className="px-1 font-pretrona text-2xl font-semibold tracking-tight text-stone-950">Place Details</legend>
            <p className="mt-1 mb-6 text-sm text-stone-500">Start with the name on the sign.</p>

            <div className="grid gap-6">
              <form.Field name="title">
                {field => (
                  <div>
                    <label className={fieldLabel()} htmlFor={field.name}>
                      Place name
                      {' '}
                      <span aria-hidden="true" className="text-red-800">*</span>
                    </label>
                    <input
                      id={field.name}
                      name={field.name}
                      className={input({ className: 'aria-invalid:border-red-700' })}
                      value={field.state.value}
                      aria-describedby={`${field.name}-hint ${field.name}-errors`}
                      aria-invalid={(field.state.meta.isTouched || showErrorSummary) && !field.state.meta.isValid}
                      aria-required="true"
                      maxLength={150}
                      autoComplete="organization"
                      onBlur={field.handleBlur}
                      onChange={event => field.handleChange(event.target.value)}
                    />
                    <p id={`${field.name}-hint`} className={fieldHint()}>Use the name someone would see on the sign.</p>
                    <FieldErrors id={`${field.name}-errors`} errors={field.state.meta.errors} show={field.state.meta.isTouched || showErrorSummary} />
                  </div>
                )}
              </form.Field>

              <form.Field name="description">
                {field => (
                  <div>
                    <label className={fieldLabel()} htmlFor={field.name}>
                      Why is it worth a stop? (optional)
                    </label>
                    <textarea
                      maxLength={2000}
                      id={field.name}
                      name={field.name}
                      className={input({ className: 'min-h-36 resize-y aria-invalid:border-red-700' })}
                      value={field.state.value}
                      aria-describedby={`${field.name}-hint ${field.name}-errors`}
                      aria-invalid={(field.state.meta.isTouched || showErrorSummary) && !field.state.meta.isValid}
                      onBlur={field.handleBlur}
                      onChange={event => field.handleChange(event.target.value)}
                    />
                    <p id={`${field.name}-hint`} className={fieldHint()}>A dish, ritual, view, or story is more useful than a generic review.</p>
                    <FieldErrors id={`${field.name}-errors`} errors={field.state.meta.errors} show={field.state.meta.isTouched || showErrorSummary} />
                  </div>
                )}
              </form.Field>
            </div>
          </fieldset>

          <fieldset className={formSection()}>
            <legend className="px-1 font-pretrona text-2xl font-semibold tracking-tight text-stone-950">Location</legend>
            <p className="mb-4 text-sm text-stone-600">We’ll confirm the map pin before publishing.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {([
                ['streetAddress', 'Street address or location *', 'text', 200],
                ['city', 'Town in Maine *', 'text', 100],
                ['postalCode', 'ZIP code (optional)', 'text', 5],
                ['phone', 'Phone (optional)', 'tel', 40],
                ['website', 'Restaurant website (optional)', 'url', 500],
              ] as const).map(([name, label, type, limit]) => (
                <form.Field key={name} name={name}>
                  {field => (
                    <label>
                      <span className={fieldLabel()}>{label}</span>
                      <input
                        type={type}
                        maxLength={limit}
                        value={field.state.value}
                        className={input()}
                        aria-invalid={(field.state.meta.isTouched || showErrorSummary) && !field.state.meta.isValid}
                        aria-describedby={`${name}-errors`}
                        onBlur={field.handleBlur}
                        onChange={event => field.handleChange(event.target.value)}
                      />
                      <FieldErrors id={`${name}-errors`} errors={field.state.meta.errors} show={field.state.meta.isTouched || showErrorSummary} />
                    </label>
                  )}
                </form.Field>
              ))}
            </div>
          </fieldset>

          <fieldset className={formSection()}>
            <legend className="px-1 font-pretrona text-2xl font-semibold tracking-tight text-stone-950">Classification</legend>
            <p className="mt-1 mb-6 text-sm text-stone-500">Help people understand what kind of place it is and what it serves.</p>

            <div className="grid gap-8">
              <form.Field name="placeTypes">
                {field => (
                  <div>
                    <p id="place-types-label" className={fieldLabel()}>
                      Place type
                      {' '}
                      <span aria-hidden="true" className="text-red-800">*</span>
                    </p>
                    <ToggleChoices
                      choices={PLACE_TYPES}
                      describedBy="place-types-errors"
                      invalid={(field.state.meta.isTouched || showErrorSummary) && !field.state.meta.isValid}
                      legendId="place-types-label"
                      values={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={field.handleChange}
                    />
                    <FieldErrors id="place-types-errors" errors={field.state.meta.errors} show={field.state.meta.isTouched || showErrorSummary} />
                  </div>
                )}
              </form.Field>

              <form.Field name="cuisines">
                {field => (
                  <div>
                    <p id="cuisines-label" className={fieldLabel()}>
                      Cuisine
                      {' '}
                      <span className="font-normal text-stone-500">(optional)</span>
                    </p>
                    <ToggleChoices
                      choices={CUISINES}
                      legendId="cuisines-label"
                      values={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={field.handleChange}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="tags">
                {(field) => {
                  function addTag() {
                    const tag = tagDraft.trim()
                    if (!tag || field.state.value.length >= 15)
                      return
                    if (!field.state.value.some(value => value.toLocaleLowerCase() === tag.toLocaleLowerCase()))
                      field.handleChange([...field.state.value, tag])
                    setTagDraft('')
                  }

                  return (
                    <div>
                      <label className={fieldLabel()} htmlFor="tag-draft">
                        Features and vibe
                        {' '}
                        <span className="font-normal text-stone-500">(optional)</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="tag-draft"
                          className={input()}
                          maxLength={60}
                          value={tagDraft}
                          placeholder="Waterfront, late-night, kid-friendly…"
                          onBlur={field.handleBlur}
                          onChange={event => setTagDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ',') {
                              event.preventDefault()
                              addTag()
                            }
                          }}
                        />
                        <button className={button({ scheme: 'outline' })} type="button" onClick={addTag}>Add</button>
                      </div>
                      <p className={fieldHint()}>Press Enter or comma to add a freeform tag.</p>
                      {field.state.value.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Added features and vibe tags">
                          {field.state.value.map(tag => (
                            <li key={tag} className="inline-flex items-center gap-1 rounded-full bg-stone-100 py-1 pr-1 pl-3 text-sm text-stone-700">
                              <span>{tag}</span>
                              <button
                                className="flex size-8 items-center justify-center rounded-full hover:bg-stone-200 focus-visible:outline-2 focus-visible:outline-blueberry-600"
                                type="button"
                                aria-label={`Remove ${tag}`}
                                onClick={() => field.handleChange(field.state.value.filter(value => value !== tag))}
                              >
                                <span aria-hidden="true" className="icon-[material-symbols--close-rounded] size-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                }}
              </form.Field>
            </div>
          </fieldset>

          <fieldset className={formSection()}>
            <legend className="px-1 font-pretrona text-2xl font-semibold tracking-tight text-stone-950">Hours</legend>
            <p className="mt-1 mb-6 text-sm text-stone-500">Leave a day unknown if you’re unsure. Closing times before opening times fall on the following day.</p>

            <form.Field name="hours">
              {field => (
                <div className="divide-y divide-stone-200 rounded-xl border border-stone-200">
                  {field.state.value.map((hour, index) => {
                    const error = hourError(hour)
                    const showError = Boolean(error && (field.state.meta.isTouched || showErrorSummary))

                    function updateHour(nextHour: PlaceSubmissionHour) {
                      field.handleChange(field.state.value.map((value, valueIndex) => valueIndex === index ? nextHour : value))
                    }

                    return (
                      <div key={hour.day} className="grid gap-3 p-4 sm:grid-cols-[8rem_8rem_1fr] sm:items-start">
                        <div className="pt-2 text-sm font-semibold text-stone-900">{DAYS[index].label}</div>
                        <label>
                          <span className="sr-only">
                            {DAYS[index].label}
                            {' '}
                            status
                          </span>
                          <select
                            className={input({ className: 'min-h-11' })}
                            value={hour.status}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              updateHour({ ...hour, status: event.target.value as PlaceSubmissionHour['status'] })
                            }}
                          >
                            <option value="unknown">Unknown</option>
                            <option value="closed">Closed</option>
                            <option value="open">Open</option>
                          </select>
                        </label>
                        {hour.status !== 'open'
                          ? <p className="pt-2 text-sm text-stone-500">No hours</p>
                          : (
                              <div>
                                <div className="grid grid-cols-2 gap-2">
                                  <label>
                                    <span className="sr-only">
                                      {DAYS[index].label}
                                      {' '}
                                      opening time
                                    </span>
                                    <input
                                      className={input({ className: 'min-h-11 aria-invalid:border-red-700' })}
                                      type="time"
                                      required
                                      value={hour.open}
                                      aria-invalid={showError}
                                      aria-describedby={showError ? `hours-${hour.day}-error` : undefined}
                                      onBlur={field.handleBlur}
                                      onChange={event => updateHour({ ...hour, open: event.target.value })}
                                    />
                                  </label>
                                  <label>
                                    <span className="sr-only">
                                      {DAYS[index].label}
                                      {' '}
                                      closing time
                                    </span>
                                    <input
                                      className={input({ className: 'min-h-11 aria-invalid:border-red-700' })}
                                      type="time"
                                      required
                                      value={hour.close}
                                      aria-invalid={showError}
                                      aria-describedby={showError ? `hours-${hour.day}-error` : undefined}
                                      onBlur={field.handleBlur}
                                      onChange={event => updateHour({ ...hour, close: event.target.value })}
                                    />
                                  </label>
                                </div>
                                {showError && <p id={`hours-${hour.day}-error`} className={fieldError()} role="alert">{error}</p>}
                              </div>
                            )}
                      </div>
                    )
                  })}
                </div>
              )}
            </form.Field>
          </fieldset>

        </ContributionForm>
      </div>
    </main>
  )
}
