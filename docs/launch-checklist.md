# Vencedital - Pre-launch checklist

Consolidated from Front-End Checklist (thedaviddias), Next.js production checklist, OWASP HTTP Headers cheat sheet, Google Search Central (incl. AI features guidance), ANPD cookie guide, Gmail/Yahoo sender rules and 2025-2026 GEO practitioner guides. `[P0]` = must be done before opening to the public. Each item says how to verify.

## 1. Functionality / QA

- [P0] Sign-up -> email confirmation -> login -> logout -> password reset works end to end on prod with a fresh email (manual run, incognito).
- [P0] Onboarding: new user can create a monitor (keywords/UF/modalidade) and sees matching licitações within the first session (manual run with a new account).
- [P0] Daily alert job runs on schedule and delivers email to a real inbox (Gmail + Outlook); check cron logs and inbox for one full cycle.
- [P0] PNCP ingestion: last successful sync < 24h, failures logged and retried (query DB `max(updated_at)`, check job logs).
- [P0] AI summary of an edital renders for 5 random real editais, including large PDFs and scanned ones; graceful message on failure (no blank/500).
- [P0] "Quem ganhou" returns data for known past processes and shows an empty state when none (spot-check 5 CNPJs/órgãos).
- [P0] Payment (AbacatePay sandbox): checkout -> webhook -> plan activated -> access unlocked; cancel/expire -> access revoked; webhook signature verified; replayed webhook is idempotent.
- [P0] Plan limits enforced server-side (free vs paid), not only hidden in UI (call API directly as a free user).
- [P0] All forms validate server-side and show inline, human-readable PT-BR errors (submit empty/invalid values).
- Every link and button works: no 404s inside the app (run a crawler: `npx linkinator https://vencedital.com.br --recurse`).
- Works on latest Chrome, Safari (iOS), Firefox, Edge and on a 360px-wide Android screen (BrowserStack or real devices).
- Empty, loading and error states exist for every list/search (throttle network in DevTools; use an account with no data).
- Dates in `dd/mm/aaaa`, currency in `R$ 1.234,56`, timezone America/Sao_Paulo everywhere incl. emails (compare UI vs DB vs email).
- Search handles accents and case (`licitacao` finds `licitação`) (manual test).
- Account deletion and data export available to the user (LGPD rights) and actually remove/export data (test + DB check).
- `next build` passes with zero type errors and lint errors; smoke tests run in CI before deploy.

## 2. UX / UI & accessibility

- [P0] Landing explains in one sentence above the fold what it does, for whom, and has one primary CTA ("Começar grátis") (5-second test with someone outside the project).
- [P0] Clear visual hierarchy: one H1 per page, consistent spacing scale, max 2 font families, palette kept consistent (visual review of every top-level page).
- [P0] Fully usable on mobile: no horizontal scroll, tap targets >= 44x44px, pinch-zoom not disabled (DevTools device mode + Lighthouse).
- [P0] Color contrast >= 4.5:1 for body text, 3:1 for large text/UI components (axe DevTools / Lighthouse accessibility >= 95).
- `<html lang="pt-BR">` set (view source).
- All interactive elements reachable and operable by keyboard with a visible focus ring; logical tab order; modals trap and return focus (Tab through each page).
- Every input has a `<label>`; icon-only buttons have `aria-label`; images have meaningful `alt` or `alt=""` (axe scan).
- Skip-to-content link present (Tab once on page load).
- Toasts/async results announced via `aria-live` (screen reader: NVDA or VoiceOver quick pass).
- Respect `prefers-reduced-motion` and avoid autoplaying media (toggle OS setting).
- Loading indicators for anything > 300ms; buttons disabled while submitting to prevent double submit (throttle to Slow 3G).
- Pricing page shows plans, what is included, price in R$, billing period, cancellation policy, and a FAQ (manual review).
- Microcopy in plain PT-BR, consistent terms (e.g. always "edital", "órgão", "alerta") (copy review).
- Destructive actions ask for confirmation and are reversible where possible (delete monitor, cancel plan).

