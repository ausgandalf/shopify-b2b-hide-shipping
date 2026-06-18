# B2B Hide Shipping

A lightweight Shopify app that hides selected delivery options at checkout **for B2B company accounts only**. Regular (D2C) customers are unaffected.

Built as an [extension-only app](https://shopify.dev/docs/apps/build/cli-for-apps/app-structure#extension-only-apps) — no custom server. The admin UI uses [Direct API access](https://shopify.dev/docs/api/app-home#direct-api-access), and checkout logic runs as a [Delivery Customization Function](https://shopify.dev/docs/api/functions/latest/delivery-customization).

## What it does

When a buyer checks out as a **B2B company** (`purchasingCompany` is present), the app can hide delivery options using two independent rules:

| Rule | Behavior |
|------|----------|
| **Hide free shipping** | Hides options where the shipping fee is **$0** |
| **Hide following shipping** | Hides options whose title matches names listed in a textarea (**one name per line**, case-insensitive partial match) |

Both rules can be enabled together. An option is hidden if **either** rule matches.

## Merchant UI

Open the app in Shopify admin (**B2B Hide Shipping** in the sidebar):

1. **Enable B2B shipping rules** — turns the delivery customization on or off
2. **Hide free shipping** — on by default
3. **Hide following shipping** — optional; enter shipping names one per line, e.g.:
   ```
   Free shipping
   Economy
   Local pickup
   ```
4. Click **Save rules**, then enable the app

Settings are stored on the delivery customization metafield (`$app:hide-free-shipping` / `function-configuration`).

## Requirements

- [Shopify CLI](https://shopify.dev/docs/apps/tools/cli/getting-started)
- Node.js 18+
- **Shopify B2B** enabled on the store (company accounts at checkout)
- **Custom apps with Functions** require **Shopify Plus** to activate. To use on non-Plus stores, publish as a [public App Store app](https://shopify.dev/docs/apps/launch/distribution/revenue-share) (~$19 one-time registration)

For local development, use a **Plus development store** with B2B enabled.

## Quick start

```shell
npm install
shopify app dev
```

Press **P** to open the app and install it on your dev store.

## Project structure

```
├── shopify.app.toml              # App config, scopes, display name
├── shared/models/
│   └── delivery-customization.ts # Admin API: enable/disable + save rules
└── extensions/
    ├── app-home/                 # Merchant settings UI (Preact + Polaris web components)
    └── hide-free-shipping/       # Delivery customization function (TypeScript → WASM)
        ├── src/
        │   ├── cart_delivery_options_transform_run.graphql
        │   └── cart_delivery_options_transform_run.ts
        └── input-b2b.json        # Sample input for local function testing
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start local development (`shopify app dev`) |
| `npm run build` | Build all extensions |
| `npm run deploy` | Deploy app version to Shopify |

### Test the function locally

```shell
cd extensions/hide-free-shipping
npm run build
shopify app function run --input=input-b2b.json --export=cart-delivery-options-transform-run
```

### Run function tests

```shell
cd extensions/hide-free-shipping
npm test
```

## How it works

```mermaid
flowchart LR
  A[B2B buyer at checkout] --> B[Delivery Customization Function]
  B --> C{purchasingCompany?}
  C -->|No| D[No changes]
  C -->|Yes| E{Rule match?}
  E -->|Free shipping rule + fee is 0| F[Hide option]
  E -->|Named shipping rule + title match| F
  E -->|No match| D
```

1. Merchant configures rules in **app-home** and enables the customization via the Admin API (`deliveryCustomizationCreate` / `deliveryCustomizationActivation`).
2. At checkout, Shopify runs the **hide-free-shipping** function.
3. The function reads config from the delivery customization metafield and hides matching delivery options for B2B buyers only.

## Access scopes

```toml
write_delivery_customizations, read_delivery_customizations
```

## Resources

- [Delivery Customization Function API](https://shopify.dev/docs/api/functions/latest/delivery-customization)
- [Build a delivery customization function](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-options/build-function)
- [Apps and B2B](https://shopify.dev/docs/apps/build/b2b)
- [About Shopify Functions](https://shopify.dev/docs/apps/build/functions)
