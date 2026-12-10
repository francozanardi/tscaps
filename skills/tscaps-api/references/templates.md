<!-- Generated from the description in each built-in template's template.json. Do not edit by hand. -->

# Tscaps Built-in Templates Catalog

Use any of these 58 built-in `templateId` values when creating video automation jobs via `POST /v1/automation-jobs`. `mira` is the default.

Each template defines a distinct typographic voice, layout geometry, entrance animation, and active-word highlighting behavior.

A program with an API key can read this list, with each template's preview and the style controls it accepts, from `GET https://api.tscaps.io/v1/caption-templates`.

To modify an existing style or create a custom template (with your brand colors, fonts, or layout), design and save it in the web editor at `https://tscaps.io/app/projects`, then copy its ID from `https://tscaps.io/app/developers/templates`. Custom template IDs can be used in `templateId` just like built-in templates.

---

## Modern

- `mira`: Small Montserrat sans on one line, in lower case, with a thin black outline and a soft shadow; quotes turn italic gold and emphasized words go bold and larger. Light and unobtrusive.
- `enzo`: Heavy Inter sans in natural casing with a crisp upward shadow; words tagged as emphasis or names switch to a larger italic EB Garamond serif with a glowing accent, so a few words per sentence stand out. Polished, editorial look.
- `nova`: Two lines of Poppins with a size hierarchy: the first line bright yellow and half again as large as the white second, both rising in from a blur. Bold, headline-like look.
- `wren`: Short captions of heavy, tightly tracked Poppins in two lines stacked so close the closing line climbs into the opening one, the closing line drawn larger, under a deep soft shadow; each line comes in whole as it starts, rising from below or sliding in from the right out of a blur, the two lines of a caption taking different moves, some opening lines sliding in a word at a time, the colour developing once a line has landed; about two captions in three turn their closing line (or, when transcription marked one, its key word) into a glossy peach-to-cream sweep over a silver opening line, the rest stay white, some short opening lines lean into italics, and each caption ends on an amber full stop. Polished creator look for talking-head reels, tutorials and explainers.
- `ivy`: Short captions of heavy, tightly spaced white Inter, each word fading in the moment it is said; the word of four or more letters the speaker draws out longest lifts onto its own row, in captions chosen so two plain ones fall between, in a larger caption whose words blur into focus, as a neon-green Playfair Display italic with a soft glow, its letters rising into place one after another and overlapping the white words around it. Punchy, editorial look for talking-head hooks, tutorials and creator reels.
- `sol`: Two-line pairing: a thin minimal Montserrat line on top and a larger golden handwritten Kalam script below, with a warm glow and a bouncy pop-in. Warm, personal look for lifestyle, travel and wellness.
- `selene`: Clean Montserrat sans on one line inside a translucent frosted-glass capsule that blurs the footage behind it. Soft, premium look that stays legible over busy video.
- `rhea`: Two-line Montserrat sans in natural casing with a soft shadow; the line being spoken is bold and the other light, so the weight follows the speaker down the caption. Calm, modern look for interviews and podcasts.
- `margo`: Bold Playfair Display serif in warm cream with a fine brown outline and a soft, wide shadow; quotes turn italic in a warm accent and emphasized words go heavier. Editorial and warm, for stories, advice and voice-overs that read like a magazine.
- `suki`: Small white Inter words shown one at a time low in the frame, sliding in with a sideways blur, while the punch word of each phrase drops in at the top of the frame in heavy, tightly spaced Inter that blends into the footage, the words said before it tucked small over its left edge; names and numbers blend the same way. Editorial, premium look for talking-head stories, vlogs and lifestyle reels.
- `hugo`: Bold Gabarito uppercase in balanced two-line blocks; spoken words flash in, with a soft halo bloom and accent color on key words. Confident, modern look for business and motivational clips.
- `sara`: Antique IM Fell English serif with a soft layered glow; words fade in gently and emphasized ones grow 1.4x. Literary, old-book mood for history, poetry or narrated stories.
- `noor`: Massive single-line Anton uppercase filled with a warm gold gradient and a golden halo glow, settling in softly; quotes turn green and emphasized words go white-gold. Luxurious, premium look for money, luxury and motivation content.
- `cleo`: Single-line Lora serif in natural casing with a calm settle-in; quoted speech gets its own color, names turn italic and emphasized words go extra bold. Literary, refined look for book talk, essays and calm narration.

---

## Magazine

