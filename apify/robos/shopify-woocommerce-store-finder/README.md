# Shopify & WooCommerce Store Finder

Find **popular Shopify and WooCommerce stores** and see what they sell, what they run on and whether they are still active. Every store is opened **while your run is going**, so you get today's data and never pay for a dead site.

Use it to:

- build a list of stores for your app, theme, agency or logistics service
- find stores that use a competitor's app, such as Klaviyo, Yotpo or Gorgias
- keep only active stores, by the date they last added a product
- check which of your own domains are Shopify or WooCommerce stores

## What you get for each store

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

A field is `null` when the store does not publish it.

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

`popularityRank` is only filled in when you search, not when you check your own domains.

## Examples

Active UK Shopify stores with at least 20 products:

```json
{ "platforms": ["shopify"], "countries": ["GB"], "minProducts": 20, "newProductWithinDays": 90, "maxStores": 500 }
```

Coffee stores that use Klaviyo:

```json
{ "keywords": ["coffee"], "apps": ["Klaviyo"], "maxStores": 100, "maxSitesToCheck": 50000 }
```

Check your own list. Domains that are not stores are free:

```json
{ "domains": ["allbirds.com", "deathwishcoffee.com", "github.com"] }
```

## Price

You pay per store delivered. Sites that are not stores, do not answer or do not match your filters are free. Set a maximum cost per run and the Actor stops when it reaches it.

## Good to know

- Stores come from the million most visited sites in Chrome. Very small or brand-new stores are not there. To check those, paste their domains.
- Shopify stores are much more common on this list than WooCommerce stores, so a WooCommerce search takes longer.
- Narrow filters need more sites checked. If you get few stores, raise **Maximum sites to check**.
- The same search returns the same stores first. To continue a list, paste the ones you have in **Domains to skip**.
- Stores that hide their catalog are left out of searches. When you check your own domains, they come back with the platform and empty catalog fields.
- Stores built with a custom front end may not be recognized.
- There are no e-mails, phone numbers or people in the results, only information about the store.

## Apps recognized

Afterpay, Attentive, Boost Search, Google Analytics, Google Tag Manager, Gorgias, Hotjar, HubSpot, Intercom, Judge.me, Klarna, Klaviyo, Loox, LoyaltyLion, Mailchimp, Meta Pixel, Microsoft Clarity, Nosto, Okendo, Omnisend, PageFly, Pinterest Tag, Postscript, Privy, RD Station, Rebuy, Recharge, Searchanise, Smile.io, Stamped.io, Tidio, TikTok Pixel, Triple Whale, Trustpilot, Yotpo, Zendesk.

Missing one? Open an issue on the Issues tab.

## Sources

The list of popular sites is the [Chrome UX Report top million](https://github.com/zakird/crux-top-lists), by Google and Zakir Durumeric, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Everything else is read from each store's own public pages.

This Actor is independent and is not affiliated with Shopify, WooCommerce or Google.
