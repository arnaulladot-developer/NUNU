# Nunu Flowers — web

Botiga en línia de Nunu Flowers (rams i centres de flor seca, preservada i
fresca, productes de Nadal i encàrrecs per a casaments i esdeveniments), feta
amb Next.js 16 (App Router), TypeScript estricte i CSS propi.

**Estat.** El catàleg (mides, preus, textos d'Ocasions, Fires i fotografies) és
el real de la Núria. La botiga és operativa en **mode de proves**: cistella,
pagament amb Stripe Checkout (targeta i Bizum), comandes a PostgreSQL (Neon),
seguiment de comanda i un panell privat per a la Núria (comandes, estoc i
sol·licituds del formulari de contacte). Les decisions i el seu motiu són a
`arquitectura.md` i a `nunu-estat-2026-12-04.md` del projecte de Claude
«PAGINES WEB».

## Instal·lació

```bash
npm install
```

## Desenvolupament local

```bash
npm run dev
```

Obre http://localhost:3000. Next.js 16 té canvis respecte a versions anteriors:
llegeix la guia corresponent de `node_modules/next/dist/docs/` abans d'escriure
codi nou (vegeu `AGENTS.md`).

## Comprovació abans de publicar

```bash
npx tsc --noEmit
npm run lint
npm run build
```

`npm run build` ha d'acabar sense errors i ha de generar totes les rutes
(`/`, `/flors/*`, `/nadal/*`, `/producte/*`, `/ocasions/*`, `/fires`,
`/contacte`, `/seguiment`, `/admin`, `/robots.txt` i `/sitemap.xml`).

## Rutes i SEO

Cada pantalla té la seva URL real, generada estàticament (ADR-020):

| Ruta | Pàgina |
|---|---|
| `/` | Inici |
| `/flors`, `/flors/[frescos\|secs\|centres]` | Botiga de flors |
| `/nadal/[rams\|corones\|centres]` | Botiga de Nadal (`/nadal` redirigeix a `/nadal/rams`) |
| `/producte/[id]` | Fitxa de producte (id = `id` a `lib/data.ts`) |
| `/ocasions`, `/ocasions/[casaments\|esdeveniments]` | Ocasions |
| `/fires`, `/contacte` | Fires i Contacte |
| `/seguiment`, `/admin` | Utilitat interna: **sempre `noindex`** |

- `lib/routes.ts` és l'única font de veritat de les URLs.
- `lib/seo.ts` genera títol, descripció, canònica, Open Graph i dades
  estructurades (Organization, Product, BreadcrumbList) de cada pàgina.
- `app/sitemap.ts` i `app/robots.ts` es generen sols a partir de `lib/data.ts`.

### Variables d'entorn

El model és a `.env.example`. Es posen a `.env.local` en local i al panell de
Netlify en producció. Mai no es pugen a GitHub.

| Variable | Per a què | Obligatòria |
|---|---|---|
| `DATABASE_URL` | Neon, adreça agrupada (amb `-pooler`); la fa servir l'aplicació. | Sí |
| `DATABASE_URL_UNPOOLED` | Neon, adreça directa; només per a `npm run db:migrate` i `npm run propietaria` (en local). | Només en local |
| `BETTER_AUTH_SECRET` | Secret de les sessions del panell i de les empremtes del límit de peticions. | Sí |
| `STRIPE_SECRET_KEY` | Clau secreta de Stripe (`sk_test_…` en proves, `sk_live_…` en real). | Sí |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` del webhook de Stripe de l'entorn corresponent. | Sí |
| `SITE_URL` | Adreça pública sense barra final (canòniques, sitemap, Open Graph i comprovació d'origen del pagament). Per defecte `https://nunuflowers.com`. | Sí a producció |
| `INDEXABLE` | `true` permet que els cercadors indexin el lloc. Qualsevol altre valor (o cap) el deixa `noindex` i amb `Disallow: /` a `robots.txt`. | No (per defecte, no indexable) |
| `NODE_VERSION` | Versió de Node que fa servir Netlify (`22`). | A Netlify |
| `RESEND_API_KEY`, `CORREU_REMITENT`, `CORREU_DESTINATARI` | Avís opcional per correu quan arriba una sol·licitud de contacte. | No |

`SITE_URL` i `INDEXABLE` es llegeixen en temps de build: després de canviar-les
cal tornar a desplegar.

## Estructura

```
app/
  layout.tsx            Metadades globals, fonts, Organization JSON-LD i <Providers>
  globals.css           Tokens i estils
  page.tsx              Inici
  flors/, nadal/        Botiga per categoria (generateStaticParams)
  producte/[id]/        Fitxa de producte
  ocasions/, fires/, contacte/, seguiment/, admin/
  sitemap.ts, robots.ts, not-found.tsx
components/
  Providers.tsx         Navegació, estoc, cistella i calaix (munta al layout)
  SiteHeader.tsx, SiteFooter.tsx, NavLink.tsx (next/link), BackLink.tsx
  ProductCard.tsx, ProductImage.tsx, Carousel.tsx, QuantityStepper.tsx
  CistellaCalaix.tsx    Calaix lateral de la cistella (ADR-008)
  JsonLd.tsx            <script> JSON-LD amb escapament de `<`
  pages/                Peces de pàgina compartides entre rutes
  screens/              Una pantalla per component (reben el producte, la
                        categoria o l'ocasió per props des de la ruta)
context/
  navigation.tsx        Pantalla activa derivada de la URL; goTo() fa router.push
  cart.tsx              Cistella per producte + mida (`localStorage`, clau v2)
  botiga.tsx            Estoc i sessió del panell intern (demostració)
lib/
  data.ts               Catàleg, categories, fires, textos d'ocasions i contacte
  routes.ts             Pantalla/filtre <-> ruta real
  seo.ts, site.ts       Metadades, JSON-LD i configuració d'entorn
  types.ts              Tipus compartits
public/assets/          Fotografies (`catalog/`, `client/`), logotip i icones
```

## Desplegament a Netlify

El lloc és al compte de Netlify de la Núria i es construeix des de la branca
`main` de GitHub: cada push publica un desplegament de producció (**15 crèdits**
al pla gratuït, que té un límit dur de 300 al mes). Netlify detecta Next.js i
aplica el seu runtime sol; no cal `netlify.toml`. Les previsualitzacions de
pull request no gasten crèdits.

- Build: `npm run build`. Directori de publicació: `.next`.
- Els projectes nous de Netlify són **privats** per defecte (protegits amb el
  login de Netlify): cal fer **Make public** o el webhook de Stripe no arriba.
- La regió de les funcions només es pot triar als plans Pro i Enterprise. Amb
  els altres, les funcions s'executen als EUA; el catàleg és estàtic i només les
  rutes que usen la base de dades (pagament, webhook, seguiment, contacte,
  panell) en noten la distància amb Neon (Frankfurt).
- Les migracions no s'executen al build: `npm run db:migrate` des del PC
  **abans** de pujar el codi que en depèn.

### Llançament (domini propi)

1. Domini comprat a Cloudflare a nom de la Núria i afegit a Netlify.
2. A Netlify: `SITE_URL=https://<domini>` i `INDEXABLE=true`; tornar a desplegar.
3. A Stripe: webhook nou a `https://<domini>/api/stripe/webhook` amb els quatre
   esdeveniments i el `whsec_…` nou a `STRIPE_WEBHOOK_SECRET`; claus reals quan
   es passi a cobrar.
4. Comprovar `https://<domini>/robots.txt` i que una fitxa mostra
   `<meta name="robots" content="index, follow">`.
5. Enviar `https://<domini>/sitemap.xml` a Google Search Console.

## Pendent abans de la versió pública

- Domini propi i `INDEXABLE=true` (vegeu Llançament).
- Stripe en mode real i aprovació de Bizum.
- Preu i termini d'enviament per a Balears i Canàries (`lib/comanda/enviament.ts`).
- Confirmar l'Instagram de la botiga (`CONTACTE` a `lib/data.ts`).
