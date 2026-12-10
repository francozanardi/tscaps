import { useRef, useState, type ChangeEvent } from 'react';
import { Check, ChevronRight, GalleryVertical, Image, ListChecks, Shapes, SquareSplitHorizontal, Trash2, Upload, Video, X } from 'lucide-react';
import type { MediaAsset } from '@core/media/domain/MediaAsset';
import { DisabledReason } from '@ui/_shared/components/controls/fields/DisabledReason';
import { Popover } from '@ui/_shared/components/Popover/Popover';
import { PopoverHeader } from '@ui/_shared/components/Popover/PopoverHeader';
import { usePopoverNav } from '@ui/_shared/components/Popover/usePopoverNav';
import { ShotFileChoices } from '@ui/pages/editor/features/shots/components/ShotFileChoices';
import { ShotGroupTransitionPanel } from '@ui/pages/editor/features/shots/components/ShotGroupTransitionPanel';
import { PICTURE_FILE_ACCEPT } from '@ui/pages/editor/features/shots/shotFileAccept';
import { ShotsPanelSelectionActionsTrigger } from '@ui/pages/editor/features/shots/components/ShotsPanelSelectionActionsTrigger';
import { DANGER_ITEM_CLASS, ITEM_CLASS, SCREEN_CLASS, SUB_SCREEN_CLASS } from '@ui/pages/editor/features/shots/shots-panel-selection-menu-classes';

const FIRST_SHOT_TRANSITION_REASON = "You can't add a transition before the first shot.";

interface ShotSelectionActionsPopoverProps {
  /** How many shots are picked, which the commands need one of. */
  selectionCount: number;
  /** How many shots there are, so *All shots* can say it is already what is picked. */
  shotCount: number;
  /** Opens the camera of the picked shots, to set on all of them at once. */
  onCamera: () => void;
  /** Adds a graphic over the picked shots. */
  onAddGraphic: () => void;
  /** The pictures and GIFs the project and the library hold, to show over the picked shots. */
  pictureChoices: ReadonlyArray<MediaAsset>;
  onPickPicture: (mediaId: string) => void;
  onUploadPicture: (file: File) => void;
  /** The picked shots a cut opens, whose transition can be set: every one but the video's first. */
  transitionShotIds: ReadonlyArray<string>;
  /** The *Transition* screen was opened. */
  onTransition: () => void;
  /** How many layers the picked shots hold of their own, which *Remove layers* takes off. */
  layerCount: number;
  onRemoveLayers: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

/**
 * What can be done while shots are being picked, behind the bar's
 * primary *Actions* button so the bar stays a single row: open what the
 * picked shots share to set it on all of them, put a graphic, a picture
 * or a GIF over them (a new file, or one already held, from the
 * *Add picture or GIF* screen), set the transition into each of them
 * (the *Transition* screen), take off the layers they hold, or replace
 * what is picked from the *Select* screen (every shot, none). Opens upwards, away from the bar's
 * place at the bottom of the panel.
 */
export function ShotSelectionActionsPopover(props: ShotSelectionActionsPopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={<ShotsPanelSelectionActionsTrigger />}
      screens={{
        menu: <MenuScreen {...props} />,
        picture: <PictureScreen {...props} />,
        transition: <ShotGroupTransitionPanel shotIds={props.transitionShotIds} />,
        select: <SelectScreen {...props} />,
      }}
      initialScreen="menu"
      side="top"
      align="end"
    />
  );
}

function MenuScreen({ selectionCount, onCamera, onAddGraphic, transitionShotIds, onTransition, layerCount, onRemoveLayers }: ShotSelectionActionsPopoverProps) {
  const { navigate, close } = usePopoverNav();
  const none = selectionCount === 0;
  // Picked shots with no cut before any of them: only the video's first.
  const onlyFirstShot = !none && transitionShotIds.length === 0;
  return (
    <div className={SCREEN_CLASS}>
      <button type="button" className={ITEM_CLASS} disabled={none} onClick={() => { close(); onCamera(); }}>
        <Video size={13} /> Camera…
      </button>
      <button type="button" className={ITEM_CLASS} disabled={none} onClick={() => { close(); onAddGraphic(); }}>
        <Shapes size={13} /> Add graphic
      </button>
      <button type="button" className={ITEM_CLASS} disabled={none} onClick={() => navigate('picture')}>
        <Image size={13} />
        <span className="flex-1">Add picture or GIF</span>
        <ChevronRight size={13} className="text-fg-faint" aria-hidden />
      </button>
      <DisabledReason reason={onlyFirstShot ? FIRST_SHOT_TRANSITION_REASON : null}>
        <button type="button" className={ITEM_CLASS} disabled={transitionShotIds.length === 0} onClick={() => { onTransition(); navigate('transition'); }}>
          <SquareSplitHorizontal size={13} /> Transition…
        </button>
      </DisabledReason>
      <button type="button" className={ITEM_CLASS} onClick={() => navigate('select')}>
        <ListChecks size={13} />
        <span className="flex-1">Select</span>
        <ChevronRight size={13} className="text-fg-faint" aria-hidden />
      </button>
      <button type="button" className={DANGER_ITEM_CLASS} disabled={layerCount === 0} onClick={() => { close(); onRemoveLayers(); }}>
        <Trash2 size={13} /> Remove layers
      </button>
    </div>
  );
}

/**
 * Where the picture or GIF put over the picked shots comes from: a new
 * file first, then those already held. The popover stays open while the
 * system picker is up, since closing it would take the input, and the
 * file it is about to hand over, with it.
 */
function PictureScreen({ pictureChoices, onPickPicture, onUploadPicture }: ShotSelectionActionsPopoverProps) {
  const { close } = usePopoverNav();
  const inputRef = useRef<HTMLInputElement>(null);
  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onUploadPicture(file);
    close();
  };
  return (
    <div className={`${SUB_SCREEN_CLASS} max-w-[260px]`}>
      <div className="px-1 pb-1">
        <PopoverHeader title="Add picture or GIF" />
      </div>
      <button type="button" className={ITEM_CLASS} onClick={() => inputRef.current?.click()}>
        <Upload size={13} /> Upload a picture or GIF
      </button>
      <input ref={inputRef} type="file" accept={PICTURE_FILE_ACCEPT} onChange={handleFile} hidden />
      {pictureChoices.length > 0 && (
        <>
          <div className="mx-2 my-1 border-t border-edge-subtle" />
          <div className="flex flex-col gap-0.5 max-h-[240px] overflow-y-auto">
            <ShotFileChoices choices={pictureChoices} onPick={(mediaId) => { close(); onPickPicture(mediaId); }} />
          </div>
        </>
      )}
    </div>
  );
}

function SelectScreen({ selectionCount, shotCount, onSelectAll, onClear }: ShotSelectionActionsPopoverProps) {
  const { close } = usePopoverNav();
  return (
    <div className={SUB_SCREEN_CLASS}>
      <div className="px-1 pb-1">
        <PopoverHeader title="Select" />
      </div>
      <button type="button" className={ITEM_CLASS} onClick={() => { close(); onSelectAll(); }}>
        <GalleryVertical size={13} />
        <span className="flex-1">All shots</span>
        {selectionCount === shotCount && <Check size={13} aria-label="Already selected" />}
      </button>
      <button type="button" className={ITEM_CLASS} disabled={selectionCount === 0} onClick={() => { close(); onClear(); }}>
        <X size={13} />
        <span className="flex-1">Clear selection</span>
      </button>
    </div>
  );
}