## 3. Performance / Core Web Vitals

- [P0] Field-ready targets on mobile: LCP < 2.5s, INP < 200ms, CLS < 0.1 on landing, pricing and main app page (PageSpeed Insights; later CrUX/Search Console CWV report).
- [P0] Lighthouse (incognito, mobile) Performance >= 90 on landing (run 3x, take median).
- Images via `next/image` with explicit size, AVIF/WebP, lazy below the fold; hero image `priority` (Lighthouse "properly size images").
- Fonts via `next/font` (self-hosted, `display: swap`), no layout shift on font load (Lighthouse CLS).
- Third-party scripts loaded with `next/script` `afterInteractive`/`lazyOnload`; total JS for landing < ~200KB gzipped (`@next/bundle-analyzer`).
- Public marketing pages statically prerendered/cached; `Cache-Control` on static assets is `public, max-age=31536000, immutable` (curl -I a `/_next/static` file).
- Brotli/gzip and HTTP/2 (or HTTP/3) enabled in nginx (`curl -I --compressed -H 'Accept-Encoding: br'`; `curl --http2 -I`).
- Long lists (licitações results) paginated or virtualized; DB queries behind search indexed (EXPLAIN ANALYZE on the main search query < 100ms).
- TTFB < 600ms from Brazil (WebPageTest, São Paulo location).

## 4. Security headers & auth

- [P0] HTTPS everywhere, HTTP -> HTTPS 301, valid cert with auto-renew (certbot timer) (`curl -I http://vencedital.com.br`; SSL Labs grade A).
- [P0] `Strict-Transport-Security: max-age=63072000; includeSubDomains` (add `preload` only after confirming all subdomains are HTTPS) (securityheaders.com).
- [P0] `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` or CSP `frame-ancestors 'none'`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` (securityheaders.com grade A).
- Content-Security-Policy deployed (start with `Content-Security-Policy-Report-Only`, then enforce; nonce-based per Next.js CSP guide) (browser console shows no violations).
- Remove `X-Powered-By` (`poweredByHeader: false` in next.config) and nginx version (`server_tokens off`) (curl -I).
- [P0] No secrets in client bundle: only `NEXT_PUBLIC_*` vars are public; `.env*` in `.gitignore`; grep built `.next/static` for key prefixes (`grep -r "sk_\|service_role" .next/static`).
- [P0] Every Server Action / Route Handler checks auth and authorization (ownership of the resource), not only middleware (try accessing another user's monitor ID).
- [P0] Database access control: if Supabase, RLS enabled on every table exposed to anon/authenticated keys (Supabase advisors / `select relname from pg_class where relrowsecurity = false`).
- Rate limiting on login, sign-up, password reset, AI summary and any expensive endpoint (hammer with 50 requests, expect 429).
- Session cookies `HttpOnly; Secure; SameSite=Lax`; CSRF protection for non-Server-Action POST endpoints (inspect cookies in DevTools).
- Password policy (min length >= 8, breached-password check if available) and generic login error messages (no user enumeration) (test with existing vs non-existing email).
- Webhook endpoints verify signatures and reject unsigned requests (send a forged POST).
- Dependencies scanned: `npm audit --omit=dev` has no high/critical; Dependabot/Renovate on (CI output).
- SSH: key-only auth, firewall allows only 22/80/443, fail2ban or equivalent (`ufw status`, `sshd -T | grep passwordauth`).

## 5. SEO technical

- [P0] `robots.txt` live, allows public pages, disallows app/private routes (`/app`, `/api`, `/conta`), references sitemap (`curl https://vencedital.com.br/robots.txt`).
- [P0] `sitemap.xml` generated (Next.js `app/sitemap.ts`), only canonical 200 indexable URLs, with `lastModified` (curl + Search Console sitemap report).
- [P0] Unique `<title>` (50-60 chars) and meta description (140-160 chars) per public page via Metadata API (view source / Screaming Frog).
- [P0] Canonical URL on every page; one host only (pick `vencedital.com.br` or `www`, 301 the other) (`curl -I https://www.vencedital.com.br`).
- [P0] Private/app pages and staging return `noindex` (meta robots or `X-Robots-Tag`) (curl -I / view source).
- [P0] Google Search Console and Bing Webmaster Tools verified, sitemap submitted (Bing index also feeds ChatGPT search and Copilot) (dashboards).
- Public pages render meaningful HTML server-side (content visible with JS disabled) (`curl` the page and grep for the H1 text).
- Structured data (JSON-LD): `Organization` (name, logo, url, sameAs, contactPoint), `WebSite`, `SoftwareApplication` (applicationCategory BusinessApplication, offers in BRL), `FAQPage`-style Q&A on FAQ, `BreadcrumbList` on deep pages, `Article` on blog posts (Rich Results Test + validator.schema.org, zero errors).
- Open Graph + Twitter card tags (title, description, 1200x630 image) on every public page (opengraph.xyz or LinkedIn Post Inspector).
- Clean, descriptive PT-BR slugs, no query-string duplicates indexable (`/licitacoes/sp/sao-paulo` style) (crawl report).
- Custom 404 returns HTTP 404 (not 200), 500 page returns 5xx (`curl -I https://vencedital.com.br/xyz`).
- Internal linking: every public page reachable within 3 clicks from home; footer links to key pages (crawler depth report).
- `hreflang` not needed (PT-BR only) but set `og:locale` = `pt_BR`.
- IndexNow enabled for new/updated public pages (Bing, Yandex) (IndexNow key file at root + ping on publish).

