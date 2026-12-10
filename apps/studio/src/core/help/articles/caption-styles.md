---
title: Change how captions look
keywords: template, style, look, design, theme, preset, font, typeface, custom font, upload font, my fonts, ttf, otf, woff, woff2, size, color, colour, bold, uppercase, position, move captions, animation, motion, css, custom css, code, svg filter, save template, saved templates, unsaved changes, save button, my templates, update template, rename template, delete template, export template, import template, template file, tscaps-template, back up template, favorite, gallery, one word style, word color, highlight one word, per word style, reset style
labels: Templates, Search templates, View all, Saved, Favorites, Add to favorites, Typography, Font, Upload custom font, My fonts, Font size, Case, Style, Preset, Position, Motion, Layout, Code, CSS, SVG Filters, Reset to template default, Save template, Save changes, Save as new template, Template name, Save, Saved template actions, Export, Rename, Delete, Import template file, Edit style, Open in inspector, Reset this element
covers: src/ui/pages/editor/components/sidebar/tabs, src/ui/pages/editor/components/template, src/ui/pages/editor/features/element, src/ui/_shared/components/controls/fields/FontPicker.tsx
---
A template is a ready-made caption design: font, colours and animation. You pick one, then adjust it in the other tabs of Captions mode.

## Pick a template
1. Open the **Templates** tab.
2. Browse the families, or type in **Search templates**. **View all** opens a whole family.
3. Click a card to put it on your captions.

Click the star (**Add to favorites**) on a card to keep it under **Favorites**.

## Adjust the look
- **Typography**: **Font**, **Font size**, weight, **Case** (uppercase or lowercase), spacing.
- **Style**: the template's own settings, such as colours. Some templates offer a **Preset** with ready variations.
- **Position**: where the captions sit in the frame. You can also drag a caption in the preview.
- **Motion**: how captions, words and emojis come in and leave.
- **Layout**: how the words are cut into captions and each caption into lines. A template with key phrases, such as Aris, shows a tab for its small captions and one for its key phrases, each with its own settings.

Each tab has a **Reset to template default** button that undoes your changes in that tab.

## Upload your own font
Open the **Font** picker in the **Typography** tab (or in an element's **Style** tab) and click **Upload custom font** at the top of the list. Pick a `.woff2`, `.woff`, `.ttf` or `.otf` file (up to 5 MB). Your uploaded fonts appear under **My fonts** for every language and alphabet, including scripts without built-in fonts. To remove one, hover it in the list and click its trash button.

## Write your own CSS
The **Code** tab holds the template's source for your captions: **CSS** and **SVG Filters**. Edit it for looks the other tabs do not offer. A setting in the other tabs that your CSS no longer uses is dimmed.

## Save a look as your own template
In the **Templates** tab, click **Save template** (the save icon at the top), type a **Template name** and click **Save**. It appears under **Saved**, ready for your next video. A dot on the icon means your look has changes you have not saved as a template.

## Manage your saved templates
- **Update it**: while a saved template is on your captions, change its look, then click **Save template** at the top of the **Templates** tab and choose **Save changes**. **Save as new template** keeps the saved one as it was and makes another.
- **Rename or delete it**: point at its card under **Saved**, click **Saved template actions** (the three dots) and choose **Rename** or **Delete**.
- **Export it as a file**: in the same menu, choose **Export**. It downloads a `.tscaps-template` file with the whole look, to keep as a backup or to send to someone.
- **Import a file**: click **Import template file** (the upload icon at the top of the **Templates** tab) and pick a `.tscaps-template` file. The template appears under **Saved**. A file that is not a tscaps template is refused.

## Style one word or one caption differently
Click the word or caption in the preview. A panel opens just for it, with its own **Style**, **Motion**, **Effects** and **Code** tabs; what you set there applies on top of the template. From the transcript, click a word in the advanced view and choose **Open in inspector** or **Edit style**. **Reset this element** in the panel's header removes its own changes.

To give a whole group of captions another template (a hook, a second speaker), see the caption styles (sheets) article.
