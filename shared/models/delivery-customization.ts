const FUNCTION_HANDLE = "hide-free-shipping";
const CUSTOMIZATION_TITLE = "B2B Hide Shipping";
export const CONFIG_NAMESPACE = "$app:hide-free-shipping";
export const CONFIG_KEY = "function-configuration";

export interface ShippingHideRules {
  hideFreeShipping: boolean;
  hideNamedShipping: boolean;
  hiddenDeliveryOptionTitles: string[];
}

export interface DeliveryCustomizationConfig {
  b2b: ShippingHideRules;
  nonB2b: ShippingHideRules;
}

export interface DeliveryCustomizationSettings
  extends DeliveryCustomizationConfig {
  id: string | null;
  enabled: boolean;
}

export const DEFAULT_B2B_RULES: ShippingHideRules = {
  hideFreeShipping: true,
  hideNamedShipping: false,
  hiddenDeliveryOptionTitles: [],
};

export const DEFAULT_NON_B2B_RULES: ShippingHideRules = {
  hideFreeShipping: false,
  hideNamedShipping: false,
  hiddenDeliveryOptionTitles: [],
};

export const DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG: DeliveryCustomizationConfig =
  {
    b2b: { ...DEFAULT_B2B_RULES },
    nonB2b: { ...DEFAULT_NON_B2B_RULES },
  };

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

function gqlFetch<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<GraphQLResponse<T>> {
  return fetch("shopify:admin/api/2026-07/graphql.json", {
    method: "POST",
    body: JSON.stringify({ query, variables }),
  }).then((r) => r.json());
}

function formatUserErrors(
  userErrors: Array<{ field?: string[] | null; message: string }> = [],
): string {
  if (!userErrors.length) return "Unknown error";
  return userErrors.map((e) => e.message).join(", ");
}

export function parseShippingLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function shippingLinesToText(titles: string[]): string {
  return titles.join("\n");
}

function parseRulesSection(
  value: unknown,
  defaults: ShippingHideRules,
): ShippingHideRules {
  if (!value || typeof value !== "object") {
    return { ...defaults };
  }

  const section = value as Record<string, unknown>;
  const hiddenDeliveryOptionTitles = Array.isArray(
    section.hiddenDeliveryOptionTitles,
  )
    ? section.hiddenDeliveryOptionTitles
        .filter((title): title is string => typeof title === "string")
        .map((title) => title.trim())
        .filter(Boolean)
    : defaults.hiddenDeliveryOptionTitles;

  return {
    hideFreeShipping:
      typeof section.hideFreeShipping === "boolean"
        ? section.hideFreeShipping
        : defaults.hideFreeShipping,
    hideNamedShipping:
      typeof section.hideNamedShipping === "boolean"
        ? section.hideNamedShipping
        : defaults.hideNamedShipping,
    hiddenDeliveryOptionTitles,
  };
}

function isLegacyFlatConfig(value: Record<string, unknown>): boolean {
  return (
    "hideFreeShipping" in value ||
    "hideNamedShipping" in value ||
    "hiddenDeliveryOptionTitles" in value
  );
}

export function parseDeliveryCustomizationConfig(
  jsonValue: unknown,
): DeliveryCustomizationConfig {
  if (!jsonValue || typeof jsonValue !== "object") {
    return {
      b2b: { ...DEFAULT_B2B_RULES },
      nonB2b: { ...DEFAULT_NON_B2B_RULES },
    };
  }

  const value = jsonValue as Record<string, unknown>;

  if (isLegacyFlatConfig(value) && !("b2b" in value)) {
    return {
      b2b: parseRulesSection(value, DEFAULT_B2B_RULES),
      nonB2b: { ...DEFAULT_NON_B2B_RULES },
    };
  }

  return {
    b2b: parseRulesSection(value.b2b, DEFAULT_B2B_RULES),
    nonB2b: parseRulesSection(value.nonB2b, DEFAULT_NON_B2B_RULES),
  };
}