- `ezra`: Small light Inter, left-aligned, with one word per caption set as an oversized bold Playfair Display serif across the frame's width; words scale in and the big word slides in from the left. Editorial, magazine look.
- `soren`: Clean medium-bold white Inter captions where words rise crisply as spoken and past words subtly dim to keep focus on the active word; at most every other caption lifts a word that stays on screen long enough onto an oversized condensed Oswald uppercase row that slices upward out of a horizontal matte, framing short top and bottom lines in an editorial diagonal box (top left, bottom right) or anchoring left or right when the big word opens or closes. Restrained, versatile look for tech, business, podcasts and talking-head reels; needs no tags.
- `aris`: Small white Inter in natural casing, one or two words at a time, with the punch word of a sentence in italic yellow, or alone and large when it is a caption by itself. The hook and the key phrases take the frame over: huge heavy uppercase stacked tight and left-aligned, each word clicking in as it is said. Editorial, high-energy look for talking-head reels, opinions and advice.
- `vida`: Small cream EB Garamond italic for most of the video, with the hook and the key lines set whole as a film poster: a line of Garamond italic and one word in huge Anton uppercase, the caption's last or else its first, each word appearing as it is said. Where the person stays steady in the shot, a poster that ends on its big word rises to the top of the frame and passes behind them, like a magazine masthead; elsewhere it sits in the lower half. Cinematic look.
- `pastor`: Single-line gold Manrope sans that switches to giant Anton uppercase placed behind the person on screen, spanning the frame width, wherever the scene allows it. Cinematic, magazine-cover look for talking-head reels and storytelling.
- `cora`: Bold off-white Inter on one line, with the occasional caption set as a cover poster wherever one of its words can carry it: tight black-weight Inter around that word, huge, in Fraunces italic with a yellow-to-orange gradient, each word appearing as it is said. The stressed word between posters in warm yellow. Loud, warm magazine-cover look for talking-head videos; needs no tags.
- `edie`: Quiet one-line white Inter for most of the video, with the hook and the key lines set whole as an editorial poster: tight heavy Inter around one huge Fraunces italic word, each word appearing as it is said. Magazine-cover look for talking-head videos.
- `elio`: Tall condensed Bebas Neue uppercase stacked 2 to 6 lines in the middle of the frame; words rise in as spoken, with size and weight boosts on emphasized terms. Big poster-style look for punchy talking-head reels, announcements and motivational clips.
- `milo`: Retro Lobster script paired with an oversized bold Anton uppercase word that inverts the footage beneath it; lines slide in from opposite sides after pauses. Bold, stylized look for lifestyle reels, vlogs and storytelling.
- `luca`: Handwritten Caveat script with the closing word set as an oversized bold Anton uppercase that blends into the footage; lines slide in at pauses with a soft shadow. Artistic, scrapbook look for vlogs, travel and personal stories.
- `luna`: Bold Poppins uppercase anchored on the upper left, using a difference blend that cuts a negative of the video through the letters; words reveal with a crisp vertical rise. Striking, design-led look for fashion, design and creator reels.
- `levi`: Heavy Anton uppercase in a tall narrow column of 4 to 8 stacked lines down the left side, with a subtle vertical gradient and soft shadow, fading in line by line. Dramatic poster look for quotes, opinions and storytelling.

---

## Viral

- `loki`: MrBeast-style comic caption: Komika Axis uppercase with a thick black outline and deep drop shadow, bouncing in elastically, with the active word in bright yellow. High-energy look for gaming, challenges and entertainment.
- `lewis`: One word at a time in ultra-bold Gabarito with a black outline, popping in fast, with contextual emojis on by default; key words light up cyan and rhythm accents neon green. Fast-paced, high-retention look for shorts and reels.
- `pepper`: Condensed Anton uppercase on one line with black outlines; a terracotta-orange pill grows behind each word as it is spoken. Bold word-by-word highlight look for viral talking-head clips.
- `naya`: Hormozi-style viral caption: bold condensed Anton uppercase with a thick black outline, the active word popping in bright yellow, and animated contextual emojis above the text by default. The go-to look for punchy business, coaching and podcast clips.
- `miso`: Two-line karaoke caption: heavy Poppins capitals in white with a thin black edge, two balanced lines where the one being said stands larger than the other, and the word being said lit in colour (neon red, cyan or magenta by caption in Neon, yellow, green or red in Traffic light, one colour in the other presets). Emojis transcription suggested sit in a row above or below the caption, each coming in with a move of its own. Fast and punchy.
- `ren`: Hormozi-style word-by-word caption: heavy Montserrat uppercase with a thick black outline and hard shadow, each word springing in with a bounce the moment it is said; the word being spoken flashes green, punch words and names stay yellow with the punch words a size larger, and animated contextual emojis sit above by default. Maximum-retention look for business, coaching and podcast clips.
- `juno`: Chunky italic Bungee uppercase with an elastic pop-in bounce and a layered 3D shadow extrusion; the active word turns bright yellow. Loud, retro look for entertainment and hype clips.
- `tito`: Chunky retro Bungee display with an isometric drop shadow; words bob in a staggered wave and the active word glows neon mint. Playful arcade look for gaming and fun content.
- `apollo`: Liquid-chrome caption in the Y2K style: heavy italic Inter uppercase cast in polished silver with a dark horizon line through the letters and a thin ink outline, a bright glint sweeping across each word as it is said; punch words turn to holographic chrome and catch a twinkling sparkle. Flashy, premium look for music, fashion, hype and product reveals.
- `ivo`: Condensed Anton uppercase on two label strips: a solid black bar on top overlapped by a crooked lime tape strip, wobbling in. Bold collage, sticker-like look for reviews, lists and announcements.
- `remi`: Large handwritten Caveat script; words snap in one by one with a bouncy rotating pop and turn warm pastel gold as spoken. Friendly, casual look for lifestyle, food and personal vlogs.
- `tala`: Single-line condensed Anton uppercase inside a dark tape strip that flips to high-contrast yellow with black text on emphasized words. Bold, punchy look for hot takes and reactions.
- `freya`: Heavy condensed Anton uppercase with tight line spacing, a chromatic red-and-cyan glitch burst on entry, no punctuation, and contextual emojis by default. Edgy, energetic look for trends, music and hype content.

