import { convertLatexToMarkup, convertLatexToSpeakableText } from 'mathlive';
import { variableKeys, type CalculatorMemory, type VariableKey } from './calculator-memory';
import { formatMathNotation } from './math-notation';

/**
 * Set up the variable grid and its insert and unset actions.
 * @param memory Calculator memory shared with the keypad.
 * @param onInsert Insert the selected variable reference in the expression.
 * @param onChange Save updates to the stored variables.
 * @return Callback that refreshes the values and actions when the panel is visible.
 */
export function configureVariablesPanel(
  memory: CalculatorMemory, onInsert: (key: VariableKey) => void, onChange: () => void,
): () => void {
  const panel = document.querySelector<HTMLElement>('#panel-symbols')!;
  const list = document.querySelector<HTMLUListElement>('#variable-list')!;
  const template = document.querySelector<HTMLTemplateElement>('#variable-row')!;
  const refreshRows = variableKeys.map(createRow);
  return refresh;

  /** Refresh the visible values and enable actions that can change them. */
  function refresh(): void {
    if (panel.hidden) return;
    for (const refreshRow of refreshRows) refreshRow();
  }

  /**
   * Add a grid item for one of the six variable slots.
   * @param key Variable shown in the item.
   * @return Callback that updates the item from calculator memory.
   */
  function createRow(key: VariableKey): () => void {
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    const slot = row.querySelector<HTMLButtonElement>('.variable-slot')!;
    const value = row.querySelector<HTMLElement>('.variable-value')!;
    const clearButton = row.querySelector<HTMLButtonElement>('.clear-variable')!;
    row.querySelector('.variable-name')!.textContent = key;
    slot.addEventListener('click', insert);
    clearButton.setAttribute('aria-label', `Unset ${key}`);
    clearButton.addEventListener('click', clear);
    list.append(row);
    return refreshRow;

    /** Update the exact-form label and actions for this slot. */
    function refreshRow(): void {
      const entry = memory.variables[key];
      if (entry) {
        value.innerHTML = convertLatexToMarkup(`\\mathsf{${formatMathNotation(entry.exactLatex)}}`, {
          letterShapeStyle: 'upright',
        });
        slot.setAttribute('aria-label', `Insert ${key}, ${convertLatexToSpeakableText(entry.exactLatex)}`);
      } else {
        value.textContent = '–';
        slot.setAttribute('aria-label', `Insert ${key}, unset`);
      }
      value.toggleAttribute('data-unset', !entry);
      clearButton.disabled = entry === undefined;
    }

    /** Insert this slot's variable name into the calculator expression. */
    function insert(): void {
      onInsert(key);
    }

    /** Unset this slot immediately. */
    function clear(): void {
      const hadFocus = document.activeElement === clearButton;
      delete memory.variables[key];
      onChange();
      refreshRow();
      if (hadFocus) slot.focus({ preventScroll: true });
    }
  }
}
