# PocketBase setup

The React app is ready to connect when `VITE_POCKETBASE_URL` is available at build time.

```bash
cp .env.example .env.local
npm install
npm run dev
```

The current `src/pocketbase.js` is deliberately a small adapter. Once the product requirements are specified, define collections and replace the placeholder helpers with the required queries and mutations.

Do not expose PocketBase admin credentials in the frontend. Use collection API rules or a server-side layer for privileged operations.
