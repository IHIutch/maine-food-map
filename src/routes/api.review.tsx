import { createFileRoute } from '@tanstack/react-router'

import { moderate } from '../server/contributions'

export const Route = createFileRoute('/api/review')({
  server: {
    handlers: {
      GET: ({ request }) => moderate(request),
      POST: ({ request }) => moderate(request),
    },
  },
})
