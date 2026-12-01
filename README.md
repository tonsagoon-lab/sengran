This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Partner Export API

`GET /api/export/listings` returns up to 100 published listings from the last 60 days (default), newest first. Used by partners (e.g. taladkub.com) to mirror our inventory. Expected partner cadence: poll every ~5 days — the 60-day window gives enough overlap to absorb a missed run.

### Auth

Every request must carry an `x-api-key` header matching the `EXPORT_API_KEY` env var. Anything else returns 401.

### Query params

| Param    | Type           | Default              | Notes                                                        |
|----------|----------------|----------------------|--------------------------------------------------------------|
| `since`  | ISO timestamp  | now − 60 days        | Floor for `created_at`.                                      |
| `limit`  | int (1–100)    | 50                   | Clamped to 100.                                              |
| `cursor` | listing id     | —                    | Returns rows with `created_at` strictly less than cursor's.  |

### Rate limit

60 requests per minute per API key (hashed SHA-256 before storage). Over the limit returns 429 with `Retry-After: 60`. See migration `0040_api_export_rate_limit.sql` for the implementation — a fixed-window counter in `api_rate_limits`.

### Rotating `EXPORT_API_KEY`

The key is a shared secret. Rotate on compromise, partner change, or every ~6 months as hygiene. The flow below has no downtime for the partner **if** you accept both the old and new key during the swap — easiest to do by rotating partner-side first:

1. **Generate a new key** (≥32 random chars):
   ```sh
   openssl rand -hex 32
   ```
2. **Deliver to the partner via a secure channel** (1Password share, LINE OA DM, encrypted email). Never commit, log, or paste into chat.
3. **Partner swaps their stored key** and confirms they're sending the new value. Their requests will start failing with 401 at this point — expected.
4. **Replace the Vercel env var** on all three environments:
   ```sh
   vercel env rm EXPORT_API_KEY production preview development
   vercel env add EXPORT_API_KEY production preview development  # paste new value
   ```
5. **Redeploy** so the Edge/Node runtimes pick up the new value:
   ```sh
   vercel --prod
   ```
6. **Verify** with a probe request from your own machine:
   ```sh
   curl -sS -H "x-api-key: <NEW_KEY>" "https://www.xn--72ch7bybxexd0cc.com/api/export/listings?limit=1" | jq '.items | length'
   ```
7. **Purge rate-limit rows for the old key hash** (optional, cosmetic — old hash becomes unreachable anyway):
   ```sql
   delete from api_rate_limits
   where api_key_hash = encode(digest('<OLD_KEY>', 'sha256'), 'hex');
   ```

If the partner cannot stage the swap, provision a *second* valid key temporarily by reading the header against two env vars (`EXPORT_API_KEY` + `EXPORT_API_KEY_PREV`), then remove `_PREV` once the partner is confirmed on the new one.

## Testing

```sh
npm test
```

Runs Node's built-in test runner against `src/**/*.test.ts`. Uses `tsx` to strip types and resolve the `@/` alias.

