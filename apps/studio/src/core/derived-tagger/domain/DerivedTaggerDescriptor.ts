import type { Tagger } from '@tscaps/engine';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';

/** Runtime context for derived taggers that probe rendered typography. */
export interface DerivedTaggerContext {
  /** Template CSS (raw, unscoped). Applied to the DOM probe for accurate measurement. */
  readonly css: string;
  /** CSS custom properties computed from style controls (e.g. `{ '--tscaps-font-size': '5.56cqh' }`). */
  readonly cssVars: Record<string, string>;
  readonly videoWidth: number;
  readonly videoHeight: number;
}

/**
 * Describes one concrete per-template derived tagger: its type discriminator,
 * default config, editable controls, and how to instantiate the engine `Tagger`.
 */
export interface DerivedTaggerDescriptor<TConfig extends DerivedTaggerConfig = DerivedTaggerConfig> {
  readonly type: TConfig['type'];
  readonly defaultConfig: TConfig;
  readonly controlsSchema: readonly ControlField[];
  build(config: TConfig, context: DerivedTaggerContext | null): Tagger;
}