## 6. SEO content

- [P0] Home targets the core intent in PT-BR ("monitoramento de licitações", "alertas de licitações", "licitações PNCP") in H1/H2 and first paragraph (manual review vs keyword list).
- [P0] Dedicated pages: Como funciona, Preços, FAQ, Sobre (who is behind it, why), Contato (manual review).
- Programmatic public pages (e.g. por UF/cidade/órgão/segmento, "quem ganhou" por órgão) only where they carry unique, useful data; no thin/duplicate pages (Google treats mass-produced thin pages as scaled content abuse) (sample 10 pages: each has unique data + text).
- Content hub/blog with genuinely useful guides: "Como participar de licitações", "Lei 14.133 explicada", "Como achar editais no PNCP", "Modalidades de licitação", glossary of terms (content plan with 10+ initial pieces).
- Each article: author with bio, publish and updated dates, sources linked (PNCP, planalto.gov.br for Lei 14.133) (view page).
- Images have descriptive file names and alt text in PT-BR.
- Fresh content signal: public "licitações recentes"/stats pages updated daily (check `lastModified` in sitemap).

## 7. GEO specifics (ChatGPT, Perplexity, Google AI Overviews/AI Mode, Claude)

- [P0] robots.txt makes a deliberate choice per AI bot; at minimum ALLOW the retrieval/search bots that produce citations: `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`, `Googlebot` (AI Overviews use Googlebot), `Bingbot`. Decide separately on training bots `GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot` (recommend allow for brand visibility) (`curl -A "OAI-SearchBot" -I https://vencedital.com.br/` returns 200; nginx/Cloudflare not blocking them).
- [P0] Verify no WAF/bot-protection is challenging these user agents (check nginx access logs for 403/429 on those UAs).
- [P0] Entity clarity: a consistent one-line definition used everywhere: "Vencedital é uma plataforma brasileira que monitora licitações públicas no PNCP, envia alertas diários e resume editais com IA." Same on home, Sobre, meta description, Organization schema, LinkedIn, directories (grep the site for the sentence).
- Answer-first content: each page/section opens with a direct 1-2 sentence answer, then detail; use question-style H2/H3 matching how people ask ("Como encontrar licitações do meu segmento?") (content review).
- Extractable formats: short paragraphs, bullet lists, comparison tables (e.g. "Vencedital vs buscar manualmente no PNCP"), step lists, clear definitions (content review).
- Original, citable facts: publish own data (e.g. "X licitações publicadas no PNCP esta semana", médias de valores por modalidade) with date and methodology - LLMs cite unique statistics (at least 1 data page live).
- Visible FAQ on home/pricing with concise answers, mirrored in JSON-LD (Rich Results Test).
- Keep facts current and dated ("Atualizado em dd/mm/aaaa"); stale pages lose citations (spot-check dates).
- Off-site presence: listings/mentions where LLMs pull from - Google Business Profile, LinkedIn company page, Reclame Aqui profile, Product Hunt, relevant PT-BR directories/forums, guest posts on licitação blogs; `sameAs` links in Organization schema (list of profiles created).
- `llms.txt` at root (optional, cheap): H1 name, one-paragraph summary, links to key pages (Como funciona, Preços, FAQ, guides) - Google says it is not needed for AI features, so treat as low priority (`curl https://vencedital.com.br/llms.txt`).
- Monitor AI visibility monthly: ask ChatGPT/Perplexity/Gemini/Claude "melhor ferramenta para monitorar licitações", record whether Vencedital is cited; track referrals from chatgpt.com, perplexity.ai, gemini.google.com in analytics; check Search Console AI performance reports when available.

