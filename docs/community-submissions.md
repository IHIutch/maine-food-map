# Community submissions

Visitors can suggest a place at `/submit` or add photos from a restaurant page. Neither flow requires an account. Submissions wait for review before appearing in the directory. A suggestion needs a name, Maine location and place type. Unknown days stay unknown. Times that cross midnight are allowed.

## Setup

1. Use a development database with the [existing schema](../drizzle/README.md). Apply the [community submissions migration](../drizzle/20261218014328_community_submissions/migration.sql) through the normal Drizzle migration process. It adds one table. The runtime needs SELECT, INSERT and UPDATE on `place_submissions`, plus INSERT on `restaurants` and access to its ID sequence for new-place approval. Existing catalog reads still require SELECT.
2. Wrangler binds the private `PHOTOS` R2 bucket and the submission rate limiter. Local development uses simulated bindings. For deployment, provision the private bucket named in [wrangler.json](../wrangler.json) and keep public bucket access disabled. See [R2 Workers bindings](https://developers.cloudflare.com/r2/get-started/workers-api/).
3. Set `CONTRIBUTION_REVIEW_TOKEN` to a random secret of at least 32 characters in the local Worker environment. Generate a different value for each deployment, for example with `openssl rand -hex 32`. Use a Worker secret in production. Never use a VITE-prefixed variable, a query parameter or a committed file. The secret enables both collection and review. Set it only after the database and bucket are ready. Use separate databases, storage and secrets for test and production.
4. Run `pnpm dev` with the project's normal database and Mapbox settings. With the token absent, the contribution controls are hidden and the existing catalog works without the new table. Removing the token also hides approved community photos and unrated suggestions from discovery.

## Review and publication

- The browser resizes up to six photos, each up to 10 MB, and re-encodes them to WebP or JPEG before sending them. The Worker checks the payload, file count, signatures and size up to 1 MB per processed image. Keep the bucket private. Only the Worker serves images and checks the submission status before reading an object.
- Each image has its own description. Contributors may skip it after a reminder. One optional name and link apply to the batch. With only a link the caption uses the Instagram handle or domain. Contact email and permission records are private.
- The protected `/api/review` endpoint accepts a bearer token in the Authorization header. GET returns up to 20 pending submissions, oldest first. POST takes a decision matching `reviewSchema` in [place-submission.ts](../src/utils/place-submission.ts). A photo must have a description to be published. Rejected photos and photos left out of approval are removed from R2. A failed removal logs the object IDs for cleanup.
- Review the location and check for duplicates before approving a new place. The reviewer supplies the latitude and longitude. Publication creates an unrated Maine listing in the same database transaction as the approval. An existing slug blocks publication. The queue has no automatic merge or geocoding.
- Before rollout, choose a retention period for private contact information and rejected submission records. The current implementation retains those records in Postgres. AI-assisted description suggestions are deferred.

## Smoke test

Use an isolated test database and local bucket. Submit a restaurant without photos and an existing-place contribution with two photos, one missing a description. Confirm that the prompt can be skipped, the pending images are private, and approving only one image publishes its credit and description. Check the new restaurant on the list, map and detail page. Confirm the private email is absent from public pages. Reject another submission and confirm its photo no longer loads.

## Reviewer interface

Open `/admin` and enter the Worker review token. Use HTTPS outside local development. Lock the queue when finished. The page keeps the token in memory and sends it in the Authorization header for review requests and private previews.

The queue shows up to 20 items, oldest first. Select an item to check the proposed listing, photos and public credit. Review each description, add missing alt text, and uncheck photos to exclude them. Switching items discards unsaved edits. For a new place, use **Choose on map** and click the location or enter coordinates directly. **Approve and publish** publishes immediately. **Reject submission** asks for confirmation before discarding the entire batch. Refresh the queue to fetch the next set.