function normalizeRules(rules: ShippingHideRules): ShippingHideRules {
  return {
    hideFreeShipping: rules.hideFreeShipping,
    hideNamedShipping: rules.hideNamedShipping,
    hiddenDeliveryOptionTitles: rules.hiddenDeliveryOptionTitles
      .map((title) => title.trim())
      .filter(Boolean),
  };
}

function normalizeConfig(
  config: DeliveryCustomizationConfig,
): DeliveryCustomizationConfig {
  return {
    b2b: normalizeRules(config.b2b),
    nonB2b: normalizeRules(config.nonB2b),
  };
}

function sectionHasActiveRule(rules: ShippingHideRules): boolean {
  return (
    rules.hideFreeShipping ||
    (rules.hideNamedShipping && rules.hiddenDeliveryOptionTitles.length > 0)
  );
}

function validateRulesSection(
  rules: ShippingHideRules,
  sectionLabel: string,
): void {
  if (rules.hideNamedShipping && !rules.hiddenDeliveryOptionTitles.length) {
    throw new Error(
      `Add at least one shipping name for ${sectionLabel} when hiding named shipping options.`,
    );
  }
}

function validateConfig(config: DeliveryCustomizationConfig): void {
  validateRulesSection(config.b2b, "B2B customers");
  validateRulesSection(config.nonB2b, "non-B2B customers");

  if (!sectionHasActiveRule(config.b2b) && !sectionHasActiveRule(config.nonB2b)) {
    throw new Error(
      "Turn on at least one hide rule for B2B or non-B2B customers.",
    );
  }
}

function configMetafield(config: DeliveryCustomizationConfig) {
  return {
    namespace: CONFIG_NAMESPACE,
    key: CONFIG_KEY,
    type: "json",
    value: JSON.stringify(config),
  };
}

function settingsFromCustomization(
  customization: {
    id: string;
    enabled: boolean;
    metafield: { jsonValue: unknown } | null;
  } | null,
): DeliveryCustomizationSettings {
  if (!customization) {
    return {
      id: null,
      enabled: false,
      ...DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG,
    };
  }

  const config = parseDeliveryCustomizationConfig(
    customization.metafield?.jsonValue,
  );

  return {
    id: customization.id,
    enabled: customization.enabled,
    ...config,
  };
}

export async function getDeliveryCustomizationSettings(): Promise<DeliveryCustomizationSettings> {
  const json = await gqlFetch<{
    shopifyFunctions: {
      nodes: Array<{ id: string; handle: string }>;
    };
    deliveryCustomizations: {
      nodes: Array<{
        id: string;
        enabled: boolean;
        functionId: string;
        metafield: { jsonValue: unknown } | null;
      }>;
    };
  }>(
    `#graphql
    query DeliveryCustomizationSettings {
      shopifyFunctions(first: 25, apiType: "delivery_customization") {
        nodes {
          id
          handle
        }
      }
      deliveryCustomizations(first: 25) {
        nodes {
          id
          enabled
          functionId
          metafield(namespace: "${CONFIG_NAMESPACE}", key: "${CONFIG_KEY}") {
            jsonValue
          }
        }
      }
    }`,
  );

  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join(", "));
  }

  const functionId = json.data?.shopifyFunctions.nodes.find(
    (fn) => fn.handle === FUNCTION_HANDLE,
  )?.id;

  if (!functionId) {
    return settingsFromCustomization(null);
  }

  const customization =
    json.data?.deliveryCustomizations.nodes.find(
      (node) => node.functionId === functionId,
    ) ?? null;

  return settingsFromCustomization(customization);
}

