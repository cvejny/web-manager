This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Připojení Clauda (MCP konektor)

Aplikace má vlastní MCP server na `/api/mcp`, přes který může Claude číst a přidávat klienty a úkoly.

1. V Claudovi otevři **Settings → Connectors → Add custom connector**.
2. Zadej adresu `https://<doména aplikace>/api/mcp` (bez Client ID a secretu).
3. Po kliknutí na **Connect** se otevře přihlášení do Web Manageru: zadej heslo aplikace a potvrď **Povolit**.

Přihlášení funguje přes OAuth (`/oauth/authorize`, `/api/oauth/*`); tokeny jsou podepsané klíčem odvozeným
z `APP_PASSWORD`, takže změna hesla odpojí všechna připojení. Mazat klienty ani úkoly přes konektor nejde.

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
