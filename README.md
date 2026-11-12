# Arbor

Arbor loads a GitHub repository's metadata and file tree, shows its tech stack and entry points, classifies files, and analyzes JavaScript and TypeScript module relationships.

## Run locally

```bash
npm install
npm run dev
```

Use Node.js 24, including in Vercel Project Settings. Analysis workers use Node's
native TypeScript support; Next.js file tracing includes their source modules.

Open [http://localhost:3000](http://localhost:3000) and enter a GitHub repository URL.

## Check the project

```bash
npm run lint
npm run build
```

See [REPOSITORY_FLOW.md](REPOSITORY_FLOW.md) for the loading and analysis flow.

## Analysis limits

`POST /api/analyze-modules` applies these limits before starting archive work:

| Resource | Limit |
| --- | --- |
| Request JSON | 2 MiB of actual streamed bytes; excess returns HTTP 413 |
| Total repository tree | 10,000 entries, including directories, images and other assets |
| Selected source/text paths | 1,000 |
| Requests per IP | 3 per rolling 60 seconds; excess returns HTTP 429 with Retry-After |
| Active requests per IP | 1, including upload, download and CPU analysis |
| Active requests per server instance | 2 |

The rate and active-request limits are **per server instance**, reset on restart,
and are not shared across Vercel instances. On Vercel, only its overwritten
`x-forwarded-for` header supplies the client IP. Elsewhere, forwarding headers
are ignored and requests share a local bucket; a different production ingress
requires its own trusted-IP configuration. At most 10,000 IP records are retained,
expired records are pruned, and capacity exhaustion returns 503.

Existing archive limits remain: 32 MiB compressed, 128 MiB uncompressed,
24 MiB retained text, 2 MiB per selected file and 10,000 archive entries.
Tree and archive entry counts are separate limits.

Uploads have a 10-second read deadline. Each CPU analysis runs in a terminable
worker with a 30-second deadline and a 256 MiB V8 old-generation heap limit;
the complete request has a 180-second deadline. Request aborts and response
cancellation stop archive downloads and terminate analysis workers before
releasing admission capacity. Vercel request cancellation is enabled in
`vercel.json`; the browser also aborts abandoned analysis requests.
