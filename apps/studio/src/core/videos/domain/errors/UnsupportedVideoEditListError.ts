import { AppError } from '@core/errors/domain/AppError';

/**
 * Raised when the reader declines to convert a video whose edit lists
 * leave stretches out of its picture or its sound, which the editor
 * cannot play as the lists say.
 */
export class UnsupportedVideoEditListError extends AppError {
  readonly name = 'UnsupportedVideoEditListError';

  constructor() {
    super('Unsupported video edit list: more than one edit leaves stretches out');
  }
}
