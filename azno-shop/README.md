# Shop — bilingual React implementation

For transfer and offline execution of the prebuilt site, follow `README-FA.md`.
The ZIP includes the React source, a production build, local images, and all
eight supplied Ravi font weights. Persian/RTL is the default; English/LTR is
available through the language selector. `npm start` serves the included build
using Node.js with no package installation required.

Standalone React implementation of the supplied Figma frame `20383:198793`.
The existing price-finder extension is independent of this application.

```sh
cd azno-shop
npm install
npm run dev
```

Production build: `npm run build`. Preview the build: `npm run preview`.

The original frame is 1920 × 5611. All page sections, the navigation rail,
and footer are included. Original images and icons are stored in `public/assets`;
the app has no runtime dependency on temporary Figma URLs.

`src/App.jsx` composes the page and implements local product search, search
suggestions, product and collection dialogs, cart quantities, saved items,
keyboard actions, and navigation. Reusable components live in `src/components`.
Section source and Figma node IDs are kept in `src/figma` for design traceability.
`src/data.json` preserves the original image slots and catalog content.

The implementation was compared with the original `https://shop.com/` page at
desktop and mobile widths. It now uses the original GT Standard Web variable
font in the original comparison; the current bilingual version uses the supplied
Ravi font in both languages. It includes responsive grids, horizontal carousels with previous
and next controls, sticky search, mobile bottom navigation and a readable mobile
footer. The old whole-page scale transform has been removed. All three original
hero slides are present, with pause/play controls, focus/reduced-motion handling,
and original hero media where available. The holiday video could not be downloaded;
that slide uses its original Figma poster. Footer links point to observed live
destinations. Live catalog prices/review counts may change; the supplied Figma
catalog remains the visual content reference.

Cart and saved items can persist in localStorage; users can disable persistence
under Manage Cookies. Authentication and image matching link to Shop. No backend,
checkout, payment flow or live catalog service is implemented or represented as
working locally.

Validation: `npm run build` and `npm run test:ui` from this directory. Start the
preview with `npm run dev -- --port 5174` first, or set `SHOP_PREVIEW_URL` to your
preview URL. The browser check uses the parent repository's Puppeteer and local
Chrome. It covers
1920, 1280, 768, 390 and 320 px, font/image loading, search suggestions, product
prices, cart quantities and reload persistence, saved items, category selection,
carousel next/previous, hero slides and sticky search. Results and screenshots
are stored under the ignored `qa/` directory.
