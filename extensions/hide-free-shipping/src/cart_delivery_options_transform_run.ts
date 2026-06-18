import type {
  CartDeliveryOptionsTransformRunInput,
  CartDeliveryOptionsTransformRunResult,
} from "../generated/api";

const NO_CHANGES: CartDeliveryOptionsTransformRunResult = {
  operations: [],
};

type Configuration = {
  hideFreeShipping?: boolean;
  hideNamedShipping?: boolean;
  hiddenDeliveryOptionTitles?: string[];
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

function shouldHideOption(
  option: {
    title?: string | null;
    cost?: { amount?: string | null } | null;
  },
  config: Configuration,
): boolean {
  const hideFreeShipping = config.hideFreeShipping ?? true;
  const hideNamedShipping = config.hideNamedShipping ?? false;
  const hiddenTitles = config.hiddenDeliveryOptionTitles ?? [];

  if (hideFreeShipping && isFreeShipping(option.cost?.amount)) {
    return true;
  }

  if (hideNamedShipping && shouldHideByTitle(option.title, hiddenTitles)) {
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
  if (!isB2B) return NO_CHANGES;

  const operations: CartDeliveryOptionsTransformRunResult["operations"] = [];

  for (const group of input.cart?.deliveryGroups ?? []) {
    for (const option of group.deliveryOptions ?? []) {
      if (shouldHideOption(option, configuration)) {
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
