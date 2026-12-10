# Changelog

All notable changes to the tscaps web app are documented here. This file
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the
project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The engine (`@tscaps/engine`) is versioned separately; see its own release
notes on npm.

## [Unreleased]

## [0.8.0] - 2026-12-10

### Added
- Templates you save can travel as files. In the Templates tab, a saved template's menu has **Export**, which downloads it as a `.tscaps-template` file, and the import button in the tab's header adds one someone sent you. An imported template that would load anything from another site is refused.
- Maren, a caption template in the Lab family: warm white Inter captions where each word comes into focus as it is said, names and numbers land as tilted paper clippings, and stressed words snap in as red Fraunces italic cutouts. On the words tagged Hook or Peak, the caption becomes a stack of paper cutouts around one large headline. Soft paper sounds come with it. A documentary look for stories, business and talking-head videos, with four colour presets: Editorial, Acid, Cobalt and Ochre.
- A template can declare rules that run once over every caption when it is applied, in `onApply` in its `template.json`. The first, `cooldown`, spaces out the captions that set a word apart. See `presets/templates/_docs/template-json.md`.
- The punctuation effect can be told which marks to strip from a template, `?` and `!` included.
- Select shots, to change several shots at once. In the Shots tab, **Shot actions** (`...`) → **Select shots**, then click the shots you want (Shift-click selects a range). From **Actions**, give them all one camera, add a graphic or a picture over them, set the transition into each, or remove what is on them. Over shots that follow each other, a graphic, or a camera move such as Slow push in, runs once instead of starting again at every cut, so selecting every shot puts one over the whole video. One undo takes each change back. ([#16](https://github.com/francozanardi/tscaps/issues/16))

### Changed
- Converting an HEVC (H.265) video on your device is no longer marked experimental.
- In Chrome and Edge on a computer, the export no longer asks where to save the video before it starts. Your browser downloads the video when the export is done, as it does in every other browser. If the download did not start, **Download again**, in the message that appears when the export finishes, downloads the same video again.
- Ivy and Cora choose the words they set apart once for the whole video, when you pick the template, and space them out so two never land too close. Editing one caption no longer changes which word another one sets apart.
- The Templates tab saves through one **Save template** button, highlighted while the look has changes its template does not. On a saved template it offers **Save changes** or **Save as new template**.
- When an export runs out of space, the message now asks you to free up space on your device and says that private or incognito windows get much less. An export that fails for another reason suggests checking free space too.
- While an agent opens a video through the MCP server, `open_video` and `wait_for_job` now say what the editor is doing: extracting the audio, downloading the Whisper model (with a percentage), transcribing, or waiting for you to answer whether to convert the video. Before, they only said the job was still running. ([#17](https://github.com/francozanardi/tscaps/issues/17))

### Fixed
- A video trimmed by an app that keeps the cut parts inside the file, an MP4 with an edit list, no longer plays with its picture drifting out of sync with its sound. The editor offers to convert it on your device, leaving the cut parts out. ([#15](https://github.com/francozanardi/tscaps/issues/15))
- Around a cut between two shots, the preview no longer shows the last frame of one shot with the next shot's camera for a moment. The export was never affected.
- An empty video file (0 bytes) is now refused as empty. Before, the message said it might be damaged or in a format the browser cannot open.
- The Text box graphic no longer lets its words run off the box, or leaves an empty row at its bottom.
- The MCP server's headless browser (`--headless`, or a machine with no screen) no longer downloads the Whisper model again in every session. It now keeps its profile in your cache folder, as your own browser does.

## [0.7.0] - 2026-11-21

### Added
- Ivy, a caption template in the Modern family: short captions in heavy white Inter, each word fading in as it is said. In some captions, the word the speaker draws out longest moves to a row of its own, larger, in a neon-green Playfair Display italic that overlaps the white words around it.
- Four Magazine templates that set the lines a video is built around as posters, each word appearing as it is said. Cora sets an occasional caption as a cover poster around one huge word in a yellow-to-orange gradient, and needs nothing marked. Edie sets the hook and the key lines as a poster around one huge Fraunces italic word. Vida sets them as a film poster, and where the person holds still, a poster rises to the top of the frame and passes behind them. Aris sets them huge, stacked and left-aligned, with a tap on each word. Edie, Vida and Aris draw their posters on the words tagged Hook or Peak: tag them in the transcript, or ask your agent to.
- Templates with more than one layout. The Layout tab shows one tab for each, such as Captions and Key phrases, with its own Scenes and Lines settings. In a word's tags, the template's own layouts are listed last: checking one moves the word into it.
- Margo, a caption template in the Modern family: Playfair Display in warm cream, with a fine brown outline, a soft wide shadow and a warm accent on quotes. Editorial and warm, for stories, advice and voice-overs. Five colour presets, Cream, Gold, Sky, Sage and Rose, so each speaker of a conversation reads in its own colour.
- The agent's `open_video` takes the captions from a JSON file of word timings too, as Whisper, WhisperX and most transcription services write it, besides SubRip and WebVTT. Without a file, it transcribes with the Whisper model the agent names, `small` unless told, which hears more than the editor's default.
- A new sound effect, Tap: a fingertip tapping once, short enough to play on word after word.
- A template can bring its own sounds, the way graphics and transitions do: applying it places them on the words it marks, as sound effects you can change, move or remove in the Audio tab, and switching to another template takes them away.
- A Video mode beside Captions. The video is split into shots at natural places: the ends of sentences, pauses, and cuts the video already has. A slider sets how long a shot can be, and you can split a shot at a word, join two shots, or move where one starts. Each shot can show a b-roll video of your own, with pictures and GIFs over it, full screen, side by side (split screen) or in a box over the video (picture in picture), each with its own entrance and exit. Your files wait in the Media tab, in this browser, ready for any project. A b-roll can be up to 60 seconds long.
- Transitions between shots: Blur, Whip, Whip up, Spin, Shake, Glitch, Flash, Dip to white, Dip to black, Wipe and Iris. Each has its own length, and most come with a sound that fits.
- Camera moves on a shot, a b-roll or a picture: Slow push in, Slow pull out, Zoom in, Fast zoom in, Crash zoom, Punch in, Zoom out reveal, Pan left, Pan right, Bounce and Shake. Drag where the frame starts and ends, and set how long and how strong the move is. The moves come with their own sounds.
- A camera that follows a person. When the shape you picked in Ratio crops the video, pick Follow as the camera of a shot, and the camera keeps the person in the frame as they move. The editor finds the people in the shot on your device. If it finds several, click the one to follow. Zoom sets how close the camera holds them. It follows people, not objects.
- Other shapes for the video. The Ratio tab exports in 9:16, 1:1, 4:5 or 16:9, filling the frame with a crop you drag, or fitting the whole video over black or over a blurred copy of it. The captions lay out again for the new shape, and captions behind a person stay behind them.
- Color looks under the captions. The Color tab offers Warm, Cool, Vivid, Bright, Moody, Matte, Vintage and Black & white, and sliders for exposure, contrast, saturation, temperature, tint and vignette. The captions keep their own colors.
- Graphics: animated titles, cards and calls to action over a shot. Pick one of 26, in five families: Hooks for the first seconds of the video, Speakers, Social (a follow card, a comment, a message, a link, a subscribe button), Info (a number, a list item, a quote, a place, a progress bar, a section title, a contrast between what people say and the answer) and Text (plain text, or text on a box the way the platforms set it). Change their words, colors and pictures in plain fields, move and resize them on the preview, and save one as a preset of your own, kept in this browser. Some come with sounds on their beats, such as a click when the subscribe button is pressed. A graphic can hide the captions of its shot, as the hooks do. Each graphic is a small page in HTML, CSS and JavaScript, and its Code tab lets you change any of it or write your own.
- A Code tab for a shot or a layer, for CSS of your own: flip or tilt the picture, change its brightness, or animate it with keyframes.
- Edit with an AI agent you already use. A new MCP server, in `apps/studio/mcp`, lets Claude Code, Codex, Cursor, Gemini CLI or any client that speaks MCP edit a video with the editor's own operations. The editor opens in your browser, so you see every change as the agent makes it, and each change is a step you can undo. The page opens on a review screen with the video and its transcript, where you correct words and leave notes on the frame, and "Send to agent" gives the agent your notes. The agent can look at frames painted the way the export paints them, frame every shot for a new shape, add your files as b-roll or music, and export the video to your disk. Your video is read from your disk and is never uploaded. The `skills/tscaps-editor` skill teaches an agent how to edit a short video with it. It ships on npm as `@tscaps/mcp`, with the editor inside: `npx add-mcp @tscaps/mcp -g` connects it to the agents you pick, and `npx skills add francozanardi/tscaps --skill tscaps-editor` installs the skill. From a checkout, `pnpm agent:setup` does both.
- Undo and Redo now say what they would take back or bring back. The History button beside them lists every change of the session, newest first, and picking one shows the project as it was there. A change made after going back keeps what it replaced as a branch you can return to.
- Every element you open in the panel, from a word to a shot, a b-roll or a graphic, now shows a picture of itself, a Play button that plays just that part, and Reset this element, which takes it back to how its template or preset draws it.
- Sound effects and background music. The new Audio tab in the Video mode sets the music: one of your own audio files under the whole video, with volume, fade in, fade out, loop, and "Lower under speech" so voices stay clear. It also sets the volume of the video's own sound, from 0 to 200%. Add a sound effect on a word (click it in the transcript or in the Shots tab), at the start or end of a shot, when a b-roll or picture enters or leaves, or on a beat of a graphic. Pick one of 31 built-in sounds, free to use anywhere, or upload your own (MP3, WAV, M4A, Ogg, FLAC). A sound follows what it is on when you retime words, cut or change shots. You hear everything in the preview, and the export mixes it into the video, including a captions-only export with "Include audio" on. Some browsers, such as Chrome and Firefox on Linux, can't save AAC sound, so an MP4 export there carries Opus sound, which a few players don't support. The export dialog says so before you export.
- Ten caption templates. Ren brings in each word as it is said, in heavy capitals with a bounce, and puts emojis above the caption. Boba cuts every word out as a sticker. Apollo is liquid chrome, with a shine that crosses each word as it is said. Ziggy lights each word up like a neon sign. Bean puts the caption in a comic-book box. Dot puts the caption on a box that hugs every line, like TikTok's own text. Pippa draws a highlighter behind each word as it is said. Nina fills each word to solid white, like the lyrics view of a music app. Miso puts heavy capitals on two short lines: the line being said is larger than the other, and the word being said lights up in red, cyan or magenta, a different color for each caption, with its emoji above or below the caption, in a different place and coming in a different way on each one. Suki shows small white words one at a time low in the frame and drops a key word of each phrase in at the top, large and blended with the video, so its color changes with what is behind it. Each family in the gallery now starts with the templates people use most.
- Exits for scenes, words and emojis. In the Motion tab, for all of them at once or for one you click in the preview, pick how they leave the screen as their scene ends: Fade out, Rise out, Slide out, Scale out or Pop out. The tab now shows Entrance and Exit side by side, and an exit plays after the entrance. Every template keeps its own motion when you add an exit. Suki already has an exit of its own, which the Exit tab shows as Template; picking another exit replaces it.
- Smear in, a new entrance for words in the Motion tab: the word arrives stretched sideways and blurred, and pulls in sharp. It is the one Suki's small words use.
- Emojis can go around the caption: pick Around as their placement in the Effects tab, and each caption puts its emoji above or below it.
- Videos in HEVC (H.265), common with iPhone footage, can now be converted on your device when the browser cannot read them, as happens on many Windows computers. The app asks first and says how long it should take, then works from the converted MP4 (H.264). It is experimental. Firefox needs much more memory for it than Chrome or Edge, so for a long video the offer warns that Firefox may close the tab if the computer runs out of memory.

### Changed
- On a phone, the editor's bottom panel is dragged by its content rather than by a handle, and the playback bar keeps a little room above it.
- When an export stops because part of the video cannot be read, the message now names the second where it stopped and says the file may be damaged there, so you can check it. Before, it only said the export was interrupted.
- Luna, Milo, Luca, Suki and Selene are no longer offered in Safari 18 and older, nor in any browser on an iPhone or iPad running iOS 18 or older. There, their exported video came out without the video behind the captions. They stay available in Safari 26 and later and on iOS 26 and later.
- Apollo, Nina, Pippa and Suki are no longer offered in Firefox, where their exported video lost the captions on some frames. They stay available in Firefox on iPhone and iPad.
- In the preview, a click between two lines of a caption that sit far apart, as in Suki, now reaches the video instead of selecting the caption. Once a caption is selected, you can still drag it from anywhere inside its outline.
- Picking a template that splits lines and scenes differently now reshapes the scenes you split, joined, added, edited or retimed by hand to fit it. Before, they kept the shape they had under the previous template. Undo brings the old shape back.
- The Key moments family of templates is now called Magazine: the looks where the text takes over the frame, with an oversized word, tall stacked lines, or letters blended with the video or set behind the person. They work for a whole video, not only its key moments. Templates you saved from one of them move with the family.

### Removed
- The Zara and Kai caption templates. A project that used one opens with Mira in its place.

### Fixed
- When the browser can no longer read the video you are editing, because the file was moved or deleted or the browser let go of its copy, the editor looks for another copy and, if it finds none, asks you to pick the file again. Before, the preview froze on its last frame and the page could stay on "Loading project".
- In-browser transcription no longer skips part of what is said in a short video. In a video shorter than half a minute, a few seconds of clear speech in the middle could be missing from the transcript without any notice.
- The panel that opens when you click a word now starts from how that word looks. Before, a word a template draws differently, such as an emphasized word in a heavier weight or another color, showed the sheet's plain values instead, and the color picker opened on white.
- A style you save keeps the colors you changed. Before, a change to a color the style's presets set, usually the highlight, went back to the preset's color when you applied the saved style. Styles saved before this fix keep the old color: pick the color again and save the changes.
- Captions that mix alphabets, such as English with a word in Arabic, now sit at the same height whatever the browser and whichever style you picked first. Before, the text could sit a few pixels higher or lower.
- In Safari 26 and later, and in any browser on an iPhone or iPad running iOS 26 or later, videos exported with Luna, Milo, Luca, Suki or Selene keep their effect. Most frames used to show the captions without the video behind them, so Luna's and Milo's blended words came out plain white.
- Levi and Noor no longer look bolder and wider in Safari than elsewhere, and Noor keeps its thin outline there. Both now use the one weight their font has.
- In Safari, videos exported with the Selene style keep the glass plate's rounded corners and its shadow.
- In Safari, the blended words of Milo, Luca, Luna and Suki no longer turn plain white in the editor once they have appeared.
- In Safari, captions now break into lines where they do in Chrome and Firefox. Picking a template could leave its lines split for a different font, in the editor and in the exported video, until something else changed the captions.
- In Safari, the glow and shadows of Hugo, Sara, Cleo, Enzo and Yuki now show in the editor. They also stay on Mira, Lewis and Pepper when you set their outline to zero.
- In Firefox, exported videos with the Selene style no longer show dark boxes behind the words.
- An export that fails because your device is out of space now says so, and suggests what to try: free up space, save to a different drive, or export at a lower resolution. Before, it only asked you to try again.
- On a Mac, captions can go behind the person. Finding the person in the video failed there.
- Starting a project from a video the browser can open but never shows a frame of no longer waits forever. The project opens without a thumbnail.
- Exports and the editor preview no longer fail at the very start on computers whose video hardware turns down the first frame ("Encoding error", seen on some Windows computers). The video is encoded without the hardware instead, which can be a little slower.
- In Naya, the word being said keeps its outline in Safari, and the emojis no longer get a heavy black border on Windows.
- In Freya, the emojis no longer get a heavy black border on Windows.
- Quotes in Spanish get the quote style when the punctuation sits outside the marks, as in «no puedo», or "basta ya". Before, the quote was not recognized and kept the plain style.
- With the Sequential color recipe, cutting a whole caption out of the video no longer shifts the colors of the captions after it in the exported video. They now keep the colors the editor shows.
- In a video whose captions alternate between sheets, such as one per speaker, Boba's sticker tilts and where Miso, Naya and Ren put their emojis now come out in the exported video the way the editor shows them. Before, every caption after the first change of sheet could come out with a different tilt or emoji position.

## [0.6.0] - 2026-10-14

### Added
- Export the animated captions as a video of their own, to use them as a layer in another video editor. Choose "Export captions instead" at the bottom of the export dialog, then "Captions as a video". The background can be transparent, in a WebM file (VP9) with transparency, or a solid color to remove with a chroma key. The file has the same size, frame rate and length as your video, and the audio is optional. Some video editors need a plugin to read transparency in WebM. If a style in your project uses the video, such as a blur or a blend, the dialog warns you that it will look different. The parts of those styles that show your video stay transparent, and blended words are exported without the blend, so you can apply it again in your video editor.
- Change any keyboard shortcut. Press `?`, or use the keyboard button in the editor's toolbar, to see every shortcut and set your own keys. A key another shortcut already uses asks before it moves over. Your keys are kept in this browser, and tooltips show them.
- Correct a transcript without leaving the keyboard. While typing in a scene, Alt+↑ and Alt+↓ move to the previous or next scene and take the playhead with it, Alt+Shift+↑ and Alt+Shift+↓ join the scene with its neighbour, Alt+Enter plays from the start of the scene, and Alt+K plays or pauses. On a Mac, Alt is ⌥.
- An Effects tab for a single element, in the panel that opens when you click a word, an emoji or a scene in the preview. It is separate from the sheet's Effects tab. Blend the element with the video, which inverts the video behind it so it reads on any background. Or put a single word or emoji behind the person while the rest of its scene stays in front. The two work together, and a blend over the person inverts the person too.

### Changed
- New keys to step through the video: ← and → move one frame, Alt+← and Alt+→ one word, Shift+← and Shift+→ one scene. They replace holding F, W or S while pressing an arrow. The step buttons in the player's settings menu now show only on phones.
- "Hide behind person" for a scene moved from the scene's menu to the element panel's Effects tab.
- The subtitle file export moved behind "Export captions instead" at the bottom of the export dialog, next to "Captions as a video".

### Fixed
- In an exported video, the person passing in front of the captions moves smoothly. With a style that reads the video, such as the frosted ones, they held still for a moment and then jumped.

## [0.5.0] - 2026-10-01

### Added
- Edit the timeline by scenes. "Edit by" in the timeline's eye menu switches between words and scenes. At the scene level each scene is a block you can move or trim, and carry along with every scene before or after it from its menu or with Shift-drag. Double-click a scene to edit its words without leaving the scene level.
- Start a video from your own subtitle file instead of transcribing it. "Use subtitle file instead" in the start dialog takes a SubRip (`.srt`) or WebVTT (`.vtt`) file. Each caption keeps the file's timing; when each word appears inside it is estimated, unless the file times every word.

### Changed
- The timeline's waveform shows up right away after a transcription, because it reuses the audio the transcription already read. While a waveform is still being read, its strip says so instead of staying empty.
- Ezra's words scale in subtly instead of fading in, and its large word slides in for longer.

### Fixed
- In-browser transcription puts words on time. They appeared about a quarter of a second after being said, and the last word could run past the end of the video.
- In-browser transcription no longer drops whole sentences next to a pause. In videos longer than about half a minute, the speech around a pause could vanish from the transcript without any notice.
- A scene's start or end dragged by hand on the timeline stays where you put it. Changing a style or a sheet setting used to snap it back.
- A scene moved to another sheet takes that sheet's timing right away, instead of keeping the old one until the next edit. Ezra's large word also accounts for a caption from another sheet that takes over sooner.

## [0.4.1] - 2026-09-27

### Fixed
- Ezra's smaller lines wrap inside the frame instead of running off its edge, and more of its captions get a word on a line of their own.

## [0.4.0] - 2026-09-27

### Added
- Edit several scenes or words at once from the desktop transcript. Change their style, move scenes to another sheet, place them behind the person, edit word tags, or delete the selection.
- Choose separate fonts for the alphabets used in your captions. The preview and export use the same choices, and old projects are upgraded when they open.
- Five caption templates: Sol, with handwritten accents and a coloured glow; Nova, with bold two-line captions and six colour variants; Ada, a karaoke pill on a light plate; Rhea, two lines where the bold weight moves to the line being spoken; and Ezra, which lifts one word of each caption onto its own line as a large serif. A new Hook sheet now starts on Ezra.
- The template gallery marks templates added in the last two weeks as New.

### Changed
- A scene's timeline menu opens on the first press and now includes Redistribute. The timeline also works when the transcript is empty.
- The word tag menu shows only tags the current template styles.
- Exports with long cuts are much faster because removed sections of the video are skipped instead of decoded.
- Removed "Group scenes by rule" from the transcript menu.

### Fixed
- A caption written entirely in English inside an Arabic or Persian project no longer starts with its closing full stop. One reading `This is a test.` used to paint as `[.] [This] [is] [a] [test]`.
- A word-by-word template no longer paints a second highlight over a stray full stop. When a caption ends on an English phrase inside a right-to-left project, the full stop paints at the opposite end of the line from the word it follows, so two highlights appeared at once while a single word was spoken.
- Picking a template no longer leaves a caption on one line past its maximum width until the next edit. The lines were measured before the template's font had loaded.
- The start dialog no longer waits forever on a video the browser never finishes reading. After three seconds it shows the same notice as an unreadable file. The "Analyzing video" line is now a spinner on the Start button.
- Undo brings back the line breaks of the scene you are editing in the transcript.
- First-run transcription no longer depends on an external host for its runtime files. Model downloads can also use a configured `VITE_MODEL_RELAY` when their normal host is blocked.
- Exports no longer fail on iPhone or iPad when the browser stops reading the originally selected file. The app keeps another copy during the edit and asks for the file again only when no readable copy remains.
- Opening a saved project with missing video data now asks you to select the file again. A project that is genuinely absent says so instead of suggesting a reload.
- A failed export shows its error on the first attempt instead of requiring a second press of Export.
- Adding or joining scenes around cuts no longer places them inside removed video, deletes scenes hidden by a cut, or fails when every existing scene is cut.
- A playable video is no longer rejected just because the browser cannot create the optional fast preview. If the browser cannot export it either, the export dialog says so before rendering begins.
- Videos are no longer rejected as damaged just because the player could not read their duration. Files the browser cannot access now get a separate message.
- Firefox no longer offers Theo because its exports render with artifacts there.

## [0.3.0] - 2026-08-30

### Added
- Five more templates: Enzo, Hugo, Sara, Lewis and Pastor. Thirty-six in the gallery now. Pastor is the first template that asks for its captions to sit behind the speaker.
- The template gallery is grouped into families: Modern, Key moments, Viral, Classic and Lab. Two of them show a short clip playing over real footage instead of a still swatch, because their look either composes against the video or lives in what it does with the words over time.
- Colour presets on most templates. The Preset field in the Style tab used to appear on four templates and now appears on twenty-four. The first preset is the look the template already ships with, so nothing you picked before looks different until you choose another.
- Add a Hook or a Peak sheet from the "+" beside the sheet chips. Each one is offered only when your transcript holds words that belong on it, so the button never creates an empty sheet.
- Reset a whole sheet to its template default, from the sheet chip's menu. One step reseeds every tab at once, typography, style, layout, effects, motion and your own CSS, and clears the edits you made on individual words and scenes under that sheet.
- Captions that sit behind the speaker are measured while you work, with no dialog to wait behind. The measurement covers only the stretches captions occupy, runs a piece at a time starting from where you are, and fills in a stretch it had never looked at when you move a caption there. Playback pauses only when it reaches one of those, and a finished pass reports how many scenes it will lift.
- The language list in the start dialog is ordered by what you are likely to want: the ones you pick most, the one you picked last, the ones your browser and your timezone suggest, then a popular set, then the rest alphabetically.
- A warning before a long video is transcribed in the browser, past ten minutes on a computer and past two on a phone. Speed and accuracy there depend on the device, and a long video on a weak one is a long wait.
- The projects list takes a video dropped anywhere on it, and each card carries the video's length and a menu for renaming and deleting.
- A Support panel behind the heart button in the toolbar, listing the ways to help the project: share it, star the repository, leave a review, send feedback, or donate.

### Changed
- Captions break at the width they really render at. The arithmetic behind the line breaks counted a space between every pair of words that captions never have, spent letter spacing everywhere except after the last letter, and read a single typeface for every word whatever size the template gave it. Measured against the same words laid out by a browser, it was running eight to eleven percent over. A line now holds about a tenth more, and every template's width was retuned against the corrected number. The default width is narrower as well, so a full line stays clear of the action rail that the short-form players draw down the right edge.
- Changing a template clears every hand edit under that sheet. Edits on words and decorations used to survive, keyed to values the new template knows nothing about, so they rendered as nothing at all or as noise you could not find and undo. Returning one scene to the automatic decision about sitting behind the speaker is part of that same step now, and the scene menu keeps one switch rather than two that read as two ways to do the same thing.
- Preparing the preview stops once it is no longer worth the wait. How long a video takes to prepare depends on the machine and on how the video was recorded, and the old limit tried to predict that from the file alone. It turned away long videos that would have been quick, and it kept you waiting on short ones that were not. The preparation is now timed while it runs and stopped when it passes what the video earns: around twenty seconds for a one minute video, rising to ninety for ten minutes or longer. One that is clearly going to run over is dropped in the first few seconds instead of at the end. When it stops, your video plays right away, and you can ask for the precise preview whenever you want from the timeline.
- Opening a saved project no longer prepares its preview again. A project you had opened without one used to repeat the whole preparation every single time.
- Exports redraw the captions only when they change. Three things stood in the way. Any style that draws its outline with an SVG filter was redrawn from scratch on every frame, including the long stretches where nothing on screen moves. The drawing was done in fixed chunks of frames, so the same caption came back around to be drawn again a few frames later even when nothing about it had changed. And the styles that read the video's own pixels, the frosted ones and the ones that blend, were redrawn once per frame no matter what. A caption that holds still is now drawn once and reused for as long as it holds still, which is where the saving is largest: exports at high resolution, where each drawing is the expensive part, and phones, where one of those pixel-reading styles took 160 seconds and now takes 59. Styles whose effect genuinely changes every frame, like the one that flickers, redraw exactly as before.
- Exporting no longer waits for the project to be saved. The save ran before anything appeared on screen, so over a slow connection that was twenty seconds of nothing at all. It runs alongside the render now, and it is skipped when nothing has changed since the last one.
- The Highlight tag is now called Peak. Fourteen templates already use "highlight" for the word being spoken right now, and the tag means something else: the closed phrases a video is built around. A template styling `.highlight` for the tag needs `.peak`, and kel's `tag-bg-color` control is now `peak-bg-color`. Projects saved before this are converted when you open them.

### Fixed
- Safari opens videos that have sound. Safari before version 26 ships only the video half of the toolkit the app checks for, so every video with an audio track was refused a moment after you dropped it. The check now asks for the audio half only on the paths that actually decode audio, and transcription falls back to the browser's older audio decoder where the newer one is missing. That fallback also handles long videos: it used to read the whole soundtrack at once, which ran a phone out of memory on anything past a few minutes, and now works through it a minute at a time.
- A video the browser genuinely cannot open no longer suggests converting a file that is already MP4. When both attempts at reading the audio failed, only the first was reported, so the advice named the wrong problem.
- A caption whose movement lives in a decoration is no longer exported as a still image. The export decided whether a caption was moving by reading the caption itself, which cannot see an animation attached to a shape drawn beside it. Pepper's growing pill is the one that showed it: it played in the preview and was a still image in the exported file.
- Typing your first caption into an empty transcript paints it on the video. A video with no speech opens with nothing in the transcript, and the first scene added to it landed under no style sheet at all, so the words read back correctly in the transcript panel while the video stayed bare.
- A full disk no longer costs you the project. Reading a project was also writing a timestamp, and a browser with no room left refuses every write, so opening any project failed with no message and sent you back to the list. Alongside that: a video you re-select is attached even when it cannot be kept, and a full disk now reports once instead of twice with two notices that said nearly the same thing.
- A preset survives a template change. Twenty-four of the thirty-six templates ship presets and the rest ship none, so passing through one of those collapsed your choice permanently, with no error and no way back.
- A control a template gained after you saved a project reaches that project. The value was missing rather than set to its default, so the control did nothing at all. Fonts are where it showed: the exported video fell back to a system typeface while the preview looked right.
- Fixing a typo no longer removes the gap-free padding from the scene.
- Sentences and clauses break correctly in Arabic, Persian, Urdu, Chinese, Japanese and Korean. The splitter looked only for the punctuation Latin scripts write.
- A Hook or Peak sheet reads in the project's own direction. Both arrived left to right inside a right-to-left project, which puts the closing full stop at the wrong end of the line.
- Cancelling the prepare-video dialog takes the template back. It used to leave the sheet on a template that needs captions behind the speaker with no measurement to support it, so the effect you picked never appeared. And hiding one scene behind the speaker by hand no longer removes the offer to measure the whole video, which it did permanently, reloads included.
- Captions in Russian, Ukrainian, Serbian, Greek or Hindi land on a typeface the style chose. Most of the heavy display faces caption work starts from carry no letters for those alphabets, so those captions were drawn in whatever your device happened to supply, which differs from one machine to the next and matches nothing the style intended. Each style now names a stand in for them that carries its own voice, the way the Arabic and Hebrew ones already did.
- The fast preview notice claimed everything worked without a prepared preview. Styles that place captions behind the speaker cannot play until it is ready, and the notice says so now.
- Transcription in the Docker image runs on every core instead of one. The image was serving the app without the two headers a browser wants before it will hand a page shared memory, and the speech model falls back to a single thread without them. On one machine that was 20 seconds of inference on a video that takes 13. Chrome and Firefox pick this up; Safari does not implement the header it rests on, and stays as it was.

## [0.2.1] - 2026-08-14

### Fixed
- In-browser transcription no longer fails the moment the speech model finishes downloading. The published build was resolving an older inference runtime than the current model weights can be read by, so the session never opened.

## [0.2.0] - 2026-08-14

### Added
- Style one element on its own. Click a word, a scene or an emoji in the preview and a panel opens over the editor with that element's own typeface, size, weight, colour, rotation and place in the frame. Setting a field further out takes it back from everything inside, so painting a whole caption yellow reaches the word you had made blue. Beside the fields is the CSS they write, editable: anything the fields do not cover, you write yourself, and a field whose declaration your own line has taken over dims and says so rather than pretending to still be in charge.
- Pick how the captions move. A Motion tab offers a grid of drawn cards for each part: how a scene enters, how its words arrive one after another, how its emojis do. Picking one plays that element's own stretch of the video so you see the choice rather than read its name, and pressing the chosen card again replays it. Answer for the one element you picked, or for a whole style sheet at once, in which case every caption under it follows. The card selected when the tab opens is the entrance the template already applies, so you see what you have before replacing it, and a template whose look does not survive being animated locks the panel and says why.
- Where an animation has something worth dragging, its controls sit beside it. A distance, a direction, a duration, an overshoot, a swing, whichever the animation you picked actually has.
- Editing a style sheet's own CSS now warns about `!important`. In a template stylesheet it is not a strong rule but an unreachable one, and it silently switches off every control the editor offers for that template, the colour picker and the size slider included.
- Style the opening scenes of your video as a hook. In the transcript's scene actions menu (the wand icon), "Set hook scenes" lets you click through the first scenes to mark them; they move to a Hook sheet with its own template, style and effects, and go back to Main when you clear the selection.
- Export the captions as a subtitle file, to carry them into another editor. "Export subtitles instead" at the bottom of the export dialog writes SubRip (`.srt`), WebVTT (`.vtt`), Advanced SubStation Alpha (`.ass`), SubViewer (`.sbv`), or the plain transcript as `.txt`. Cut sections are accounted for, so the file lines up with the video you export from the same project, and the text comes from your transcript, so punctuation and capitalization are there even when the style you picked drops them from the captions on screen. An optional word-level timing switch times each word rather than each phrase; the dialog says what that costs in the format you picked, since some carry it inside a normal entry and others can only reach it by making the file several times longer. Your caption design stays in tscaps: these formats carry text and timing, not the look.
- Right-to-left captions. Arabic, Hebrew, Persian and Urdu now read in the correct order instead of coming out word-reversed, in the preview and in the exported video alike. The direction is picked from your transcript when the video is transcribed, and a Direction field at the bottom of the Typography tab lets you change it. Persian, Hebrew and Urdu joined the language list in the start dialog.
- Linked sheets: tie two or more sheets into a group so a single style edit (font, size, template, effects) rides across every sibling while each keeps its own preset. Multi-speaker projects link all speaker sheets by default. Unlink or relink from the chain icon on each sheet chip.
- Group scenes by tag: the "Group scenes" dialog can now send every word carrying a chosen tag (number, quote, emphasis, and the rest) to a sheet at once. Only the tagged words move, splitting into their own scenes on the target sheet; the surrounding words stay where they are. A toast reports how many scenes or tagged words moved.

### Changed
- The style controls speak one vocabulary across the gallery. The same knob now carries the same name, unit and range whichever template you are on, and a few that had been doing two jobs at once were split apart, so tuning a template's shadow no longer recolours its outline. Your saved projects carry their tuning across.
- Style controls are split into a Style tab and a Motion tab. Anything that is only about movement renders beside the animation it moves rather than among the colours. The single "Animation intensity" slider that some templates shipped is gone, replaced by the animation's own controls: it could only make one movement bigger or smaller, and there is now something finer to reach for.
- Changing a template keeps the work you did on individual words. It used to clear every word's size, colour and position along with the scenes'. Only the scenes' styling goes now, which is what changing the look of the captions is about.
- Bringing a VTT file keeps the word timings it already carries. WebVTT can mark when each word is spoken, and those marks used to be thrown away and the timings guessed from how long each word is to write. A file that carries them now lands its captions exactly where it says, which matters for the word-by-word styles.
- Local (in-browser) transcription is much faster and shows a real progress bar throughout. It uses multiple CPU threads when the browser allows, runs on smaller model weights that download about 4× faster and infer noticeably quicker without a meaningful accuracy drop, and reports actual progress during transcription instead of an indeterminate spinner. Audio extraction uses less memory on long videos, streaming the audio out of the file track by track instead of loading the whole video into the browser's audio decoder at once. A new Medium option in Advanced trades a longer first-run download for higher accuracy. When your browser genuinely can't decode a video's audio, the message now says so and suggests converting to MP4 (H.264 + AAC).

### Fixed
- The speech model is kept between sessions. A browser that refuses to store it left every later session downloading it again with nothing on screen saying why. It now downloads once, and when it genuinely cannot be kept a notice says so and tells a full disk apart from a private window.
- The selection outline follows what it frames. Resizing a word from its panel left the outline at the box the word had when you picked it, and a caption playing its entrance slid out from under its own outline.
- Clicking the space around a word selects the scene again. A click that missed every word snapped to the nearest one from much too far away: measured, that was swallowing 87 to 92 percent of the area around a line, leaving the scene barely pickable. The reach now only grows where a word is genuinely too small to hit, which is what it was there for.
- A caption nearly as wide as the video can be moved. It snapped to a side guide at every position it could reach, pulled right when you asked it to go left, and could not be pushed out of frame at all. A caption now hangs at most half out of frame on any side and never goes missing.
- In-browser transcription no longer fills longer videos with duplicate lines or looping filler phrases. On videos past about half a minute the speech model would sometimes transcribe the same stretch of audio twice at window boundaries, or get stuck repeating a short phrase ("like, oh, I'm going to be, like, oh…") until it ran out of budget. Both landed verbatim in your transcript, and both are now caught and dropped before they reach the editor.
- Scene tails now follow your edits in both directions. If Gap-free was on, each transcript edit added another second to every scene's tail, so after a dozen edits scenes were hanging on screen several seconds after the speech had stopped. And once a scene had stretched, nothing pulled it back in: moving a later scene's first word earlier left the scene before it still covering that word. Padding now settles at one second past the last word and gives the room back as soon as there is less of it.
- A scene time you set by hand is no longer lost when you retime a word. Editing any word inside the scene wiped the start and end you had chosen and snapped the scene back to its words.
- Kel no longer shifts the line sideways as it plays. The word being narrated switched to a heavier weight, which takes a different width under any font other than Kel's own, pushing every word after it along.
- Running out of browser storage no longer costs you the transcription you just waited for. Preview preparation falls back to the original video, and a failed save shows a notice you can dismiss instead of blocking export behind an error that never cleared.
- Transcription can be retried after the speech model fails to download. A dropped connection used to leave it broken for the rest of the session, behind a message that suggested trying a shorter video.
- The start dialog no longer sits on "Analyzing video" forever with files that don't declare their length (common with screen recordings and fragmented MP4). The length is now read from the video data itself, and if the file truly can't be read, a message says so and suggests re-exporting it as MP4.
- Videos without an audio track now open the editor with an empty transcript so you can add captions by hand, instead of failing with a transcription error. The start dialog warns upfront that there is no speech to transcribe.
- Videos your browser can't actually decode (common with HEVC / iPhone footage) now fail right after the drop, with advice to convert to MP4, instead of minutes later after transcription already ran.
- The editor no longer hangs on "Loading project" when the preview can't open the project's video. A dialog explains what happened and leads back to your projects.
- Cuts panel no longer reveals the transcript and audio waveforms out of sync. A spinner shows while audio is analyzed, and both appear together once ready.

## [0.1.3] - 2026-07-13

### Fixed
- The Docker image now mounts the app correctly. Previously the container served a blank page because the router basename didn't match the served path.
- Loading caption reads "Opening" instead of "Downloading project video" — the previous wording overstated what happens when a project is read from browser storage.

## [0.1.2] - 2026-07-12

### Fixed
- Docker image builds no longer require network access to `api.nuget.org`. The `onnxruntime-node` native postinstall (which downloads a Linux/GPU binary the browser bundle never uses) is skipped, so builds succeed on runners that cannot reach NuGet.

## [0.1.1] - 2026-07-12

First tagged release. Everything below has landed since the last rolling `:latest` push.

### Added
- Hide text behind person: captions render behind the on-screen subject, with live preview, per-segment override, and a prepare-video step when a template needs the effect. Runs entirely in the browser.
- Cuts module: automatic silence removal, resizable cut spans, transcript syncs with cuts, cuts respected in preview and export.
- Mobile playback keeps the screen awake, bottom-sheet resize is refined, and timeline drag feels better on touch.
- Preview video player rebuilt on a canvas surface with WebCodecs decode. This gives higher precision at the frame level, which is required by features like cuts. The native `<video>` player is still available via `VITE_PREVIEW_SURFACE=native` as a fallback.
- Preprocessing stage now generates a video proxy in 480p for the preview. It is useful for other features like *hide text behind person*. It can be disabled with `VITE_PREVIEW_PROXY_ENABLED=false`.
- Emojis effect: decorate captions with emojis.

### Fixed
- Editor video box sizes against the actual column height so aspect ratio holds through layout changes.
- Blocked IndexedDB upgrades surface a dialog instead of hanging.

## [0.0.1] - 2026-06-11

Initial public preview. This entry documents the state of the rolling `:latest` image at its first export, before the project used semver tags. It is included for reference and was never published as a tag.

tscaps is a client-side video editor for burning subtitles into video, running fully in the browser with no backend and no upload.

### Added
- In-browser transcription via WebGPU Whisper, with model-size fallback for low-end devices and a warning for mobile.
- HTML + CSS caption engine: templates author captions as styled DOM, rasterized per frame through SVG `foreignObject` for export.
- MediaBunny-backed export pipeline with configurable resolution and bitrate, service-worker streaming to disk for large exports, and pre-export font collection.
- Overlay editing on the preview: click-to-select segments and words, drag to move, resize handles, and rotation gestures — all commit as per-word / per-segment overrides.
- Captions / transcript editor: edit word text and timings, split into graphemes, split and join lines, find current scene, keyboard navigation, undo/redo across text inputs.
- Style sheets: multiple caption styles per project, per-scene assignment, sheet matchers, multi-speaker templates, and per-segment / per-word style overrides.
- Templates system with a bundled catalog, categories, favorites, JSON + CSS authoring, control fields (typography, colors, layout, effects, SVG filters with CSS vars), custom font uploads, and an assets library.
- Effects: gap-free, remove-punctuation, boundary-aware segment splitter, balanced-line splitter, scaled-character splitter, dynamic sizing.
- Video-frame layer for templates whose visuals depend on the underlying pixels (frosted glass, blend modes).
- Mobile-friendly layout: resizable panels, simplified captions editor, OS theme detection.
- Self-contained Docker image for running the editor locally.
