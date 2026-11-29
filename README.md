# Welcome to TanStack.com!

This site is built with TanStack Router!

- [TanStack Router Docs](https://tanstack.com/router)

It's deployed automagically with Netlify!

- [Netlify](https://netlify.com/)

## Development

From your terminal:

```sh
pnpm install
pnpm dev
```

This starts your app in development mode, rebuilding assets on file changes.

## Editing and previewing the docs of TanStack projects locally

The documentations for all TanStack projects except for `React Charts` are hosted on [https://tanstack.com](https://tanstack.com), powered by this TanStack Router app.
In production, the markdown doc pages are fetched from the GitHub repos of the projects, but in development they are read from the local file system.

Follow these steps if you want to edit the doc pages of a project (in these steps we'll assume it's [`TanStack/form`](https://github.com/tanstack/form)) and preview them locally :

1. Create a new directory called `tanstack`.

```sh
mkdir tanstack
```

2. Enter the directory and clone this repo and the repo of the project there.

```sh
cd tanstack
git clone git@github.com:TanStack/tanstack.com.git
git clone git@github.com:TanStack/form.git
```

> [!NOTE]
> Your `tanstack` directory should look like this:
>
> ```
> tanstack/
>    |
>    +-- form/
>    |
>    +-- tanstack.com/
> ```

> [!WARNING]
> Make sure the name of the directory in your local file system matches the name of the project's repo. For example, `tanstack/form` must be cloned into `form` (this is the default) instead of `some-other-name`, because that way, the doc pages won't be found.

3. Enter the `tanstack/tanstack.com` directory, install the dependencies and run the app in dev mode:

```sh
cd tanstack.com
pnpm i
# The app will run on https://localhost:3000 by default
pnpm dev
```

4. Now you can visit http://localhost:3000/form/latest/docs/overview in the browser and see the changes you make in `tanstack/form/docs`.

> [!NOTE]
> The updated pages need to be manually reloaded in the browser.

> [!WARNING]
> You will need to update the `docs/config.json` file (in the project's repo) if you add a new doc page!

## Error monitoring

Browser and Cloudflare Worker errors are reported to the
[Maine Food Map Sentry project](https://jonathan-hutchison.sentry.io/projects/maine-food-map/).
The setup follows [Sentry's TanStack Start on Cloudflare guide](https://docs.sentry.io/platforms/javascript/guides/tanstackstart-react/manual-setup/cloudflare/).

Reporting is enabled in production builds, including previews, and disabled in
`vite dev`. Tracing samples 10% of requests and browser navigations. Session replay
is disabled. User identity, request bodies, and query parameters are excluded from
SDK data collection. The public ingestion DSN is in `src/utils/sentry.ts`.

For readable stack traces, set `SENTRY_AUTH_TOKEN` in the CI/build environment to a
Sentry token with source-map upload permissions for `jonathan-hutchison/maine-food-map`.
Keep the token out of version control and never prefix it with `VITE_`.
The Sentry Vite plugin uploads source maps when build credentials are available.
Builds without the token still work but cannot upload source maps.

To verify ingestion after deployment, trigger a temporary browser exception and a
server-function exception in a preview, then confirm both appear in Sentry with
the expected environment. Remove the temporary triggers afterward.
