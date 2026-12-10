import { TagConditionParser } from '@tscaps/engine';
import { AssignCaptionModesAction } from '@core/caption-modes/actions/AssignCaptionModesAction';
import { CaptionModeAssigner } from '@core/caption-modes/services/CaptionModeAssigner';
import { ModeMatcherRegistry } from '@core/caption-modes/services/ModeMatcherRegistry';
import { DocumentVisibilityTracker } from '@core/_shared/infrastructure/DocumentVisibilityTracker';
import {
  BidiJsCharacterClassifier,
  StrongCharacterMajorityTextDirectionDetector,
} from '@tscaps/engine';
import {
  DefaultCodecPolicy,
  type MediaBunnyTranscodeCoordinator,
} from '@tscaps/engine/advanced';
import type { UserAgentInspector } from '@shared/browser';
import { DefaultEncodedFileOutputStrategyFactory } from '@core/_shared/infrastructure/DefaultEncodedFileOutputStrategyFactory';
import { OpfsEncodedFileStagingSweeper, type StagingDirectory } from '@core/_shared/opfs/OpfsEncodedFileStagingSweeper';
import type { WorkerErrorMonitor } from '@core/_shared/workers/WorkerErrorMonitor';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { RunApplyTimeRulesAction } from '@core/apply-time-rules/actions/RunApplyTimeRulesAction';
import type { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import type { TranscribeAction } from '@core/transcription/actions/TranscribeAction';
import type { ReadSubtitleFileAction } from '@core/transcription/actions/ReadSubtitleFileAction';
import type { UntranscribedRegionsStore } from '@core/transcription/store/UntranscribedRegionsStore';
import type { TranscriptionAudioLengthPolicy } from '@core/transcription/domain/TranscriptionAudioLengthPolicy';
import type { RunTaggersAction } from '@core/tagging/actions/RunTaggersAction';
import { PreprocessVideoAction } from '@core/preprocessing/actions/PreprocessVideoAction';
import { AcceptVideoConversionAction } from '@core/preprocessing/actions/AcceptVideoConversionAction';
import { DeclineVideoConversionAction } from '@core/preprocessing/actions/DeclineVideoConversionAction';
import { ApplyMultipleSpeakersAction } from '@core/preprocessing/actions/ApplyMultipleSpeakersAction';
import { ApplyTextDirectionAction } from '@core/preprocessing/actions/ApplyTextDirectionAction';
import { PreprocessingFlowStore } from '@core/preprocessing/store/PreprocessingFlowStore';
import { PreprocessingProgressStore } from '@core/preprocessing/store/PreprocessingProgressStore';
import { PreprocessingRunsStore } from '@core/preprocessing/store/PreprocessingRunsStore';
import { VideoConversionOfferStore } from '@core/preprocessing/store/VideoConversionOfferStore';
import { CompositeVideoValidator } from '@core/videos/services/CompositeVideoValidator';
import { DurationVideoValidator } from '@core/transcription/services/DurationVideoValidator';
import { ReadableVideoValidator } from '@core/videos/services/ReadableVideoValidator';
import { VideoRejectionResolver } from '@core/preprocessing/services/VideoRejectionResolver';
import { PreprocessPersistence } from '@core/preprocessing/services/PreprocessPersistence';
import { PreprocessingTelemetryReporter } from '@core/preprocessing/services/PreprocessingTelemetryReporter';
import { PreviewProxyStage } from '@core/preprocessing/services/PreviewProxyStage';
import { SourceVideoAdmission } from '@core/preprocessing/services/SourceVideoAdmission';
import { VideoConversionOfferCoordinator } from '@core/preprocessing/services/VideoConversionOfferCoordinator';
import { VideoConversionTelemetryReporter } from '@core/preprocessing/services/VideoConversionTelemetryReporter';
import { VideoConversionAvailability } from '@core/videos/services/VideoConversionAvailability';
import { VideoConversionMemoryRisk } from '@core/videos/services/VideoConversionMemoryRisk';
import { ReencodingVideoConverter } from '@core/videos/infrastructure/mediabunny/ReencodingVideoConverter';
import { Mp4SourceEditListReader } from '@core/videos/infrastructure/Mp4SourceEditListReader';
import { ConvertedOriginalCodecPolicy } from '@core/videos/infrastructure/mediabunny/ConvertedOriginalCodecPolicy';
import { HevcJsSoftwareHevcDecoder } from '@core/videos/infrastructure/hevcjs/HevcJsSoftwareHevcDecoder';
import type { ProxyTiming } from '@core/preprocessing/domain/ProxyTiming';
import { MediaBunnyVideoMetadataProbe } from '@core/videos/infrastructure/MediaBunnyVideoMetadataProbe';
import type { VideoExportSupport } from '@core/export/domain/VideoExportSupport';
import { MediaBunnyVideoExportSupport } from '@core/export/infrastructure/MediaBunnyVideoExportSupport';
import type { AppErrorClassifier } from '@core/errors/services/AppErrorClassifier';
import type { AppErrorTelemetryDescriber } from '@core/errors/services/AppErrorTelemetryDescriber';
import { SheetColorPalette } from '@core/sheets/services/SheetColorPalette';
import { SpeakerSheetMatcher } from '@core/sheet-matchers/services/SpeakerSheetMatcher';
import type { PreviewModule } from '@bootstrap/wiring/preview';
import type { ProjectsModule } from '@bootstrap/wiring/projects';
import type { StoragePersistence } from '@core/_shared/infrastructure/StoragePersistence';
import type { TelemetryModule } from '@bootstrap/wiring/telemetry';
import type { VideosModule } from '@bootstrap/wiring/videos';
import type { LocalStorageClient } from '@core/_shared/infrastructure/LocalStorageClient';
import { LocalStorageLanguageUsageRepository } from '@core/preprocessing/infrastructure/repositories/LocalStorageLanguageUsageRepository';
import { BrowserLocaleInspector } from '@core/preprocessing/services/BrowserLocaleInspector';
import { LanguageCanonicalCodeResolver } from '@core/preprocessing/services/LanguageCanonicalCodeResolver';
import { LanguageRanker } from '@core/preprocessing/services/LanguageRanker';

export interface PreprocessingDependencies {
  readonly store: EditorStore;
  readonly progressStore: PreprocessingProgressStore;
  readonly transcribe: TranscribeAction;
  readonly untranscribedRegionsStore: UntranscribedRegionsStore;
  readonly readSubtitleFile: ReadSubtitleFileAction;
  readonly audioLengthPolicy: TranscriptionAudioLengthPolicy;
  readonly runTaggers: RunTaggersAction;
  readonly runApplyTimeRules: RunApplyTimeRulesAction;
  readonly deriver: DocumentDeriver;
  readonly preview: PreviewModule;
  readonly videos: VideosModule;
  readonly projects: ProjectsModule;
  readonly telemetry: TelemetryModule;
  readonly errorClassifier: AppErrorClassifier;
  readonly errorTelemetryDescriber: AppErrorTelemetryDescriber;
  readonly storagePersistence: StoragePersistence;
  readonly localStorageClient: LocalStorageClient;
  readonly userAgentInspector: UserAgentInspector;
  readonly transcodeCoordinator: MediaBunnyTranscodeCoordinator;
  readonly workerErrorMonitor: WorkerErrorMonitor;
  readonly previewProxyEnabled: boolean;
  /** When false, the pipeline runs without touching the project repository. */
  readonly projectPersistenceEnabled: boolean;
}

export type PreprocessingModule = ReturnType<typeof bootPreprocessing>;

// What every staged converted video's file name starts with: what the sweep of earlier page loads' leftovers looks for.
export const CONVERTED_ORIGINAL_FILE_PREFIX = 'converted-original-';

/**
 * Boots the editor's preprocessing pipeline entry point — the single
 * action the start-video dialog invokes — plus the derived flow store
 * that tells the UI when to open that dialog, the offer a run makes
 * when the browser cannot decode its video, and the store of the runs
 * this tab has in flight. Wires the action
 * against the transcribe action, the tagger runner, the action that
 * lays the captions out and runs the templates' apply-time rules, and
 * the project persistence actions so each step lands on
 * a coherent editor-store state. Starts the flow store before
 * returning so its subscriptions are live.
 */
export function bootPreprocessing(deps: PreprocessingDependencies) {
  const flow = new PreprocessingFlowStore(deps.store);
  flow.start();

  // Only flows about to transcribe get these rules; opening an
  // already-transcribed project is not one of them.
  const videoValidator = new CompositeVideoValidator([
    new ReadableVideoValidator(),
    new DurationVideoValidator(deps.audioLengthPolicy),
  ]);

  const languageCanonicalCodeResolver = new LanguageCanonicalCodeResolver();
  const languageUsageRepository = new LocalStorageLanguageUsageRepository(
    deps.localStorageClient,
    languageCanonicalCodeResolver,
  );
  const languageRanker = new LanguageRanker(
    languageUsageRepository,
    new BrowserLocaleInspector(),
    languageCanonicalCodeResolver,
  );

  const videoRejectionResolver = new VideoRejectionResolver(
    deps.store,
    videoValidator,
    deps.errorClassifier,
  );

  const applyTextDirection = new ApplyTextDirectionAction(
    new StrongCharacterMajorityTextDirectionDetector(new BidiJsCharacterClassifier()),
  );
  const applyMultipleSpeakers = new ApplyMultipleSpeakersAction(
    deps.deriver,
    new SheetColorPalette(),
    new SpeakerSheetMatcher(),
  );

  const canPersist = () => deps.projectPersistenceEnabled;
  const surfaceLabel = 'web';
  const transcribesOnDevice = true;
  const proxyTiming: ProxyTiming = 'sequential-after-transcribe';
  const videoIsUploaded = false;
  const exportSupport: VideoExportSupport = new MediaBunnyVideoExportSupport();

  const previewProxyStage = new PreviewProxyStage(
    deps.store,
    deps.preview.proxyResolver,
    deps.preview.proxyRepository,
    proxyTiming,
    deps.previewProxyEnabled,
  );
  const persistence = new PreprocessPersistence(
    deps.projects.actions.create,
    deps.projects.actions.save,
    deps.videos.keeper,
    canPersist,
    () => crypto.randomUUID(),
    deps.projects.saveFailureReporter,
    deps.projects.videoStoreFailureReporter,
    videoIsUploaded,
  );
  const runsStore = new PreprocessingRunsStore();
  const conversionOfferStore = new VideoConversionOfferStore();
  const conversionOfferCoordinator = new VideoConversionOfferCoordinator(conversionOfferStore);
  const editListReader = new Mp4SourceEditListReader();
  const admission = new SourceVideoAdmission(
    deps.videos.services.compatibilityChecker,
    new VideoConversionAvailability(),
    // Firefox keeps every decoded frame until a conversion ends, so a
    // long video can take several GB there; the offer says so.
    new VideoConversionMemoryRisk(deps.userAgentInspector.getBrowser() === 'firefox'),
    new ReencodingVideoConverter(
      new HevcJsSoftwareHevcDecoder(),
      deps.transcodeCoordinator,
      new ConvertedOriginalCodecPolicy(new DefaultCodecPolicy()),
      new DefaultEncodedFileOutputStrategyFactory(
        deps.workerErrorMonitor,
        CONVERTED_ORIGINAL_FILE_PREFIX,
        new OpfsEncodedFileStagingSweeper(
          // lib.dom in our TS version doesn't declare `entries()` on FileSystemDirectoryHandle yet.
          async () => (await navigator.storage.getDirectory()) as unknown as StagingDirectory,
          CONVERTED_ORIGINAL_FILE_PREFIX,
        ),
      ),
      editListReader,
    ),
    conversionOfferCoordinator,
    new VideoConversionTelemetryReporter(deps.telemetry.telemetry, deps.errorTelemetryDescriber, surfaceLabel),
    editListReader,
  );
  const telemetryReporter = new PreprocessingTelemetryReporter(
    deps.store,
    deps.telemetry.telemetry,
    deps.errorTelemetryDescriber,
    surfaceLabel,
    transcribesOnDevice,
  );

  return {
    flow,
    progressStore: deps.progressStore,
    runsStore,
    conversionOfferStore,
    videoValidator,
    languageRanker,
    languageUsageRepository,
    actions: {
      preprocessVideo: new PreprocessVideoAction(
        deps.store,
        deps.transcribe,
        deps.untranscribedRegionsStore,
        deps.readSubtitleFile,
        deps.runTaggers,
        applyMultipleSpeakers,
        applyTextDirection,
        new AssignCaptionModesAction(new CaptionModeAssigner(new ModeMatcherRegistry(new TagConditionParser()))),
        deps.runApplyTimeRules,
        previewProxyStage,
        persistence,
        admission,
        exportSupport,
        videoRejectionResolver,
        deps.progressStore,
        telemetryReporter,
        new MediaBunnyVideoMetadataProbe(),
        deps.errorClassifier,
        deps.storagePersistence,
        languageCanonicalCodeResolver,
        new DocumentVisibilityTracker(),
        runsStore,
        deps.videos.actions.releaseHandedOffVideo,
      ),
      acceptVideoConversion: new AcceptVideoConversionAction(conversionOfferCoordinator),
      declineVideoConversion: new DeclineVideoConversionAction(conversionOfferCoordinator),
    },
  };
}

/**
 * Builds the progress the editor shows: that of the run whose session
 * the editor shows, each run keeping its own. Created up here in the
 * composition root so it can be passed down before the preprocessing
 * module boots.
 */
export function buildPreprocessingProgressStore(): PreprocessingProgressStore {
  return new PreprocessingProgressStore();
}
