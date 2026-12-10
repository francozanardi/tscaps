import { useMemo } from 'react';
import type { ControlField, ControlValue } from '@core/templates/domain/definition/ControlField';
import type { SegmentSplitterConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import type { SegmentSplitterContext } from '@core/segment-splitter/domain/SegmentSplitterDescriptor';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { FontFaceSlot } from '@core/fonts/domain/FontScript';
import { FieldsSection } from '@ui/_shared/components/controls/sections/FieldsSection';
import { useEngine } from '@ui/_shared/contexts/modules/EngineContext';

/** A change to one mode's layout, as the fields report it: a segment-splitter stage, a derived tagger, or the line splitter. */
export type ModeLayoutChange =
  | { kind: 'segment'; type: SegmentSplitterConfig['type']; patch: Partial<SegmentSplitterConfig> }
  | { kind: 'derivedTagger'; type: DerivedTaggerConfig['type']; patch: Partial<DerivedTaggerConfig> }
  | { kind: 'line'; patch: Partial<LineSplitterConfig> };

interface ModeLayoutFieldsProps {
  segmentSplitterConfigs: ReadonlyArray<SegmentSplitterConfig>;
  derivedTaggerConfigs: ReadonlyArray<DerivedTaggerConfig>;
  lineSplitterConfig: LineSplitterConfig;
  splitterContext: SegmentSplitterContext;
  scripts: ReadonlyArray<FontFaceSlot>;
  onChange: (change: ModeLayoutChange) => void;
}

type LineFieldRoute =
  | { kind: 'line'; fieldId: string }
  | { kind: 'derivedTagger'; type: DerivedTaggerConfig['type']; fieldId: string };

/**
 * The Scenes and Lines fields of one layout: a sheet's body, or one of
 * its template's modes.
 *
 * Every editable segment-splitter field lands in a single "Scenes"
 * section, and every editable line-splitter or derived-tagger field
 * lands in a single "Lines" section: the pipeline stages are an
 * implementation detail, and the person sees one set of knobs for
 * scenes and one for lines. Field ids are namespaced by stage so two
 * stages with a field of the same name stay apart.
 */
export function ModeLayoutFields({
  segmentSplitterConfigs,
  derivedTaggerConfigs,
  lineSplitterConfig,
  splitterContext,
  scripts,
  onChange,
}: ModeLayoutFieldsProps) {
  const { segmentSplitters, derivedTaggers, lineSplitters } = useEngine();

  // Through each descriptor's `toDisplay` / `fromDisplay`, so a splitter
  // whose bounds depend on the context shows them projected while its
  // raw config is what is stored.
  const { sceneFields, sceneValues, sceneRouting } = useMemo(() => {
    const fields: ControlField[] = [];
    const values: Record<string, ControlValue | undefined> = {};
    const routing: Record<string, { type: SegmentSplitterConfig['type']; fieldId: string }> = {};
    for (const config of segmentSplitterConfigs) {
      const descriptor = segmentSplitters.get(config.type);
      if (descriptor.controlsSchema.length === 0) continue;
      const display = descriptor.toDisplay(config, splitterContext);
      for (const field of display.fields) {
        const namespacedId = `${descriptor.type}.${field.id}`;
        fields.push({ ...field, id: namespacedId });
        values[namespacedId] = display.values[field.id];
        routing[namespacedId] = { type: descriptor.type, fieldId: field.id };
      }
    }
    return { sceneFields: fields, sceneValues: values, sceneRouting: routing };
  }, [segmentSplitterConfigs, segmentSplitters, splitterContext]);

  const { lineFields, lineValues, lineRouting } = useMemo(() => {
    const fields: ControlField[] = [];
    const values: Record<string, ControlValue | undefined> = {};
    const routing: Record<string, LineFieldRoute> = {};

    const lineDescriptor = lineSplitters.get(lineSplitterConfig.type);
    const rawLineValues = lineSplitterConfig as unknown as Record<string, ControlValue>;
    for (const field of lineDescriptor.controlsSchema) {
      const namespacedId = `line.${field.id}`;
      fields.push({ ...field, id: namespacedId });
      values[namespacedId] = rawLineValues[field.id];
      routing[namespacedId] = { kind: 'line', fieldId: field.id };
    }

    for (const config of derivedTaggerConfigs) {
      const descriptor = derivedTaggers.get(config.type);
      if (descriptor.controlsSchema.length === 0) continue;
      const rawTaggerValues = config as unknown as Record<string, ControlValue>;
      for (const field of descriptor.controlsSchema) {
        const namespacedId = `tagger.${descriptor.type}.${field.id}`;
        fields.push({ ...field, id: namespacedId });
        values[namespacedId] = rawTaggerValues[field.id];
        routing[namespacedId] = { kind: 'derivedTagger', type: descriptor.type, fieldId: field.id };
      }
    }

    return { lineFields: fields, lineValues: values, lineRouting: routing };
  }, [lineSplitterConfig, lineSplitters, derivedTaggerConfigs, derivedTaggers]);

  return (
    <>
      {sceneFields.length > 0 && (
        <FieldsSection
          scripts={scripts}
          title="Scenes"
          fields={sceneFields}
          values={sceneValues}
          onChange={(field, value) => {
            const route = sceneRouting[field.id]!;
            const patch = segmentSplitters.get(route.type).fromDisplay(route.fieldId, value, splitterContext);
            onChange({ kind: 'segment', type: route.type, patch });
          }}
        />
      )}
      {lineFields.length > 0 && (
        <FieldsSection
          scripts={scripts}
          title="Lines"
          fields={lineFields}
          values={lineValues}
          onChange={(field, value) => {
            const route = lineRouting[field.id]!;
            if (route.kind === 'line') {
              onChange({ kind: 'line', patch: { [route.fieldId]: value } as Partial<LineSplitterConfig> });
            } else {
              onChange({ kind: 'derivedTagger', type: route.type, patch: { [route.fieldId]: value } as Partial<DerivedTaggerConfig> });
            }
          }}
        />
      )}
    </>
  );
}
