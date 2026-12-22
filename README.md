# NOVA

A lightweight Persian personal AI chat app built on Cloudflare Workers, Workers AI, and D1.

## Architecture

- **Cloudflare Worker:** serves the single-page interface and handles API requests.
- **Workers AI:** generates assistant replies using the configured model.
- **D1:** stores conversations and message history.
- **Browser local storage:** creates a random owner token; only its SHA-256 hash is stored with conversation records.

## Development checks

Run the built-in Node.js tests:

```sh
node --test
```

The homepage test extracts the embedded browser script and compiles it before deployment. This catches syntax errors that a successful Worker upload alone cannot detect.

## Deployment

A push to `main` runs the GitHub Actions deployment workflow. The repository expects these GitHub Actions secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Cloudflare bindings are configured in `wrangler.toml`.

## Important limitations

- D1 provides persistent chat history, not model training.
- The model only sees the recent messages included in the request.
- Rate limiting in memory is best-effort and may reset between Worker instances.
- Do not commit API tokens, owner tokens, or other secrets.
