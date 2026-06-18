# App Home Extension

Merchant settings UI for **B2B Hide Shipping**, rendered inside the Shopify Admin at `admin.app.home.render`.

Learn more about app home extensions in Shopify's [developer documentation](https://shopify.dev/docs/api/app-home).

## What merchants see

A single settings page where merchants can:

1. Enable or disable the delivery customization
2. Configure hide rules for **B2B customers** (company-account checkouts)
3. Configure hide rules for **non-B2B customers** (guests and regular shoppers)
4. Save rules to the delivery customization metafield

Each buyer-type section supports:

- **Hide free shipping** — hide $0 delivery options
- **Hide following shipping** — hide options whose titles match a line-separated list (case-insensitive)

## Key files

| File | Purpose |
|------|---------|
| `src/AppHome.jsx` | Entry point; mounts Preact and configures routing |
| `src/pages/HomePage.jsx` | Settings form (enable toggle + B2B / non-B2B rule fields) |
| `src/pages/NotFoundPage.jsx` | Fallback for unknown routes |
| `shopify.extension.toml` | Extension target and build config |
| `locales/en.default.json` | Merchant-facing extension name |
| `../../shared/models/delivery-customization.ts` | Admin API helpers for load, save, and enable/disable |

## How it works

1. The extension registers `admin.app.home.render` in `shopify.extension.toml`.
2. When a merchant opens the app, Shopify renders `AppHome.jsx`.
3. `HomePage` loads current settings via Direct API (`getDeliveryCustomizationSettings`).
4. Toggling enable/disable calls `setDeliveryCustomizationEnabled`; **Save rules** calls `saveDeliveryCustomizationConfig`.
5. Config is stored on the delivery customization metafield (`$app:hide-free-shipping` / `function-configuration`) and read at checkout by the `hide-free-shipping` function.

UI is built with [Polaris web components](https://shopify.dev/docs/api/app-home/web-components) (`<s-page>`, `<s-section>`, `<s-switch>`, etc.).

## Routing

Minimal client-side routing via [preact-iso](https://github.com/preactjs/preact-iso):

| Route | Page |
|-------|------|
| `/` | `HomePage` |
| `*` (default) | `NotFoundPage` |

## Development

From the repo root:

```shell
npm run dev
```

Press **P** to open the app in your dev store. To build or deploy this extension alone, use `shopify app build` or `shopify app deploy` from the project root.
