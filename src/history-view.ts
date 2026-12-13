import { convertLatexToMarkup, convertLatexToSpeakableText } from 'mathlive';
import type { CalculationHistoryEntry } from './calculation-history';
import { formatMathNotation, styleVariableX } from './math-notation';

/** Controls for updating the calculation history while it is open. */
type HistoryView = { refresh: () => void };

/**
 * Set up the scrolling display and its recall and clear actions.
 * @param history Live list of completed calculations in chronological order.
 * @param onRecall Replace the current expression with the selected input.
 * @param onClear Remove the saved calculation history.
 * @return Controls for keeping an open view current.
 */
export function configureHistoryView(
  history: readonly CalculationHistoryEntry[], onRecall: (expression: string) => void, onClear: () => void,
): HistoryView {
  const calculator = document.querySelector<HTMLElement>('.calculator')!;
  const toggle = document.querySelector<HTMLButtonElement>('#toggle-history')!;
  const panel = document.querySelector<HTMLElement>('#calculation-history')!;
  const scroll = document.querySelector<HTMLElement>('#history-scroll')!;
  const list = document.querySelector<HTMLOListElement>('#history-entries')!;
  const empty = document.querySelector<HTMLElement>('#history-empty')!;
  const clearButton = document.querySelector<HTMLButtonElement>('#clear-history')!;
  const template = document.querySelector<HTMLTemplateElement>('#history-entry')!;

  toggle.addEventListener('click', toggleHistory);
  clearButton.addEventListener('click', clearHistory);
  calculator.addEventListener('keydown', closeOnEscape);
  return { refresh };

  /** Expand or collapse the calculator display without changing its input. */
  function toggleHistory(): void {
    if (panel.hidden) {
      panel.hidden = false;
      calculator.setAttribute('data-history-open', '');
      toggle.setAttribute('aria-expanded', 'true');
      refresh();
      scroll.scrollTop = scroll.scrollHeight;
      toggle.focus({ preventScroll: true });
    } else {
      close();
    }
  }

  /** Restore the calculator view and focus its history toggle. */
  function close(): void {
    panel.hidden = true;
    calculator.removeAttribute('data-history-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus({ preventScroll: true });
  }

  /**
   * Return to the calculator when Escape is pressed in the history view.
   * @param event Keyboard event from the calculator.
   */
  function closeOnEscape(event: KeyboardEvent): void {
    if (panel.hidden || event.key !== 'Escape') return;
    event.preventDefault();
    close();
  }

  /** Update the visible entries while keeping the reader's place in the list. */
  function refresh(): void {
    if (panel.hidden) return;
    const previousTop = scroll.scrollTop;
    const atNewest = scroll.scrollHeight - scroll.clientHeight - previousTop <= 2;
    list.replaceChildren(...history.map(renderEntry));
    empty.hidden = history.length > 0;
    clearButton.disabled = history.length === 0;
    scroll.scrollTop = atNewest ? scroll.scrollHeight : previousTop;
  }

  /** Clear history after confirmation and retain focus on an available control. */
  function clearHistory(): void {
    if (!window.confirm('Clear calculation history?')) return;
    onClear();
    refresh();
    toggle.focus({ preventScroll: true });
  }

  /**
   * Render one calculation with its original input and saved answer format.
   * @param entry Completed calculation to display.
   * @return Row that can recall the expression.
   */
  function renderEntry(entry: CalculationHistoryEntry): HTMLLIElement {
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    const button = row.querySelector('button')!;
    const inputLabel = renderFormula(row.querySelector('.history-expression')!, entry.expression);
    const answerLabel = renderFormula(row.querySelector('.history-answer')!, `\\mathsf{${entry.answer}}`);
    button.setAttribute('aria-label', `Recall ${inputLabel}. Answer ${answerLabel}.`);
    button.addEventListener('click', recall);
    return row;

    /** Close the list and place the selected expression into the editor. */
    function recall(): void {
      close();
      onRecall(entry.expression);
    }
  }
}

/**
 * Render a saved formula and fall back to its LaTeX if it cannot be rendered.
 * @param target Element displaying the formula.
 * @param latex Saved expression or answer to render.
 * @return Text for the entry's accessible label.
 */
function renderFormula(target: HTMLElement, latex: string): string {
  try {
    target.innerHTML = convertLatexToMarkup(formatMathNotation(latex), { letterShapeStyle: 'upright' });
    styleVariableX(target);
    return convertLatexToSpeakableText(latex);
  } catch {
    target.textContent = latex;
    return latex;
  }
}
