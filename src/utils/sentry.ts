// The DSN is a public ingestion key, safe to include in the browser bundle.
export const sentryOptions = {
  dsn: 'https://5a18a256ea4c3cbe6654d33590a55f85@o285360.ingest.us.sentry.io/4512513381105664',
  enabled: import.meta.env.PROD,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,
  dataCollection: { userInfo: false, httpBodies: [], urlQueryParams: false },
}
