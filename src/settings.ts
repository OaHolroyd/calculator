export const settingValues = {
  angleUnit: ['rad', 'deg', 'grad'],
  displayMode: ['frac', 'sci', 'eng', 'dec'],
  precision: [6, 10, 15],
  complexFormat: ['rect', 'polar'],
  timeoutMs: [1000, 5000, 10000, null],
} as const;

/** Calculator preferences and the values available for each one. */
export type CalculatorSettings = {
  [Key in keyof typeof settingValues]: (typeof settingValues)[Key][number];
};

/** Options that change the presentation of a numeric result. */
export type DisplayOptions = Pick<CalculatorSettings, 'displayMode' | 'precision' | 'complexFormat'>;

export const defaultSettings: Readonly<CalculatorSettings> = {
  angleUnit: 'rad',
  displayMode: 'frac',
  precision: 10,
  complexFormat: 'rect',
  timeoutMs: 5000,
};
