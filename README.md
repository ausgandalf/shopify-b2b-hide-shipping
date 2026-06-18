# B2B Hide Shipping

A lightweight Shopify app that hides selected delivery options at checkout based on buyer type. Configure separate hide rules for **B2B company accounts** and **non-B2B customers** (guests and regular shoppers).

Built as an [extension-only app](https://shopify.dev/docs/apps/build/cli-for-apps/app-structure#extension-only-apps) — no custom server. The admin UI uses [Direct API access](https://shopify.dev/docs/api/app-home#direct-api-access), and checkout logic runs as a [Delivery Customization Function](https://shopify.dev/docs/api/functions/latest/delivery-customization).

## What it does

At checkout, the function detects whether the buyer is checking out as a **B2B company** (`purchasingCompany` is present) and applies the matching rule set. Each buyer type supports two independent hide rules:

| Rule | Behavior |
|------|----------|
| **Hide free shipping** | Hides options where the shipping fee is **$0** |
| **Hide following shipping** | Hides options whose title matches names listed in a textarea (**one name per line**, case-insensitive partial match) |

Both rules can be enabled together within a buyer-type section. An option is hidden if **either** rule matches.

**Defaults:** B2B buyers have "hide free shipping" on by default; non-B2B buyers have no rules active until you configure them.

## Merchant UI

Open the app in Shopify admin (**B2B Hide Shipping** in the sidebar):

1. **Enable shipping hide rules** — turns the delivery customization on or off
2. **B2B customers** — configure hide rules for company-account checkouts
3. **Non-B2B customers** — configure hide rules for guests and regular customers
4. Click **Save rules**

Example shipping names (one per line):

```
Free shipping
Economy
Local pickup
```

Settings are stored on the delivery customization metafield (`$app:hide-free-shipping` / `function-configuration`).

## Requirements

- [Shopify CLI](https://shopify.dev/docs/apps/tools/cli/getting-started)
- Node.js 18+
- **Shopify B2B** enabled on the store if you want to test company-account checkouts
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
    │   └── src/
    │       ├── AppHome.jsx       # Router (home + 404)
    │       └── pages/
    │           ├── HomePage.jsx  # Enable toggle + B2B / non-B2B rule forms
    │           └── NotFoundPage.jsx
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
  A[Buyer at checkout] --> B[Delivery Customization Function]
  B --> C{purchasingCompany?}
  C -->|Yes| D[Apply B2B rules]
  C -->|No| E[Apply non-B2B rules]
  D --> F{Rule match?}
  E --> F
  F -->|Free shipping rule + fee is 0| G[Hide option]
  F -->|Named shipping rule + title match| G
  F -->|No match| H[No change]
```

1. Merchant configures B2B and non-B2B rules in **app-home** and enables the customization via the Admin API (`deliveryCustomizationCreate` / `deliveryCustomizationActivation`).
2. At checkout, Shopify runs the **hide-free-shipping** function.
3. The function reads config from the delivery customization metafield, selects the rule set for the current buyer type, and hides matching delivery options.

## Access scopes

```toml
write_delivery_customizations, read_delivery_customizations
```

## Resources

- [Delivery Customization Function API](https://shopify.dev/docs/api/functions/latest/delivery-customization)
- [Build a delivery customization function](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-options/build-function)
- [Apps and B2B](https://shopify.dev/docs/apps/build/b2b)
- [About Shopify Functions](https://shopify.dev/docs/apps/build/functions)
