import { createFileRoute } from '@tanstack/react-router'

import { servePhoto } from '../server/contributions'

export const Route = createFileRoute('/photos/$submissionId/$photoId')({
  server: { handlers: { GET: ({ request, params }) => servePhoto(request, params.submissionId, params.photoId) } },
})
