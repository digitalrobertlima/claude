![Store Finder results: domain, platform, country, products, median price, newest product and apps](https://raw.githubusercontent.com/digitalrobertlima/claude/main/apify/robos/shopify-woocommerce-store-finder/imagens/capa.png)

**Build a list of Shopify and WooCommerce stores that are open for business today.** Filter by country, niche, app and catalog size. Every store is opened while your run is going, so you never pay for a dead site.

- **Live data.** Product count, prices, theme and apps are read during your run, and each row says when.
- **Active stores only, if you want.** Filter by the date a store last added a product.
- **Popular stores.** They come from the million most visited sites in Chrome, with a popularity rank.
- **Pay only for matches.** $4 per 1,000 stores. Sites that are not stores, do not answer or do not match are free.

## Who uses it

| You are | Try this |
| --- | --- |
| **An app or theme maker** | Find stores that run a competitor: `"apps": ["Yotpo"]` |
| **An agency** | Find active stores in your country: `"countries": ["GB"], "newProductWithinDays": 30` |
| **A supplier or logistics company** | Find stores in your niche with a real catalog: `"keywords": ["coffee"], "minProducts": 50` |
| **A sales or data team** | Paste your own domains and learn which are Shopify or WooCommerce |

## How to use it

1. Choose the platforms and, if you like, countries, niche keywords, apps or catalog size.
2. Set **Maximum stores** and click **Start**.
3. Download the table as Excel, CSV or JSON, or read it through the API.

Active UK Shopify stores with at least 20 products:

```json
{
  "platforms": ["shopify"],
  "countries": ["GB"],
  "minProducts": 20,
  "newProductWithinDays": 90,
  "maxStores": 500
}
```

Your own list:

```json
{ "domains": ["allbirds.com", "deathwishcoffee.com", "github.com"] }
```

## What you get

One row per store:

```json
{
  "domain": "deathwishcoffee.com",
  "url": "https://www.deathwishcoffee.com",
  "platform": "shopify",
  "storeName": "Death Wish Coffee",
  "country": "US",
  "city": "Round Lake",
  "language": "en",
  "currency": "USD",
  "productCount": 146,
  "medianPrice": 20,
  "lastProductAddedAt": "2026-12-22T14:35:27.000Z",
  "theme": "Dawn",
  "apps": ["Gorgias", "Klaviyo", "Meta Pixel", "Rebuy", "Smile.io"],
  "shopifyDomain": "deathwishcoffee.myshopify.com",
  "popularityRank": null,
  "checkedAt": "2026-12-23T02:43:00.932Z"
}
```

| Field | Meaning |
| --- | --- |
| `domain`, `url` | Address of the store |
| `platform` | `shopify` or `woocommerce` |
| `storeName`, `description` | How the store presents itself |
| `country`, `city` | Published by Shopify stores. For WooCommerce, the country comes from the domain ending, and there is no city. |
| `language`, `currency` | Language of the home page and currency of the prices |
| `productCount` | Number of published products |
| `medianPrice` | Median price of up to 50 products, in the store's currency |
| `lastProductAddedAt` | When the newest product found was published. For Shopify, it looks at up to 50 products. |
| `theme` | Theme in use |
| `apps` | Marketing, review, support and payment apps loaded by the home page |
| `shopifyDomain` | The permanent `.myshopify.com` address |
| `popularityRank` | 10000 means the site is among the 10,000 most visited in Chrome |
| `checkedAt` | When the store was opened |

A field is `null` when the store does not publish it. `popularityRank` is only filled in when you search, not when you check your own domains.

## Questions

**How much does it cost?**
$4 per 1,000 stores delivered. Set a maximum cost per run and the Actor stops when it reaches it.

**Does it return e-mails or phone numbers?**
No. It returns information about the store, never contacts or people.

**Why did I get fewer stores than I asked for?**
Narrow filters need more sites checked. Raise **Maximum sites to check**. WooCommerce stores are also rarer than Shopify stores on this list, so those searches take longer.

**Can I find brand-new or very small stores?**
Only if they are among the million most visited sites in Chrome. For any other store, paste its domain.

**How do I continue a list?**
The same search returns the same stores first. Paste the ones you have in **Domains to skip**.

**Why is a store I know missing?**
Stores that hide their catalog are left out of searches, and stores with a custom-built front end may not be recognized. If you paste the domain of a store that hides its catalog, you get the platform with empty catalog fields.

**Something is wrong or missing?**
Open an issue on the **Issues** tab.

## Apps recognized

Afterpay, Attentive, Boost Search, Google Analytics, Google Tag Manager, Gorgias, Hotjar, HubSpot, Intercom, Judge.me, Klarna, Klaviyo, Loox, LoyaltyLion, Mailchimp, Meta Pixel, Microsoft Clarity, Nosto, Okendo, Omnisend, PageFly, Pinterest Tag, Postscript, Privy, RD Station, Rebuy, Recharge, Searchanise, Smile.io, Stamped.io, Tidio, TikTok Pixel, Triple Whale, Trustpilot, Yotpo, Zendesk.

## Sources

The list of popular sites is the [Chrome UX Report top million](https://github.com/zakird/crux-top-lists), by Google and Zakir Durumeric, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Everything else is read from each store's own public pages.

This Actor is independent and is not affiliated with Shopify, WooCommerce or Google.
