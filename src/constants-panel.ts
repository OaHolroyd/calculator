import { convertLatexToMarkup } from 'mathlive';
import { formatMathNotation } from './math-notation';
import { scientificConstants } from './scientific-constants';

/**
 * Render the constant picker and connect search and symbol insertion.
 * @param onInsert Insert the selected constant's LaTeX into the expression.
 */
export function configureConstantsPanel(onInsert: (latex: string) => void): void {
  const calculator = document.querySelector<HTMLElement>('.calculator')!;
  const search = document.querySelector<HTMLInputElement>('#constant-search')!;
  const list = document.querySelector<HTMLUListElement>('#constant-list')!;
  const empty = document.querySelector<HTMLElement>('#no-constants')!;
  const template = document.querySelector<HTMLTemplateElement>('#constant-row')!;
  const rows = scientificConstants.map(createRow);

  search.addEventListener('input', filter);
  search.addEventListener('focus', fitSearchViewport);
  search.addEventListener('blur', fitSearchViewport);
  window.visualViewport?.addEventListener('resize', fitSearchViewport);

  /**
   * Build a constant row and its searchable text.
   * @param constant Bundled symbol and name for this row.
   * @param index Position in the catalog, used to identify the unit description.
   * @return Row and normalized search text.
   */
  function createRow(constant: (typeof scientificConstants)[number], index: number): { row: HTMLLIElement; keywords: string } {
    const { latex, name, symbol, unit, aliases = '' } = constant;
    const displayLatex = formatMathNotation(latex);
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    row.querySelector('.constant-symbol')!.innerHTML = convertLatexToMarkup(`\\mathsf{${displayLatex}}`, {
      letterShapeStyle: 'upright',
    });
    row.querySelector('.constant-name')!.textContent = name;
    const button = row.querySelector('button')!;
    if (unit) {
      const unitLabel = row.querySelector<HTMLElement>('.constant-unit')!;
      unitLabel.textContent = unit;
      unitLabel.id = 'constant-unit-' + index;
      button.setAttribute('aria-describedby', unitLabel.id);
    }
    button.addEventListener('click', insert);
    list.append(row);
    return { row, keywords: normalizeSearch(`${symbol} ${name} ${aliases}`) };

    /** Insert the selected constant, leaving the search field. */
    function insert(): void {
      onInsert(displayLatex);
    }
  }

  /** Filter rows by case-insensitive words from their names, symbols, or aliases. */
  function filter(): void {
    const words = normalizeSearch(search.value).split(/\s+/);
    let hasMatch = false;
    for (const { row, keywords } of rows) {
      row.hidden = !words.every(word => keywords.includes(word));
      hasMatch ||= !row.hidden;
    }
    empty.hidden = hasMatch;
    list.hidden = !hasMatch;
    list.scrollTop = 0;
  }

  /** Keep search results above the on-screen keyboard when it reduces the visible viewport. */
  function fitSearchViewport(): void {
    const height = window.visualViewport?.height;
    if (document.activeElement === search && height !== undefined && height < window.innerHeight) {
      calculator.style.setProperty('--calculator-visible-height', `${height}px`);
    } else {
      calculator.style.removeProperty('--calculator-visible-height');
    }
  }
}

/**
 * Allow names and aliases to match across accents, apostrophes, and dash styles.
 * @param text User input, a constant name, or a symbol.
 * @return Search text with consistent case and punctuation.
 */
function normalizeSearch(text: string): string {
  return text.normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .replace(/['’]/g, '')
    .replace(/\p{Dash_Punctuation}/gu, ' ')
    .trim()
    .toLowerCase();
}
