import { defaultSettings, settingValues, type CalculatorSettings } from './settings';

/** Preference associated with a button in the settings bar. */
export type SettingKey = keyof CalculatorSettings;

const storageKey = 'calculator.settings';
const settingKeys = Object.keys(settingValues) as SettingKey[];
const controls = {
  angleUnit: {
    id: 'angle-unit', name: 'Angle unit', labels: ['RAD', 'DEG', 'GRAD'],
    descriptions: ['radians', 'degrees', 'gradians'],
  },
  displayMode: {
    id: 'display-mode', name: 'Display mode', labels: ['FRAC', 'SCI', 'ENG', 'DEC'],
    descriptions: ['exact or fraction', 'scientific', 'engineering', 'decimal'],
  },
  precision: {
    id: 'display-precision', name: 'Display precision', labels: ['6 sig', '10 sig', '15 sig'],
    descriptions: ['6 significant digits', '10 significant digits', '15 significant digits'],
  },
  complexFormat: {
    id: 'complex-format', name: 'Complex format', labels: ['RECT', 'POLAR'],
    descriptions: ['rectangular', 'polar'],
  },
  timeoutMs: {
    id: 'computation-timeout', name: 'Calculation timeout', labels: ['1s', '5s', '10s', '∞'],
    descriptions: ['1 second', '5 seconds', '10 seconds', 'unlimited'],
  },
} satisfies Record<SettingKey, { id: string; name: string; labels: string[]; descriptions: string[] }>;

/**
 * Restore recognized preferences from local storage and fill in defaults.
 * @return Settings safe to use when storage is unavailable or has invalid values.
 */
function loadSettings(): CalculatorSettings {
  try {
    const saved: Partial<Record<SettingKey, unknown>> = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {};
    return Object.fromEntries(settingKeys.map(readSetting)) as CalculatorSettings;

    /**
     * Keep the stored value only if it is still in the setting's cycle.
     * @param key Preference to restore.
     * @return A setting key and value for the restored settings object.
     */
    function readSetting(key: SettingKey): [SettingKey, CalculatorSettings[SettingKey]] {
      const value = settingValues[key].find(option => option === saved[key]);
      return [key, value === undefined ? defaultSettings[key] : value];
    }
  } catch {
    return { ...defaultSettings };
  }
}

/**
 * Render the settings buttons and notify the calculator when one changes.
 * @param onChange Callback receiving the new settings and the changed key.
 * @return Initial settings read from storage or supplied by the defaults.
 */
export function configureSettingsBar(onChange: (settings: CalculatorSettings, key: SettingKey) => void): CalculatorSettings {
  let settings = loadSettings();
  const bar = document.querySelector<HTMLElement>('#calculator-settings')!;
  bar.append(...settingKeys.map(createButton));
  return settings;

  /**
   * Create a button that cycles through the values of one setting.
   * @param key Preference the button controls.
   * @return Button with the current value and an accessible description.
   */
  function createButton(key: SettingKey): HTMLButtonElement {
    const values = settingValues[key];
    const { id, name, labels, descriptions } = controls[key];
    const button = document.createElement('button');
    let index = values.findIndex(value => value === settings[key]);
    button.id = id;
    button.type = 'button';
    renderValue();
    button.addEventListener('click', cycle);
    return button;

    /** Advance this setting, saving it locally when storage is available. */
    function cycle(): void {
      index = (index + 1) % values.length;
      settings = { ...settings, [key]: values[index] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(settings));
      } catch {
        // The buttons still work for this session when storage is unavailable.
      }
      renderValue();
      onChange(settings, key);
    }

    /** Show the active value and announce the next value available on tap. */
    function renderValue(): void {
      const label = labels[index];
      const next = descriptions[(index + 1) % values.length];
      button.textContent = label;
      button.setAttribute('aria-label', `${name}, ${label} (${descriptions[index]}). Switch to ${next}.`);
    }
  }
}
