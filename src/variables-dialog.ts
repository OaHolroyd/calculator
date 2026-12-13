import { convertLatexToMarkup, convertLatexToSpeakableText } from 'mathlive';
import { variableKeys, type CalculatorMemory, type VariableKey } from './calculator-memory';
import { formatMathNotation } from './math-notation';

/** Controls for opening the variable list and keeping its rows current. */
type VariablesDialog = { open: () => void; refresh: () => void };

/**
 * Set up the variable list and its insert, set, and clear actions.
 * @param memory Calculator memory shared with the keypad.
 * @param onInsert Insert the selected variable reference in the expression.
 * @param onChange Save updates to the stored variables.
 * @return Dialog controls used by the calculator.
 */
export function configureVariablesDialog(
  memory: CalculatorMemory, onInsert: (key: VariableKey) => void, onChange: () => void,
): VariablesDialog {
  const dialog = document.querySelector<HTMLDialogElement>('#variables-dialog')!;
  const list = document.querySelector<HTMLUListElement>('#variable-list')!;
  const template = document.querySelector<HTMLTemplateElement>('#variable-row')!;
  const clearAll = document.querySelector<HTMLButtonElement>('#clear-variables')!;
  const refreshRows = variableKeys.map(createRow);
  clearAll.addEventListener('click', clearAllVariables);
  document.querySelector<HTMLButtonElement>('#close-variables')!.addEventListener('click', close);
  return { open, refresh };

  /** Open the list with the latest values and transfer focus into the dialog. */
  function open(): void {
    dialog.showModal();
    refresh();
  }

  /** Dismiss the list and return to the calculator. */
  function close(): void {
    dialog.close();
  }

  /** Refresh the visible values and enable actions that can change them. */
  function refresh(): void {
    if (!dialog.open) return;
    for (const refreshRow of refreshRows) refreshRow();
    clearAll.disabled = !variableKeys.some(key => memory.variables[key] !== undefined);
  }

  /** Remove all assigned slots after confirmation, leaving Ans available. */
  function clearAllVariables(): void {
    if (!window.confirm('Clear all stored variables?')) return;
    memory.variables = {};
    onChange();
    refresh();
  }

  /**
   * Add a reusable row for one of the six variable slots.
   * @param key Variable shown in the row.
   * @return Callback that updates the row from calculator memory.
   */
  function createRow(key: VariableKey): () => void {
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    const slot = row.querySelector<HTMLButtonElement>('.variable-slot')!;
    const value = row.querySelector<HTMLElement>('.variable-value')!;
    const setButton = row.querySelector<HTMLButtonElement>('.set-variable')!;
    const clearButton = row.querySelector<HTMLButtonElement>('.clear-variable')!;
    row.querySelector('.variable-name')!.textContent = key;
    slot.addEventListener('click', insert);
    setButton.setAttribute('aria-label', `Set ${key} to Ans`);
    setButton.addEventListener('click', set);
    clearButton.setAttribute('aria-label', `Clear ${key}`);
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
        value.textContent = 'Unset';
        slot.setAttribute('aria-label', `Insert ${key}, unset`);
      }
      value.toggleAttribute('data-unset', !entry);
      setButton.disabled = memory.ans === undefined;
      clearButton.disabled = entry === undefined;
    }

    /** Close the list and insert this slot's variable name. */
    function insert(): void {
      close();
      onInsert(key);
    }

    /** Copy the last successful answer into this slot. */
    function set(): void {
      if (!memory.ans) return;
      memory.variables[key] = memory.ans;
      onChange();
      refresh();
    }

    /** Unset this slot immediately. */
    function clear(): void {
      delete memory.variables[key];
      onChange();
      refresh();
    }
  }
}
