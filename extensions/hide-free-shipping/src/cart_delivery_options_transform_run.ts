import type {
  CartDeliveryOptionsTransformRunInput,
  CartDeliveryOptionsTransformRunResult,
} from "../generated/api";

const NO_CHANGES: CartDeliveryOptionsTransformRunResult = {
  operations: [],
};

type ShippingHideRules = {
  hideFreeShipping?: boolean;
  hideNamedShipping?: boolean;
  hiddenDeliveryOptionTitles?: string[];
};

type Configuration = {
  b2b?: ShippingHideRules;
  nonB2b?: ShippingHideRules;
  hideFreeShipping?: boolean;
  hideNamedShipping?: boolean;
  hiddenDeliveryOptionTitles?: string[];
};

const DEFAULT_B2B_RULES: ShippingHideRules = {
  hideFreeShipping: true,
  hideNamedShipping: false,
  hiddenDeliveryOptionTitles: [],
};

const DEFAULT_NON_B2B_RULES: ShippingHideRules = {
  hideFreeShipping: false,
  hideNamedShipping: false,
  hiddenDeliveryOptionTitles: [],
};

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

function shouldHideByTitle(
  optionTitle: string | null | undefined,
  hiddenTitles: string[],
): boolean {
  if (!optionTitle || !hiddenTitles.length) return false;

  const normalizedOptionTitle = normalizeTitle(optionTitle);
  return hiddenTitles.some((hiddenTitle) => {
    const normalizedHiddenTitle = normalizeTitle(hiddenTitle);
    return normalizedOptionTitle.includes(normalizedHiddenTitle);
  });
}

function isFreeShipping(amount: string | null | undefined): boolean {
  const parsed = parseFloat(amount ?? "");
  return parsed === 0;
}

function resolveRules(
  section: ShippingHideRules | undefined,
  defaults: ShippingHideRules,
): Required<ShippingHideRules> {
  return {
    hideFreeShipping: section?.hideFreeShipping ?? defaults.hideFreeShipping ?? false,
    hideNamedShipping: section?.hideNamedShipping ?? defaults.hideNamedShipping ?? false,
    hiddenDeliveryOptionTitles:
      section?.hiddenDeliveryOptionTitles ?? defaults.hiddenDeliveryOptionTitles ?? [],
  };
}

function rulesForBuyer(
  configuration: Configuration,
  isB2B: boolean,
): Required<ShippingHideRules> {
  const isLegacyFlatConfig =
    ("hideFreeShipping" in configuration ||
      "hideNamedShipping" in configuration ||
      "hiddenDeliveryOptionTitles" in configuration) &&
    !configuration.b2b &&
    !configuration.nonB2b;

  if (isLegacyFlatConfig) {
    return isB2B
      ? resolveRules(configuration, DEFAULT_B2B_RULES)
      : resolveRules(undefined, DEFAULT_NON_B2B_RULES);
  }

  return isB2B
    ? resolveRules(configuration.b2b, DEFAULT_B2B_RULES)
    : resolveRules(configuration.nonB2b, DEFAULT_NON_B2B_RULES);
}

function sectionHasActiveRule(rules: Required<ShippingHideRules>): boolean {
  return (
    rules.hideFreeShipping ||
    (rules.hideNamedShipping && rules.hiddenDeliveryOptionTitles.length > 0)
  );
}

function shouldHideOption(
  option: {
    title?: string | null;
    cost?: { amount?: string | null } | null;
  },
  rules: Required<ShippingHideRules>,
): boolean {
  if (rules.hideFreeShipping && isFreeShipping(option.cost?.amount)) {
    return true;
  }

  if (
    rules.hideNamedShipping &&
    shouldHideByTitle(option.title, rules.hiddenDeliveryOptionTitles)
  ) {
    return true;
  }

  return false;
}

export function cartDeliveryOptionsTransformRun(
  input: CartDeliveryOptionsTransformRunInput,
): CartDeliveryOptionsTransformRunResult {
  const configuration: Configuration =
    input?.deliveryCustomization?.metafield?.jsonValue ?? {};

  const isB2B = Boolean(input.cart?.buyerIdentity?.purchasingCompany);
  const rules = rulesForBuyer(configuration, isB2B);

  if (!sectionHasActiveRule(rules)) return NO_CHANGES;

  const operations: CartDeliveryOptionsTransformRunResult["operations"] = [];

  for (const group of input.cart?.deliveryGroups ?? []) {
    for (const option of group.deliveryOptions ?? []) {
      if (shouldHideOption(option, rules)) {
        operations.push({
          deliveryOptionHide: {
            deliveryOptionHandle: option.handle,
          },
        });
      }
    }
  }

  return { operations };
}
