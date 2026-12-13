import type { MathfieldElement, Range, Style } from 'mathlive';

const placeholder = '\\placeholder{}';
const markerPrefix = 'calculator-';
const markerPattern = /^calculator-(\d+)-(template|slot-\d+)$/;
let nextTemplateId = 0;

/** Range of a template or slot wrapper, including its MathLive boundary atoms. */
type MarkedRange = { id: string; kind: string; range: Range; base: boolean };

/** Editable contents of a template slot, excluding the wrapper itself. */
type Slot = { range: Range; base: boolean; empty: boolean };

/** Complete calculator-inserted template and its editable slots. */
type Template = { range: Range; slots: Slot[] };

/** A replacement, cursor move, or blocked deletion. Undefined uses MathLive's default. */
type Deletion = { range: Range; latex: string } | number | false;

/**
 * Restore a saved expression with fresh IDs for its calculator templates.
 * @param field Mathfield receiving the saved input.
 * @param latex Saved LaTeX, including template and slot metadata.
 */
export function restoreTemplateExpression(field: MathfieldElement, latex: string): void {
  const ids = new Map<string, number>();
  const markers = /(\\htmlData\{calculator-)(\d+)(?=-(?:template|slot-\d+)=)/g;
  field.setValue(latex.replace(markers, replaceId), { silenceNotifications: true });

  /**
   * Assign the same new ID to a template and each of its slots.
   * @param _marker Complete match through the original ID.
   * @param prefix LaTeX up to the ID.
   * @param previousId Template ID in the saved expression.
   * @return Marker prefix and its replacement ID.
   */
  function replaceId(_marker: string, prefix: string, previousId: string): string {
    let id = ids.get(previousId);
    if (id === undefined) {
      id = nextTemplateId++;
      ids.set(previousId, id);
    }
    return prefix + id;
  }
}

/**
 * Insert a calculator template with persistent markers for its editable slots.
 * @param field Mathfield receiving the template.
 * @param latex Template containing MathLive argument and placeholder tokens.
 * @param style Style for the inserted math.
 */
export function insertTemplate(field: MathfieldElement, latex: string, style: Style): void {
  const id = nextTemplateId++;
  const selected = field.selectionIsCollapsed ? '' : field.getValue(field.selection, 'latex');
  const preserveBase = latex.startsWith('#@^');
  const parenthesize = latex.startsWith('#@') && selected && selected !== placeholder;
  let slotIndex = 0;

  /**
   * Wrap an editable argument in a marker that stays when its contents change.
   * @param token MathLive selection or placeholder token.
   * @return Marked LaTeX for the argument slot.
   */
  function markSlot(token: string): string {
    const base = preserveBase && token === '#@';
    let value = token === '#?' ? placeholder : selected || token;
    if (token === '#@' && parenthesize) value = `\\left(${value}\\right)`;
    const slot = `\\htmlData{${markerPrefix}${id}-slot-${slotIndex++}=${base ? 'base' : 'input'}}{${value}}`;
    return base ? `{${slot}}` : slot;
  }

  const body = latex.replace(/#[0@?]/g, markSlot);
  field.insert(`\\htmlData{${markerPrefix}${id}-template=group}{${body}}`, {
    format: 'latex', style, selectionMode: 'placeholder', scrollIntoView: true,
  });
}

/**
 * Read the current template and slot ranges from MathLive's element metadata.
 * @param field Mathfield containing the expression.
 * @return Templates ordered from innermost to outermost.
 */
function readTemplates(field: MathfieldElement): Template[] {
  const markers = new Map<string, MarkedRange>();
  for (let offset = 1; offset <= field.lastOffset; offset++) {
    const data = field.getElementInfo(offset)?.data;
    if (!data) continue;
    for (const [name, value] of Object.entries(data)) {
      const marker = markers.get(name);
      if (marker) {
        marker.range[1] = offset;
        continue;
      }
      const match = markerPattern.exec(name);
      if (match) markers.set(name, { id: match[1], kind: match[2], range: [offset, offset], base: value === 'base' });
    }
  }

  const templates = new Map<string, Template>();
  for (const { id, kind, range: [first, last] } of markers.values()) {
    if (kind === 'template') templates.set(id, { range: [first - 1, last], slots: [] });
  }
  for (const { id, kind, range: [first, last], base } of markers.values()) {
    if (kind === 'template') continue;
    const range: Range = [first, last - 1];
    const value = field.getValue(range, 'latex-unstyled');
    templates.get(id)?.slots.push({ range, base, empty: value === '' || value === placeholder });
  }
  /**
   * Compare template widths so nested operations reach the nearest owner first.
   * @param a First template to compare.
   * @param b Second template to compare.
   * @return Difference in MathLive range widths.
   */
  function compareWidths(a: Template, b: Template): number {
    return (a.range[1] - a.range[0]) - (b.range[1] - b.range[0]);
  }
  return [...templates.values()].sort(compareWidths);
}

/**
 * Remove a template, preserving a power's base or refilling an enclosing slot.
 * @param field Mathfield supplying the original base LaTeX.
 * @param templates Current expression templates.
 * @param template Template to remove.
 * @return Replacement for the complete template range.
 */
function removeTemplate(field: MathfieldElement, templates: Template[], template: Template): Deletion {
  const base = template.slots.find((slot) => slot.base && !slot.empty);
  if (base) return { range: template.range, latex: field.getValue(base.range, 'latex') };

  const [start, end] = template.range;
  const fillsParentSlot = templates.some((parent) => parent.slots.some((slot) =>
    slot.range[0] === start && slot.range[1] === end));
  return { range: template.range, latex: fillsParentSlot ? placeholder : '' };
}

/**
 * Handle deletion at a template boundary or on an empty placeholder.
 * @param field Mathfield containing the templates.
 * @param templates Current expression templates.
 * @param template Owner of the affected bracket, slot, or structural atom.
 * @param position Current cursor position.
 * @param backward Whether deletion travels toward the left.
 * @param active Editable slot the cursor is currently in, if any.
 * @return Cursor destination, replacement, or blocked deletion.
 */
function deleteAtBoundary(
  field: MathfieldElement,
  templates: Template[],
  template: Template,
  position: number,
  backward: boolean,
  active?: Slot,
): Deletion {
  const populatedInputs = template.slots.filter((slot) => !slot.base && !slot.empty);
  if (!populatedInputs.length && !(active?.base && !active.empty)) {
    return removeTemplate(field, templates, template);
  }

  const candidates = template.slots.filter((slot) => !slot.empty && slot !== active);
  if (backward) candidates.reverse();
  const next = candidates.find((slot) => backward ? slot.range[1] < position : slot.range[0] > position)
    ?? candidates[0];
  return next ? next.range[backward ? 1 : 0] : false;
}

/**
 * Find the editable slot that contains an entire selection.
 * @param template Template intersected by the selection.
 * @param range Selection in the mathfield.
 * @return Containing slot, if there is one.
 */
function containingSlot(template: Template, [start, end]: Range): Slot | undefined {
  return template.slots.find(({ range: [from, to] }) => start >= from && end <= to);
}

/**
 * Check whether a selection touches a template without selecting all of it.
 * @param template Template to check.
 * @param range Selection in the mathfield.
 * @return Whether replacing the selection needs to preserve part of the template.
 */
function partiallySelected(template: Template, [start, end]: Range): boolean {
  const [left, right] = template.range;
  return end > left && start < right && (start > left || end < right);
}

/**
 * Decide how a selection can be deleted without splitting template syntax.
 * @param field Mathfield containing the selection.
 * @param templates Current expression templates.
 * @param range Selected MathLive range.
 * @param backward Whether deletion travels toward the left.
 * @return Special edit for the selection, if needed.
 */
function deleteSelection(
  field: MathfieldElement,
  templates: Template[],
  range: Range,
  backward: boolean,
): Deletion | undefined {
  const [start, end] = range;
  let emptied: { template: Template; slot: Slot } | undefined;
  for (const template of templates) {
    if (!partiallySelected(template, range)) continue;
    const slot = containingSlot(template, range);
    if (!slot) return false;
    if (start === slot.range[0] && end === slot.range[1]) emptied = { template, slot };
  }
  if (!emptied) return undefined;
  if (!emptied.slot.empty) return { range, latex: placeholder };
  return deleteAtBoundary(field, templates, emptied.template, end, backward, emptied.slot);
}

/**
 * Decide how deletion should interact with the calculator's templates.
 * @param field Mathfield containing the expression and cursor.
 * @param backward Whether deletion travels toward the left.
 * @return Special edit for the affected template, if needed.
 */
function planDeletion(field: MathfieldElement, backward: boolean): Deletion | undefined {
  const templates = readTemplates(field);
  if (!templates.length) return undefined;
  if (!field.selectionIsCollapsed) {
    const { ranges } = field.selection;
    if (ranges.length === 1) return deleteSelection(field, templates, ranges[0], backward);
    return ranges.some((range) => deleteSelection(field, templates, range, backward) !== undefined)
      ? false : undefined;
  }

  const position = field.position;
  const target = backward ? position : position + 1;
  const template = templates.find(({ range: [start, end] }) => target > start && target <= end);
  if (!template) return undefined;
  const slot = template.slots.find(({ range: [start, end] }) => position >= start && position <= end);
  if (slot && !slot.empty) {
    const [start, end] = slot.range;
    if (backward ? position > start : position < end) {
      return end - start === 1 ? { range: slot.range, latex: placeholder } : undefined;
    }
  }
  return deleteAtBoundary(field, templates, template, position, backward, slot);
}

/**
 * Find the next editable cursor position past a template's fixed syntax.
 * @param template Template containing the cursor.
 * @param position Cursor position in the template.
 * @param movingLeft Whether the cursor moved left into this position.
 * @return Cursor position on an editable slot boundary or just outside the template.
 */
function skipFixedSyntax(template: Template, position: number, movingLeft: boolean): number {
  const boundaries = [template.range[0], ...template.slots.flatMap((slot) => slot.range), template.range[1]];
  if (movingLeft) boundaries.reverse();
  return boundaries.find((offset) => movingLeft ? offset < position : offset > position) ?? position;
}

/**
 * Install linked-template editing rules for keypad, keyboard, and touch input.
 * @param field Mathfield receiving the templates.
 */
export function configureTemplateEditing(field: MathfieldElement): void {
  let lastPosition = field.position;
  let cursorUpdateQueued = false;
  field.addEventListener('beforeinput', protectTemplate);
  field.addEventListener('selection-change', scheduleCursorUpdate);
  field.addEventListener('input', clearEmptyNativeSelection);
  field.ownerDocument.addEventListener('selectionchange', clearEmptyNativeSelection);

  /** Clear native highlighting on an empty field while retaining a caret for keyboard input. */
  function clearEmptyNativeSelection(): void {
    if (field.value) return;
    const selection = field.ownerDocument.getSelection();
    if (selection && !selection.isCollapsed) selection.collapseToEnd();
  }

  /** Defer a cursor adjustment until MathLive completes its current operation. */
  function scheduleCursorUpdate(): void {
    if (cursorUpdateQueued) return;
    cursorUpdateQueued = true;
    queueMicrotask(updateCursor);
  }

  /** Keep a collapsed cursor out of fixed syntax between a template's editable slots. */
  function updateCursor(): void {
    cursorUpdateQueued = false;
    const position = field.position;
    const movingLeft = position < lastPosition;
    lastPosition = position;
    if (!field.selectionIsCollapsed || !field.getElementInfo(position)?.data) return;
    const template = readTemplates(field).find(({ range: [left, right] }) => position > left && position < right);
    if (!template) return;
    const next = containingSlot(template, [position, position])
      ? position : skipFixedSyntax(template, position, movingLeft);
    const slot = containingSlot(template, [next, next]);
    if (slot?.empty && slot.range[0] !== slot.range[1]) {
      field.selection = { ranges: [slot.range], direction: 'forward' };
    } else if (next !== position) {
      field.position = next;
    } else {
      return;
    }
    field.executeCommand('scrollIntoView');
  }

  /**
   * Intercept edits that need to preserve a slot or a template boundary.
   * @param event MathLive's cancelable input event.
   */
  function protectTemplate(event: InputEvent): void {
    const type = event.inputType || event.data;
    const deletes = type === 'deleteContentBackward' || type === 'deleteContentForward';
    const replacesSelection = type?.startsWith('insert') && type !== 'insertLineBreak' &&
      !field.selectionIsCollapsed;
    if (!deletes && !replacesSelection) return;
    if (!field.value.includes(markerPrefix)) return;
    if (!deletes) {
      if (readTemplates(field).some((template) =>
        field.selection.ranges.some((range) => partiallySelected(template, range) && !containingSlot(template, range)))) {
        event.preventDefault();
      }
      return;
    }
    const edit = planDeletion(field, type === 'deleteContentBackward');
    if (edit === undefined) return;
    event.preventDefault();
    if (edit === false) return;
    // MathLive suppresses notifications inside beforeinput. Apply the edit after it returns.
    /** Apply the intercepted edit with MathLive's normal undo and input handling. */
    function applyDeletion(): void {
      if (typeof edit === 'number') {
        field.position = edit;
        field.executeCommand('scrollIntoView');
      } else if (edit) {
        if (!edit.latex && edit.range[0] === 0 && edit.range[1] === field.lastOffset) {
          // Clear directly so MathLive never mirrors a full selection into its keyboard sink.
          field.setValue('');
          clearEmptyNativeSelection();
          return;
        }
        field.selection = { ranges: [edit.range], direction: 'forward' };
        field.insert(edit.latex, { format: 'latex', selectionMode: 'placeholder', scrollIntoView: true });
      }
    }
    queueMicrotask(applyDeletion);
  }
}