## 8. Legal / LGPD (Brazil)

- [P0] Footer shows legal name (razão social), CNPJ, contact email and address/city (Decreto 7.962/2013 for online commerce) (view footer).
- [P0] Termos de Uso page: service description, plans/billing, cancellation and refund rules, limits of AI output (summaries may contain errors; user must read the official edital), liability limits, governing law/foro (manual review).
- [P0] Política de Privacidade (LGPD): data collected, purposes and legal bases (Art. 7), sharing with processors (hosting, email provider, payment gateway, AI/LLM provider), international transfer (if LLM/hosting abroad), retention, data subject rights (Art. 18) and how to exercise them, contact of encarregado/channel (small businesses may be exempt from naming a DPO under Resolução CD/ANPD 2/2022 but must provide a communication channel) (manual review).
- [P0] Cookie banner per ANPD guide: non-essential cookies (analytics/ads) OFF until consent; "Aceitar", "Rejeitar" and "Gerenciar" with equal visual weight; second layer lists categories; easy revocation link in footer (load site in incognito, confirm no analytics requests before accepting in Network tab).
- If only strictly necessary cookies + cookieless analytics are used, a simple notice suffices - document this choice (cookie audit in DevTools > Application).
- Consent checkbox (not pre-ticked) at sign-up for Termos/Privacidade, with timestamp and version stored (DB check).
- Marketing emails only with opt-in; transactional alerts separated from marketing (sign-up flow review).
- CDC: online purchase withdrawal right of 7 days (Art. 49) stated in Termos for consumer (pessoa física) buyers; easy online cancellation (manual review).
- Data processing agreements/terms accepted with processors (hosting, email, AI provider, payment) and listed in Privacy Policy (list kept in repo/docs).
- Incident response note: who to contact and the ANPD notification duty for security incidents (internal doc).
- Payment page states price, recurrence, and total in R$ before confirmation (checkout review).

## 9. Analytics / monitoring

- [P0] Error tracking (e.g. Sentry) on client and server with source maps, alerting to email/Telegram (throw a test error, receive alert).
- [P0] Uptime monitor on home, login and a health endpoint (`/api/health` checks DB) every 1-5 min with alerts (UptimeRobot/Better Stack; stop service briefly to test).
- [P0] Cron/job monitoring: heartbeat for PNCP sync and daily alert job (healthchecks.io-style ping; alert if missed).
- Privacy-friendly analytics (Plausible/Umami/Vercel Analytics or GA4 with Consent Mode v2) behind consent if it sets cookies (dashboard receives pageviews).
- Conversion events tracked: sign-up, first monitor created, first alert opened, checkout started, payment success (event list in dashboard).
- Web Vitals reported from real users (`useReportWebVitals` or analytics tool) (dashboard).
- Structured server logs with request id; log rotation configured (`logrotate` / journald limits).
- AI cost/usage tracking per day and per user, with a hard budget cap (provider dashboard + app-side limit).
- Disk, RAM, CPU alerts on the VPS (node exporter / provider alerts / simple cron script).

