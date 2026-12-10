import type { ControlField } from '@core/templates/domain/definition/ControlField';

/** A value given for a style control before it is checked: what JSON can carry. */
export type StyleControlInputValue = string | number | boolean;

/**
 * Says whether a value given from outside the editor fits a template's
 * style control, the way the Style tab's own inputs constrain it: a
 * colour as #rrggbb or #rrggbbaa, a number within the control's range,
 * a toggle as a boolean, a choice as one of its option values, text of
 * bounded length.
 *
 * Image controls are refused, since nothing outside the editor can hand
 * over an image the user uploaded. Font controls are not this class's
 * to judge: which names count as a font depends on the font catalog the
 * caller reads, so `problemWith` answers null for one and the caller
 * decides.
 */
export class StyleControlValueChecker {
  private static readonly HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  private static readonly MAX_TEXT_CHARS = 200;
  // What the panel's slider spans when the template names no bound.
  private static readonly DEFAULT_MIN = 0;
  private static readonly DEFAULT_MAX = 100;

  /** What is wrong with `value` for `field`, in a sentence, or null when it fits. Always null for a font control. */
  problemWith(field: ControlField, value: StyleControlInputValue): string | null {
    switch (field.type) {
      case 'color':
        return typeof value === 'string' && StyleControlValueChecker.HEX_COLOR.test(value)
          ? null
          : `${field.id} takes a colour as #rrggbb or #rrggbbaa, not ${JSON.stringify(value)}.`;
      case 'integer':
        return typeof value === 'number' && Number.isInteger(value) && this.inRange(field, value)
          ? null
          : `${this.summary(field)} does not take ${JSON.stringify(value)}.`;
      case 'float':
        return typeof value === 'number' && Number.isFinite(value) && this.inRange(field, value)
          ? null
          : `${this.summary(field)} does not take ${JSON.stringify(value)}.`;
      case 'toggle':
        return typeof value === 'boolean' ? null : `${field.id} is a toggle: give true or false.`;
      case 'select':
        return (field.options ?? []).some((option) => option.value === value)
          ? null
          : `${this.summary(field)} does not take ${JSON.stringify(value)}.`;
      case 'text':
        return typeof value === 'string' && value.length <= StyleControlValueChecker.MAX_TEXT_CHARS
          ? null
          : `${field.id} takes text of at most ${StyleControlValueChecker.MAX_TEXT_CHARS} characters.`;
      case 'image':
        return `${field.id} is an image control, which cannot be set here.`;
      case 'font':
        return null;
    }
  }

  /** A control as a reader sees it: its id, then its type with its range and unit, or its options. */
  summary(field: ControlField): string {
    if (field.type === 'integer' || field.type === 'float') {
      const unit = field.unit === undefined ? '' : ` ${field.unit}`;
      return `${field.id} (${field.type} ${field.min ?? StyleControlValueChecker.DEFAULT_MIN} to ${field.max ?? StyleControlValueChecker.DEFAULT_MAX}${unit})`;
    }
    if (field.type === 'select') return `${field.id} (${(field.options ?? []).map((option) => option.value).join(' | ')})`;
    return `${field.id} (${field.type})`;
  }

  private inRange(field: ControlField, value: number): boolean {
    return value >= (field.min ?? StyleControlValueChecker.DEFAULT_MIN)
      && value <= (field.max ?? StyleControlValueChecker.DEFAULT_MAX);
  }
}
