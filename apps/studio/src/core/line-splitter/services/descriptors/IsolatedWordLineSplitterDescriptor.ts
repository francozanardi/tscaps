import { IsolatedWordLineSplitter, type LineSplitter } from '@tscaps/engine';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { LineSplitterDescriptor } from '@core/line-splitter/domain/LineSplitterDescriptor';
import type { IsolatedWordLineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';

export class IsolatedWordLineSplitterDescriptor implements LineSplitterDescriptor<IsolatedWordLineSplitterConfig> {
  readonly type = 'isolated-word' as const;

  readonly defaultConfig: IsolatedWordLineSplitterConfig = {
    type: 'isolated-word',
  };

  readonly controlsSchema: readonly ControlField[] = [];

  build(): LineSplitter {
    return new IsolatedWordLineSplitter();
  }
}