## 10. Email deliverability

- [P0] Send from own domain (e.g. `alertas@vencedital.com.br`) via a transactional provider, not a personal mailbox.
- [P0] SPF record includes the provider, single SPF record, < 10 DNS lookups (`dig TXT vencedital.com.br`; MXToolbox SPF check).
- [P0] DKIM signing enabled and aligned with From domain (send to Gmail, "Show original" -> `DKIM: PASS`).
- [P0] DMARC published, start `v=DMARC1; p=none; rua=mailto:dmarc@vencedital.com.br`, move to `quarantine` after reports are clean (`dig TXT _dmarc.vencedital.com.br`; Gmail "Show original" -> `DMARC: PASS`).
- [P0] `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) on alert/marketing emails, and unsubscribe honored within 2 days (inspect headers; click unsubscribe; confirm no further sends).
- Spam complaint rate < 0.1% (never above 0.3%); register domain in Google Postmaster Tools (dashboard).
- Reverse DNS/PTR set if sending from the VPS IP directly (avoid if possible) (`dig -x <ip>`).
- Emails have plain-text part, physical address/CNPJ in footer, preference-center link, and work in dark mode (mail-tester.com score >= 9/10).
- Bounces and complaints handled via provider webhooks (suppress hard bounces) (test with a non-existent address).
- Password reset / confirmation links expire and are single-use (reuse a link: should fail).

## 11. Launch ops

- [P0] Automated daily DB backups stored off the VPS, with retention, and one restore actually tested (restore to a scratch DB and query it).
- [P0] Repeatable deploy with rollback path (previous build kept; documented `git checkout <tag> && build && restart`) (perform one rollback drill).
- [P0] Process manager restarts app on crash/reboot (systemd/pm2 `enabled`) (`systemctl is-enabled` / `pm2 startup`; kill process, verify restart).
- [P0] Custom 404 (`app/not-found.tsx`) and error (`app/error.tsx`, `app/global-error.tsx`) pages in PT-BR with link home (visit bad URL; force an error).
- [P0] Favicon set: `favicon.ico`, `icon.svg`/`icon.png`, `apple-icon.png` (180x180), `manifest.webmanifest` with name and theme color (realfavicongenerator checker).
- [P0] Default OG image 1200x630 with logo + value prop (Next.js `opengraph-image`), per-page OG for key pages (share link in WhatsApp/LinkedIn preview).
- Production env vars documented (`.env.example`), sandbox keys replaced with live keys at go-live (payment!), staging uses separate keys (checklist sign-off).
- Status/support channel visible (contact email or WhatsApp) and someone receives it (send test message).
- Maintenance mode/page available for planned downtime (nginx static fallback) (toggle once).
- DNS: low TTL before launch changes, CAA record for the cert issuer, `www` handled (`dig CAA vencedital.com.br`).
- Remove test accounts, seed data, debug routes, console logs and "lorem ipsum" from prod (grep build + DB check).
- Post-launch: watch error tracker, uptime and logs closely for the first 48h; keep a changelog.

## Sources

- https://github.com/thedaviddias/Front-End-Checklist
- https://nextjs.org/docs/app/guides/production-checklist
- https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html
- https://developers.google.com/search/docs/appearance/ai-features
- https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- https://web.dev/articles/vitals
- https://support.google.com/a/answer/14229414 (Gmail sender guidelines)
- https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/processo-guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf
- https://www.mattosfilho.com.br/unico/anpd-guia-cookies-protecao-dados/
- https://searchengineland.com/technical-seo-generative-search-optimizing-ai-agents-473039
- https://dev.to/brandswarm/robotstxt-for-ai-search-the-2026-cheat-sheet-gptbot-claudebot-and-the-rest-16a
- https://aisearch.similarweb.com/blog/what-is-geo/
- https://llmstxt.org
