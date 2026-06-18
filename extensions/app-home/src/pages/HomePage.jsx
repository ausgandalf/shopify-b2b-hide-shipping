import {useState, useEffect} from 'preact/hooks';
import {
  DEFAULT_B2B_RULES,
  DEFAULT_NON_B2B_RULES,
  getDeliveryCustomizationSettings,
  parseShippingLines,
  saveDeliveryCustomizationConfig,
  setDeliveryCustomizationEnabled,
  shippingLinesToText,
} from '../../../../shared/models/delivery-customization';

/**
 * @param {{
 *   description: string;
 *   hideFreeShipping: boolean;
 *   hideNamedShipping: boolean;
 *   namedShippingText: string;
 *   isBusy: boolean;
 *   onHideFreeShippingChange: (checked: boolean) => void;
 *   onHideNamedShippingChange: (checked: boolean) => void;
 *   onNamedShippingTextChange: (value: string) => void;
 * }} props
 */
function HideRulesFields({
  description,
  hideFreeShipping,
  hideNamedShipping,
  namedShippingText,
  isBusy,
  onHideFreeShippingChange,
  onHideNamedShippingChange,
  onNamedShippingTextChange,
}) {
  return (
    <s-stack gap="base">
      <s-paragraph>{description}</s-paragraph>
      <s-switch
        label="Hide free shipping"
        checked={hideFreeShipping}
        disabled={isBusy}
        onChange={(event) =>
          onHideFreeShippingChange(
            /** @type {HTMLInputElement} */ (event.target).checked,
          )
        }
        details="Hide delivery options where the shipping fee is $0."
      />
      <s-switch
        label="Hide following shipping"
        checked={hideNamedShipping}
        disabled={isBusy}
        onChange={(event) =>
          onHideNamedShippingChange(
            /** @type {HTMLInputElement} */ (event.target).checked,
          )
        }
        details="Hide delivery options whose titles match the names below."
      />
      <s-text-area
        label="Shipping names"
        value={namedShippingText}
        disabled={isBusy || !hideNamedShipping}
        placeholder={'Free shipping\nEconomy\nLocal pickup'}
        onInput={(event) =>
          onNamedShippingTextChange(
            /** @type {HTMLTextAreaElement} */ (event.target).value,
          )
        }
        details="Enter one shipping name per line. Matching is case-insensitive."
      />
    </s-stack>
  );
}