---

## Classic

- `yuki`: Plain white Inter subtitles, whole sentences in natural casing, with a subtle drop shadow and a gentle fade-in. Minimal, like a film's subtitles.
- `theo`: Broadcast-style karaoke subtitle on a translucent dark backplate: upcoming words dimmed grey, the active word gold, past words white. Familiar, highly readable look for interviews, tutorials and long talks.
- `vera`: Professional Inter subtitle on a translucent dark strip, with a vibrant blue pill landing behind the active word. Clean corporate look for business, product and educational videos.
- `pippa`: Highlighter-pen caption: bold Poppins in natural casing, white with a soft shadow, with a yellow marker stroke sweeping behind each word exactly as it is said and the letters turning to ink as it passes, so a finished caption reads like a highlighted line in a textbook; punch words and names are marked in pink. Clear, studious look for tutorials, explainers and educational clips.
- `otto`: Standard broadcast closed-caption style: Inter in natural casing inside a rounded black pill, spoken words highlighted in warm gold. Clear, neutral look for accessibility-first and informational videos.
- `nina`: Lyrics-style caption like a music app's sing-along view: large heavy Inter in natural casing, left-aligned, with the words still to come half-transparent and each word filling to solid white as it is said, lifting slightly and glowing while it is spoken. Clean, immersive look for music, storytelling, voiceovers and aesthetic vlogs.
- `dot`: TikTok-style text box: Montserrat in natural casing on a rounded white box that hugs every line and flows between lines of different lengths with smooth inner curves, like the app's own text background; words still to come wait in grey and turn black as they are said. Native, familiar look for storytimes, POVs and talking heads.
- `ada`: Single-line bold Poppins inside an opaque light-grey rounded pill; upcoming words wait in soft grey and turn near-black as spoken. Bright, tidy business look for presentations and LinkedIn-style clips.
- `anya`: Bold italic Playfair Display serif in natural casing, warm cream with a subtle shadow, spoken words pulsing to a gentle gold. Elegant look for beauty, fashion and storytelling.
- `kel`: JetBrains Mono monospace on dark rounded strips like a code editor; the active word turns syntax blue and peak emphasis words get a deep navy background. Developer look for coding and tech tutorials.

---

## Lab

- `boba`: Die-cut sticker caption: chunky rounded Nunito in lowercase, each word a hot-pink sticker with a thick rounded white border and a soft lifted shadow, slapped onto the frame at a playful tilt the moment it is said; punch words land bigger in ink and emojis ride along inside the sticker. Cute, playful look for lifestyle, food, travel and kids content.
- `ziggy`: Neon-sign caption: rounded monoline Comfortaa glowing like bent glass tubing, every word waiting dim and unlit until it is said, then flickering on with a buzz of light and staying lit; the word being spoken burns white-hot and punch words glow in a second neon color. Glowing after-dark look for music, gaming, nightlife and aesthetic edits.
- `bean`: Comic-book caption: Bangers lettering in black ink inside a tilted yellow narration box with a thick ink border, a halftone dot screen and a hard offset shadow, slamming in panel by panel; the word being spoken turns red and punch words burst out as white sound-effect lettering. Fun, high-energy look for gaming, storytelling, reactions and kids content.
- `maren`: Clean warm-white Inter captions where each word focuses in as spoken, names and numbers land as tilted archival-paper clippings, and stressed words snap in as crimson Fraunces italic cutouts; the hook and key lines expand into stacked documentary cutout posters of paper and dark-ink strips around a giant editorial banner, paired with subtle tactile sounds. Documentary look for storytelling, business, essays and talking-head reels.
- `nyx`: A floating retro terminal window with a title bar and traffic-light dots; glowing green VT323 pixel text types out letter by letter with a block cursor. Hacker-style novelty look for tech and retro content.
- `pico`: A floating code-editor window with a title bar, traffic-light dots and line numbers; JetBrains Mono text types out letter by letter behind a thin blinking caret. Novelty look for programming and tech content.
- `iris`: Retro Righteous display with heavy black outlines over a watercolor marker-stroke backdrop cycling through pastel colors. Hand-made, colorful look for creative, kids and craft content.
- `lena`: Blue iOS-style chat bubbles with tails stacked on the left of the screen, each line springing up like a new message, with emojis and italic quotes. Playful text-message look for stories, dialogues and reactions.
- `lyra`: Single-line heavy Bricolage Grotesque with an animated multi-color gradient shimmering through the letters in pastel and neon palettes. Vibrant, eye-catching look for music, beauty and creative content.
