import { createFileRoute } from '@tanstack/react-router'

import { submit } from '../server/contributions'

export const Route = createFileRoute('/api/submissions')({
  server: { handlers: { POST: ({ request }) => submit(request) } },
})
