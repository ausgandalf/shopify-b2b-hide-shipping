const FUNCTION_HANDLE = "hide-free-shipping";
const CUSTOMIZATION_TITLE = "Hide free shipping for B2B";
export const CONFIG_NAMESPACE = "$app:hide-free-shipping";
export const CONFIG_KEY = "function-configuration";

export interface DeliveryCustomizationConfig {
  hideFreeShipping: boolean;
  hideNamedShipping: boolean;
  hiddenDeliveryOptionTitles: string[];
}

export interface DeliveryCustomizationSettings
  extends DeliveryCustomizationConfig {
  id: string | null;
  enabled: boolean;
}

export const DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG: DeliveryCustomizationConfig =
  {
    hideFreeShipping: true,
    hideNamedShipping: false,
    hiddenDeliveryOptionTitles: [],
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

export function parseDeliveryCustomizationConfig(
  jsonValue: unknown,
): DeliveryCustomizationConfig {
  if (!jsonValue || typeof jsonValue !== "object") {
    return { ...DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG };
  }

  const value = jsonValue as Record<string, unknown>;
  const titles = Array.isArray(value.hiddenDeliveryOptionTitles)
    ? value.hiddenDeliveryOptionTitles
        .filter((title): title is string => typeof title === "string")
        .map((title) => title.trim())
        .filter(Boolean)
    : DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG.hiddenDeliveryOptionTitles;

  return {
    hideFreeShipping:
      typeof value.hideFreeShipping === "boolean"
        ? value.hideFreeShipping
        : DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG.hideFreeShipping,
    hideNamedShipping:
      typeof value.hideNamedShipping === "boolean"
        ? value.hideNamedShipping
        : DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG.hideNamedShipping,
    hiddenDeliveryOptionTitles: titles,
  };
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

function validateConfig(config: DeliveryCustomizationConfig): void {
  if (config.hideNamedShipping && !config.hiddenDeliveryOptionTitles.length) {
    throw new Error(
      "Add at least one shipping name on its own line when hiding named shipping options.",
    );
  }

  if (!config.hideFreeShipping && !config.hideNamedShipping) {
    throw new Error(
      "Turn on at least one hide rule: free shipping or named shipping.",
    );
  }
}

export async function saveDeliveryCustomizationConfig(
  config: DeliveryCustomizationConfig,
): Promise<DeliveryCustomizationSettings> {
  const normalizedConfig: DeliveryCustomizationConfig = {
    hideFreeShipping: config.hideFreeShipping,
    hideNamedShipping: config.hideNamedShipping,
    hiddenDeliveryOptionTitles: config.hiddenDeliveryOptionTitles
      .map((title) => title.trim())
      .filter(Boolean),
  };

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
  const normalizedConfig = parseDeliveryCustomizationConfig(config);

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
    ...current,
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
