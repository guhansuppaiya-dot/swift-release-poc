# POC 12 findings

Findings recorded during implementation (numbered F12-xx). Dates are UTC.

## F12-01 – npm audit: high issues are dev-only (2026-11-30)

`npm audit --omit=dev` reports **0** vulnerabilities (the shipped bundle). The full audit reports
11 high / 23 moderate, all through `lighthouse` (puppeteer-core, chromium-bidi, basic-ftp,
extract-zip, js-yaml). Lighthouse is a local measurement tool and is never deployed
(`src/frontend` is not the app source path). Accepted for the POC; revisit if Lighthouse moves to CI.

## F12-02 – Installed versions differ slightly from research R1 (2026-11-30)

npm resolved `@hey-api/openapi-ts` 0.95 (R1 said 0.99), `msw` 2.15 (R1: 3.x), `lighthouse` 12.8
(R1: 13), `echarts` 6.1. All APIs used are stable across these lines; no code impact.

## F12-03 – shadcn/ui CLI quirks (2026-11-30)

The shadcn 4 CLI `add` resolved the `cn` import to an npm package named `cn` and pulled in
`next-themes` (for sonner). Fixed by pointing imports at `@/lib/utils`, removing `cn`,
`next-themes` and `sonner`. Lesson: review the CLI diff after every `shadcn add`.

## F12-04 – AG Grid Community needs explicit API modules (2026-11-30)

With AG Grid 33+ module registration, `getColumnState()` / `applyColumnState()` silently return
`undefined` / do nothing unless `ColumnApiModule` is registered. Registered modules:
`ClientSideRowModelModule`, `ColumnApiModule`, `TooltipModule` (all Community). The controlled
grid (server paging, sort in URL) works without any Enterprise module (AD-04 input).

## F12-05 – TanStack Router: URL-rewrite effects must use one source of truth (2026-11-30)

An effect comparing `useLocation().search` with `Route.useSearch()` saw them in different renders
and replaced every new URL with the previous one. Fix: derive the canonical search from the
location alone. Code-split route chunks also load too slowly under Vitest/jsdom, so
`autoCodeSplitting` is disabled only when `VITEST` is set.

## F12-06 – Playwright Chromium in WSL needs 4 system libraries (2026-11-30)

`chrome-headless-shell` failed with `libnspr4.so: cannot open shared object file`. Missing:
libnspr4, libnss3 (+ libnssutil3), libasound2. Without sudo, the packages were fetched with
`apt-get download` and unpacked to `~/.local/pw-libs`; Playwright/Lighthouse run with
`LD_LIBRARY_PATH` pointing there. With sudo, `sudo npx playwright install-deps chromium` is the
normal fix (quickstart §1).
