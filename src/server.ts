import * as Sentry from '@sentry/cloudflare'
import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'
import handler from '@tanstack/react-start/server-entry'

import { sentryOptions } from './utils/sentry'

export default Sentry.withSentry(
  () => sentryOptions,
  wrapFetchWithSentry(handler),
)