export default function HomePage() {
  const [enabled, setEnabled] = useState(false);
  const [customizationId, setCustomizationId] = useState(null);
  const [b2bHideFreeShipping, setB2bHideFreeShipping] = useState(
    DEFAULT_B2B_RULES.hideFreeShipping,
  );
  const [b2bHideNamedShipping, setB2bHideNamedShipping] = useState(
    DEFAULT_B2B_RULES.hideNamedShipping,
  );
  const [b2bNamedShippingText, setB2bNamedShippingText] = useState('');
  const [nonB2bHideFreeShipping, setNonB2bHideFreeShipping] = useState(
    DEFAULT_NON_B2B_RULES.hideFreeShipping,
  );
  const [nonB2bHideNamedShipping, setNonB2bHideNamedShipping] = useState(
    DEFAULT_NON_B2B_RULES.hideNamedShipping,
  );
  const [nonB2bNamedShippingText, setNonB2bNamedShippingText] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [error, setError] = useState('');

  const buildConfig = () => ({
    b2b: {
      hideFreeShipping: b2bHideFreeShipping,
      hideNamedShipping: b2bHideNamedShipping,
      hiddenDeliveryOptionTitles: parseShippingLines(b2bNamedShippingText),
    },
    nonB2b: {
      hideFreeShipping: nonB2bHideFreeShipping,
      hideNamedShipping: nonB2bHideNamedShipping,
      hiddenDeliveryOptionTitles: parseShippingLines(nonB2bNamedShippingText),
    },
  });

  const applySettings = (settings) => {
    setEnabled(settings.enabled);
    setCustomizationId(settings.id);
    setB2bHideFreeShipping(settings.b2b.hideFreeShipping);
    setB2bHideNamedShipping(settings.b2b.hideNamedShipping);
    setB2bNamedShippingText(shippingLinesToText(settings.b2b.hiddenDeliveryOptionTitles));
    setNonB2bHideFreeShipping(settings.nonB2b.hideFreeShipping);
    setNonB2bHideNamedShipping(settings.nonB2b.hideNamedShipping);
    setNonB2bNamedShippingText(
      shippingLinesToText(settings.nonB2b.hiddenDeliveryOptionTitles),
    );
  };

  useEffect(() => {
    (async () => {
      try {
        const settings = await getDeliveryCustomizationSettings();
        applySettings(settings);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load settings');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleMasterToggle = async (event) => {
    const nextEnabled = /** @type {HTMLInputElement} */ (event.target).checked;
    setSavingToggle(true);
    setError('');
    setSettingsMessage('');

    try {
      const settings = await setDeliveryCustomizationEnabled(
        nextEnabled,
        buildConfig(),
      );
      applySettings(settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update setting');
      setEnabled(!nextEnabled);
    } finally {
      setSavingToggle(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setError('');
    setSettingsMessage('');

    try {
      const settings = await saveDeliveryCustomizationConfig(buildConfig());
      applySettings(settings);

      if (!settings.id) {
        setSettingsMessage(
          'Saved locally. These rules apply when you enable the app above.',
        );
      } else {
        setSettingsMessage('Hide rules saved.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save hide rules',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const isPlusRequiredError = error.toLowerCase().includes('shopify plus');
  const isBusy = savingToggle || savingSettings;

  return (
    <s-page heading="B2B Hide Shipping">
      <s-section heading="Enable / Disable">
        {loading ? (
          <s-paragraph>Loading…</s-paragraph>
        ) : (
          <s-stack gap="base">
            <s-paragraph>
              Turn the delivery customization on or off for your store.
            </s-paragraph>
            <s-switch
              label="Enable shipping hide rules"
              name="enabled"
              checked={enabled}
              disabled={isBusy}
              onChange={handleMasterToggle}
              details={
                enabled
                  ? 'Active — hide rules run at checkout based on buyer type.'
                  : 'Inactive — no delivery options are hidden.'
              }
            />
          </s-stack>
        )}
      </s-section>

      {!loading && (
        <>
          <s-section heading="B2B customers">
            <HideRulesFields
              description="Rules for buyers checking out as a B2B company account."
              hideFreeShipping={b2bHideFreeShipping}
              hideNamedShipping={b2bHideNamedShipping}
              namedShippingText={b2bNamedShippingText}
              isBusy={isBusy}
              onHideFreeShippingChange={(checked) => {
                setB2bHideFreeShipping(checked);
                setSettingsMessage('');
              }}
              onHideNamedShippingChange={(checked) => {
                setB2bHideNamedShipping(checked);
                setSettingsMessage('');
              }}
              onNamedShippingTextChange={(value) => {
                setB2bNamedShippingText(value);
                setSettingsMessage('');
              }}
            />
          </s-section>

          <s-section heading="Non-B2B customers">
            <HideRulesFields
              description="Rules for regular customers and guests who are not checking out as a B2B company."
              hideFreeShipping={nonB2bHideFreeShipping}
              hideNamedShipping={nonB2bHideNamedShipping}
              namedShippingText={nonB2bNamedShippingText}
              isBusy={isBusy}
              onHideFreeShippingChange={(checked) => {
                setNonB2bHideFreeShipping(checked);
                setSettingsMessage('');
              }}
              onHideNamedShippingChange={(checked) => {
                setNonB2bHideNamedShipping(checked);
                setSettingsMessage('');
              }}
              onNamedShippingTextChange={(value) => {
                setNonB2bNamedShippingText(value);
                setSettingsMessage('');
              }}
            />
          </s-section>

          <s-section>
            <s-stack gap="base">
              <s-button
                variant="primary"
                disabled={isBusy}
                onClick={handleSaveSettings}
              >
                {savingSettings ? 'Saving…' : 'Save rules'}
              </s-button>

              {!customizationId && (
                <s-paragraph>
                  Enable the app above to apply these rules at checkout.
                </s-paragraph>
              )}

              {settingsMessage && (
                <s-banner tone="success" heading="Rules saved">
                  <s-paragraph>{settingsMessage}</s-paragraph>
                </s-banner>
              )}
            </s-stack>
          </s-section>
        </>
      )}

      {error && (
        <s-section>
          <s-banner
            tone="critical"
            heading={isPlusRequiredError ? 'Shopify Plus required' : 'Something went wrong'}
          >
            {isPlusRequiredError ? (
              <s-stack gap="small">
                <s-paragraph>{error}</s-paragraph>
                <s-paragraph>
                  Custom apps that use Shopify Functions only work on Shopify Plus
                  stores. Use a Plus development store to test, or publish as a
                  public app.
                </s-paragraph>
              </s-stack>
            ) : (
              <s-paragraph>{error}</s-paragraph>
            )}
          </s-banner>
        </s-section>
      )}
    </s-page>
  );
}