export async function saveDeliveryCustomizationConfig(
  config: DeliveryCustomizationConfig,
): Promise<DeliveryCustomizationSettings> {
  const normalizedConfig = normalizeConfig(config);
  validateConfig(normalizedConfig);

  const current = await getDeliveryCustomizationSettings();

  if (!current.id) {
    return {
      ...current,
      ...normalizedConfig,
    };
  }

  const json = await gqlFetch<{
    deliveryCustomizationUpdate: {
      deliveryCustomization: { id: string; enabled: boolean } | null;
      userErrors: Array<{ field?: string[] | null; message: string }>;
    };
  }>(
    `#graphql
    mutation UpdateDeliveryCustomizationConfig(
      $id: ID!
      $input: DeliveryCustomizationInput!
    ) {
      deliveryCustomizationUpdate(id: $id, deliveryCustomization: $input) {
        deliveryCustomization {
          id
          enabled
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      id: current.id,
      input: {
        metafields: [configMetafield(normalizedConfig)],
      },
    },
  );

  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join(", "));
  }

  const result = json.data?.deliveryCustomizationUpdate;
  if (result?.userErrors?.length) {
    throw new Error(formatUserErrors(result.userErrors));
  }

  return {
    id: current.id,
    enabled: current.enabled,
    ...normalizedConfig,
  };
}

export async function setDeliveryCustomizationEnabled(
  enabled: boolean,
  config: DeliveryCustomizationConfig = DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG,
): Promise<DeliveryCustomizationSettings> {
  const normalizedConfig = normalizeConfig(
    parseDeliveryCustomizationConfig(config),
  );

  if (enabled) {
    validateConfig(normalizedConfig);
  }

  const current = await getDeliveryCustomizationSettings();

  if (!current.id) {
    if (!enabled) {
      return {
        ...current,
        ...normalizedConfig,
      };
    }

    const json = await gqlFetch<{
      deliveryCustomizationCreate: {
        deliveryCustomization: { id: string; enabled: boolean } | null;
        userErrors: Array<{ field?: string[] | null; message: string }>;
      };
    }>(
      `#graphql
      mutation CreateDeliveryCustomization($input: DeliveryCustomizationInput!) {
        deliveryCustomizationCreate(deliveryCustomization: $input) {
          deliveryCustomization {
            id
            enabled
          }
          userErrors {
            field
            message
          }
        }
      }`,
      {
        input: {
          title: CUSTOMIZATION_TITLE,
          enabled: true,
          functionHandle: FUNCTION_HANDLE,
          metafields: [configMetafield(normalizedConfig)],
        },
      },
    );

    if (json.errors?.length) {
      throw new Error(json.errors.map((e) => e.message).join(", "));
    }

    const result = json.data?.deliveryCustomizationCreate;
    if (result?.userErrors?.length) {
      throw new Error(formatUserErrors(result.userErrors));
    }

    const customization = result?.deliveryCustomization;
    if (!customization) {
      throw new Error("Failed to create delivery customization");
    }

    return {
      id: customization.id,
      enabled: customization.enabled,
      ...normalizedConfig,
    };
  }

  const json = await gqlFetch<{
    deliveryCustomizationActivation: {
      ids: string[];
      userErrors: Array<{ field?: string[] | null; message: string }>;
    };
  }>(
    `#graphql
    mutation ActivateDeliveryCustomization($enabled: Boolean!, $ids: [ID!]!) {
      deliveryCustomizationActivation(enabled: $enabled, ids: $ids) {
        ids
        userErrors {
          field
          message
        }
      }
    }`,
    { enabled, ids: [current.id] },
  );

  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join(", "));
  }

  const result = json.data?.deliveryCustomizationActivation;
  if (result?.userErrors?.length) {
    throw new Error(formatUserErrors(result.userErrors));
  }

  return {
    id: current.id,
    enabled,
    b2b: current.b2b,
    nonB2b: current.nonB2b,
  };
}

export type DeliveryCustomizationStatus = Pick<
  DeliveryCustomizationSettings,
  "id" | "enabled"
>;

export async function getDeliveryCustomizationStatus(): Promise<DeliveryCustomizationStatus> {
  const settings = await getDeliveryCustomizationSettings();
  return { id: settings.id, enabled: settings.enabled };
}
