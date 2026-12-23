![Lighthouse audit results: speed, SEO and accessibility scores, LCP, CLS and the first thing to fix on each page](https://raw.githubusercontent.com/digitalrobertlima/claude/main/apify/robos/bulk-lighthouse-audit/imagens/capa.png)

**Run Lighthouse on hundreds of pages in one go.** Paste a list of pages, or one site and let the Actor find the rest in its sitemap. You get one table with the scores of every page and what to fix first.

- **Whole sites, not one page at a time.** Turn on **Audit the whole site** and it reads the sitemap for you.
- **What to fix first.** The fixes for each page, sorted by the time they are expected to save.
- **The full report too.** Every row links to the complete Lighthouse HTML report, ready to send to a client or developer.
- **No API key, no daily quota.** The audits run in a real Chrome inside the Actor.
- **Failed audits are free.** $25 per 1,000 audits, which is 2.5 cents each.

## Who uses it

| You are | Try this |
| --- | --- |
| **An SEO or web agency** | Audit a client's whole site and send them the reports |
| **A sales team selling web services** | Paste a list of prospects and find the slow sites |
| **A developer** | Compare every page before and after a release |
| **A shop owner** | Check your home, collection and product pages on mobile and desktop |

## How to use it

1. Paste your pages, one per line.
2. Choose **Mobile**, **Desktop** or **Both**. Both counts as two audits per page.
3. Click **Start**, then download the table as Excel, CSV or JSON, or read it through the API.

Up to 100 pages of one site, on mobile:

```json
{
  "urls": ["https://yourshop.example"],
  "wholeSite": true,
  "maxPagesPerSite": 100
}
```

A list of pages, on both devices:

```json
{
  "urls": ["https://yourshop.example/", "https://yourshop.example/collections/new"],
  "device": "both"
}
```

You can also create a **Schedule** in Apify to repeat the same audit every week.

## What you get

One row per page and device:

```json
{
  "url": "https://yourshop.example/",
  "finalUrl": "https://yourshop.example/",
  "device": "mobile",
  "performance": 62,
  "accessibility": 88,
  "bestPractices": 92,
  "seo": 92,
  "lcpMs": 4810,
  "cls": 0.02,
  "tbtMs": 265,
  "fcpMs": 2506,
  "speedIndexMs": 4943,
  "serverResponseMs": 200,
  "pageWeightKb": 3711,
  "speedFixes": [
    { "fix": "Render-blocking requests", "savingsMs": 1250, "improves": ["FCP", "LCP"], "detail": "Est savings of 1,250 ms" },
    { "fix": "Reduce unused JavaScript", "savingsMs": 200, "improves": ["FCP", "LCP"], "detail": "Est savings of 497 KiB" }
  ],
  "seoIssues": ["Document does not have a meta description"],
  "accessibilityIssues": ["Heading elements are not in a sequentially-descending order"],
  "reportUrl": "https://api.apify.com/v2/key-value-stores/…/records/report-mobile-….html",
  "lighthouseVersion": "13.9.1",
  "auditedAt": "2026-12-23T04:42:57.304Z"
}
```

| Field | Meaning |
| --- | --- |
| `url`, `finalUrl` | The page you asked for, and where it ended up after redirects |
| `device` | `mobile` or `desktop` |
| `performance`, `seo`, `accessibility`, `bestPractices` | Lighthouse scores, from 0 to 100. From 90 up is good. |
| `lcpMs` | Largest Contentful Paint: when the main content appears. Up to 2500 is good. |
| `cls` | Cumulative Layout Shift: how much the page jumps while loading. Up to 0.1 is good. |
| `tbtMs` | Total Blocking Time: how long the page ignores taps and clicks while loading |
| `fcpMs`, `speedIndexMs` | When the first content appears, and how quickly the page fills in |
| `serverResponseMs` | How long the server took to answer |
| `pageWeightKb` | Total size of everything the page downloads |
| `speedFixes` | Up to five fixes, with the estimated time saved and the metrics each one improves |
| `seoIssues`, `accessibilityIssues` | Up to ten checks the page failed, the most important first |
| `reportUrl` | The full Lighthouse report. `null` if you turned reports off. |
| `lighthouseVersion`, `auditedAt` | Lighthouse version, and when the page was audited |

If a page could not be audited, its row has the reason in `error`, and it is free.

## Questions

**How much does it cost?**
$25 per 1,000 audits. One audit is one page on one device. Set a maximum cost per run and the Actor stops when it reaches it.

**How long does it take?**
Usually 10 to 60 seconds per audit, depending on how heavy the page is. Give the run more memory to go faster: it audits one page at a time for each 4 GB, so 16 GB audits four at a time. The price per audit stays the same. A run stops after 24 hours by default, so split very large lists.

**Why is the score different from PageSpeed Insights?**
Lighthouse scores change from one run to the next, even on the same computer, and PageSpeed Insights tests from other machines and locations. A difference of 5 to 10 points is common, and a page that loads things in a different order each time can vary more. Before you act on one low score, audit that page again.

**Are these the Core Web Vitals Google uses for ranking?**
No. Google uses data from real visitors. This is a lab test, which works on any page, even one with no traffic, and shows what to fix. A lab test cannot measure INP, so use `tbtMs` as a hint for it.

**Can it audit pages behind a login?**
No, only pages anyone can open. Sites that block automated visits may fail or show their blocking page, so check the report if a result looks odd.

**It found fewer pages than I expected.**
It only uses the sitemap, and only pages on the same domain. If your site has no sitemap, paste the pages yourself.

**How long do the reports stay online?**
As long as your Apify plan keeps run data. Download the ones you want to keep. Anyone who has a report's link can open it.

**Something is wrong or missing?**
Open an issue on the **Issues** tab.

## About Lighthouse

[Lighthouse](https://github.com/GoogleChrome/lighthouse) is open-source software by Google, under the Apache 2.0 license. This Actor is independent and is not affiliated with Google.
