import { convertLatexToAsciiMath, type MathfieldElement } from 'mathlive';

const holdDurationMs = 500;
const holdMovementLimit = 10;
const asciiSymbols: Readonly<Record<string, string>> = {
  '−': '-', '×': '*', '÷': '/', '≈': '~=', '≠': '!=', '≤': '<=', '≥': '>=',
  '±': '+/-', '∓': '-/+', '∠': ' angle ', '°': ' deg', '∞': 'inf',
  'ℓ': 'ell', 'ℏ': 'hbar', 'ℜ': 'Re', 'ℑ': 'Im', 'ⅈ': 'i',
};

/**
 * Copy a rendered answer when the user releases a hold or uses a keyboard shortcut.
 * @param result Read-only mathfield containing the currently formatted answer.
 * @param showFeedback Report whether the clipboard write succeeded.
 */
export function configureAnswerCopy(result: MathfieldElement, showFeedback: (copied: boolean) => void): void {
  let hold: { id: number; x: number; y: number; startedAt: number } | undefined;
  let copyRequest = 0;

  result.addEventListener('pointerdown', startHold, { capture: true, passive: true });
  document.addEventListener('pointermove', moveHold, { capture: true, passive: true });
  document.addEventListener('pointerup', finishHold, { capture: true, passive: true });
  document.addEventListener('pointercancel', cancelHold, { capture: true, passive: true });
  result.addEventListener('contextmenu', handleContextMenu, { capture: true });
  result.addEventListener('keydown', handleKey, { capture: true });
  new MutationObserver(resetCopy).observe(result, { attributeFilter: ['data-answer-latex'] });

  /**
   * Start measuring a primary press on a nonempty answer.
   * @param event Pointer that began the press.
   */
  function startHold(event: PointerEvent): void {
    hold = undefined;
    if (event.button !== 0 || !event.isPrimary || !result.dataset.answerLatex) return;
    hold = { id: event.pointerId, x: event.clientX, y: event.clientY, startedAt: event.timeStamp };
  }

  /**
   * Cancel a hold if the pointer moves far enough to be a scroll or drag.
   * @param event Pointer that moved.
   */
  function moveHold(event: PointerEvent): void {
    if (hold?.id === event.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > holdMovementLimit) {
      hold = undefined;
    }
  }

  /**
   * Copy on release to keep the clipboard write within the user's touch gesture.
   * @param event Pointer released after a possible hold.
   */
  function finishHold(event: PointerEvent): void {
    moveHold(event);
    if (hold?.id !== event.pointerId) return;
    const duration = event.timeStamp - hold.startedAt;
    hold = undefined;
    if (duration >= holdDurationMs) void copyAnswer();
  }

  /**
   * Cancel the hold when the browser takes over its pointer for a gesture.
   * @param event Pointer canceled by the browser.
   */
  function cancelHold(event: PointerEvent): void {
    if (hold?.id === event.pointerId) hold = undefined;
  }

  /**
   * Suppress the browser and MathLive context menus on the answer.
   * @param event Context menu request.
   */
  function handleContextMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }

  /**
   * Let keyboard users copy the focused answer with Enter or the usual copy shortcut.
   * @param event Key pressed in the result field.
   */
  function handleKey(event: KeyboardEvent): void {
    const copyShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c';
    if (event.repeat || (event.key !== 'Enter' && !copyShortcut)) return;
    if (!result.dataset.answerLatex) return;
    event.preventDefault();
    event.stopPropagation();
    void copyAnswer();
  }

  /** Discard pending gesture or clipboard feedback when the displayed answer changes. */
  function resetCopy(): void {
    hold = undefined;
    copyRequest++;
  }

  /**
   * Write the answer as ASCII during the user's gesture and report the outcome.
   * @return Completion of the clipboard write and feedback.
   */
  async function copyAnswer(): Promise<void> {
    const latex = result.dataset.answerLatex;
    if (!latex) return;
    const request = ++copyRequest;
    let copied = false;
    try {
      const text = answerAsAscii(latex);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        copied = true;
      } else {
        copied = copyFromSelection(text);
      }
    } catch {
      // The browser can refuse a clipboard write.
    }
    if (request === copyRequest) showFeedback(copied);
  }
}

/**
 * Convert display LaTeX to ASCII, removing the number formatter's grouping separators.
 * @param latex The currently displayed answer, including any answer formatting.
 * @return Plain math text with ASCII escapes for any remaining Unicode symbols.
 */
function answerAsAscii(latex: string): string {
  return convertLatexToAsciiMath(latex.replaceAll('{,}', ''))
    .replace(/^(-?(?:\d+ )?)\((\d+)\)\/\((\d+)\)$/, '$1$2/$3')
    .replace(/\^\(([+-]?\d+)\)/g, '^$1')
    .replaceAll('^@', ' deg')
    .replace(/[^\x00-\x7f]/gu, symbol => asciiSymbols[symbol] ?? `\\u{${symbol.codePointAt(0)!.toString(16)}}`)
    .trim();
}

/**
 * Copy synchronously from a temporary selection on local HTTP previews.
 * @param text Answer text to write to the clipboard.
 * @return Whether the browser accepted the copy command.
 */
function copyFromSelection(text: string): boolean {
  const previousFocus = document.activeElement;
  const buffer = document.createElement('textarea');
  buffer.value = text;
  buffer.readOnly = true;
  buffer.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none';
  document.body.append(buffer);
  try {
    buffer.focus({ preventScroll: true });
    buffer.select();
    return document.execCommand('copy');
  } finally {
    buffer.remove();
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  }
}
