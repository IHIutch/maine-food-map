import { createFileRoute, useLoaderData } from '@tanstack/react-router'

import { PlaceSubmissionForm } from '../components/place-submission-form'
import { seo } from '../utils/seo'

export const Route = createFileRoute('/submit')({
  head: () => ({
    meta: seo({
      title: 'Submit a Spot | Maine Food Map',
      description: 'Share a Maine restaurant, cafe, market, food truck, or other food destination with Maine Food Map.',
    }),
  }),
  component: SubmitPage,
})

function SubmitPage() {
  const enabled = useLoaderData({ from: '__root__' })
  return enabled ? <PlaceSubmissionForm /> : <p className="mx-auto max-w-3xl p-8">Submissions are temporarily unavailable.</p>
}
