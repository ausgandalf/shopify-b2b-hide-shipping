import {useState, useEffect} from 'preact/hooks';
import {
  DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG,
  getDeliveryCustomizationSettings,
  parseShippingLines,
  saveDeliveryCustomizationConfig,
  setDeliveryCustomizationEnabled,
  shippingLinesToText,
} from '../../../../shared/models/delivery-customization';

export default function HomePage() {
  const [enabled, setEnabled] = useState(false);
  const [customizationId, setCustomizationId] = useState(null);
  const [hideFreeShipping, setHideFreeShipping] = useState(
    DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG.hideFreeShipping,
  );
  const [hideNamedShipping, setHideNamedShipping] = useState(
    DEFAULT_DELIVERY_CUSTOMIZATION_CONFIG.hideNamedShipping,
  );
  const [namedShippingText, setNamedShippingText] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [error, setError] = useState('');

  const buildConfig = () => ({
    hideFreeShipping,
    hideNamedShipping,
    hiddenDeliveryOptionTitles: parseShippingLines(namedShippingText),
  });

  const applySettings = (settings) => {
    setEnabled(settings.enabled);
    setCustomizationId(settings.id);
    setHideFreeShipping(settings.hideFreeShipping);
    setHideNamedShipping(settings.hideNamedShipping);
    setNamedShippingText(shippingLinesToText(settings.hiddenDeliveryOptionTitles));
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
      <s-section heading="Delivery customization">
        {loading ? (
          <s-paragraph>Loading…</s-paragraph>
        ) : (
          <s-stack gap="base">
            <s-paragraph>
              When enabled, the hide rules below apply at checkout for B2B
              company accounts only. Regular customers are not affected.
            </s-paragraph>
            <s-switch
              label="Enable B2B shipping rules"
              name="enabled"
              checked={enabled}
              disabled={isBusy}
              onChange={handleMasterToggle}
              details={
                enabled
                  ? 'Active — hide rules run for B2B buyers at checkout.'
                  : 'Inactive — no shipping options are hidden.'
              }
            />
          </s-stack>
        )}
      </s-section>

      {!loading && (
        <s-section heading="Hide rules">
          <s-stack gap="base">
            <s-switch
              label="Hide free shipping"
              name="hideFreeShipping"
              checked={hideFreeShipping}
              disabled={isBusy}
              onChange={(event) => {
                setHideFreeShipping(
                  /** @type {HTMLInputElement} */ (event.target).checked,
                );
                setSettingsMessage('');
              }}
              details="Hide delivery options where the shipping fee is $0."
            />

            <s-switch
              label="Hide following shipping"
              name="hideNamedShipping"
              checked={hideNamedShipping}
              disabled={isBusy}
              onChange={(event) => {
                setHideNamedShipping(
                  /** @type {HTMLInputElement} */ (event.target).checked,
                );
                setSettingsMessage('');
              }}
              details="Hide delivery options whose titles match the names below."
            />

            <s-text-area
              label="Shipping names"
              name="namedShippingText"
              value={namedShippingText}
              disabled={isBusy || !hideNamedShipping}
              placeholder={'Free shipping\nEconomy\nLocal pickup'}
              onInput={(event) => {
                setNamedShippingText(
                  /** @type {HTMLTextAreaElement} */ (event.target).value,
                );
                setSettingsMessage('');
              }}
              details="Enter one shipping name per line. Matching is case-insensitive."
            />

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
