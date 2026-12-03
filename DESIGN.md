---
name: AirControl
description: A phone touchpad that is the only screen still on in a dark room.
colors:
  spill: "#c9d7ff"
  spill-ink: "#12151c"
  link-lamp: "#3ddc97"
  warm-lamp: "#e7a15a"
  stopped-link: "#ff5d4a"
  room: "#090b10"
  pad: "#161d2e"
  pad-hot: "#1c263c"
  sheet: "#10141c"
  text: "#eef2f8"
  text-dim: "#b7c0d4"
  line: "#2c3548"
  light-room: "#d7dde8"
  light-pad: "#f4f6fb"
  light-pad-hot: "#ffffff"
  light-sheet: "#eef1f6"
  light-text: "#141820"
  light-text-dim: "#3c465c"
  light-spill: "#d5def2"
  light-spill-ink: "#141820"
  light-link-lamp: "#0c7a4b"
  light-warm-lamp: "#8a4e10"
  light-stopped-link: "#b42318"
  light-line: "#c5cedd"
typography:
  headline:
    fontFamily: "\"Source Sans 3\", \"Segoe UI\", sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "\"Source Sans 3\", \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  body:
    fontFamily: "\"Source Sans 3\", \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "normal"
  label:
    fontFamily: "\"Source Sans 3\", \"Segoe UI\", sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "normal"
rounded:
  pill: "999px"
  pad: "22px"
  control: "14px"
  mouse: "16px"
  frame: "28px"
  brand: "12px"
  segment: "10px"
spacing:
  tight: "4px"
  control: "6px"
  stack: "8px"
  group: "10px"
  inset: "12px"
  block: "16px"
components:
  button-pill:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "44px"
  button-pill-active:
    backgroundColor: "{colors.spill}"
    textColor: "{colors.spill-ink}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "44px"
  button-key:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "48px"
  button-key-latched:
    backgroundColor: "{colors.spill}"
    textColor: "{colors.spill-ink}"
    rounded: "{rounded.control}"
    height: "48px"
  button-mouse:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.text}"
    rounded: "{rounded.mouse}"
    height: "56px"
  button-send:
    backgroundColor: "{colors.spill}"
    textColor: "{colors.spill-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "48px"
  input-field:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  input-pin:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    height: "56px"
  card-pad:
    backgroundColor: "{colors.pad}"
    rounded: "{rounded.pad}"
  card-sheet:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.pad}"
---

# Design System: AirControl

## Overview

**Creative North Star: "The Monitor Spill"**

The phone is the dark room. The selected control surface is the only screen still on: a cooler field, washed with a cool spill, with the rest of the chrome quiet enough to ignore while the person watches the PC. A small segmented switch chooses Touchpad or Air Mouse; connection is a lamp and one word. Controls sit in the thumb stack, or on sheets that cover the surface and then leave.

The signature is the spill under the finger. A latched or pressed control inverts to that same cool field with dark ink. Source Sans 3, self-hosted at two weights, carries every label. This world refuses a neon costume and a gray tabbed remote.

The light theme is the same objects on a daylight field. It stays off until Settings turns it on, and it only swaps the custom properties on `body.light-theme`. The home-screen mark is a hand-authored SVG of the room, the pad, a spill dot, and the link lamp.

**Key Characteristics:**

- Room black behind a single cooler pad
- Link, warm, and stopped lamps are connection state
- Latched controls invert to the cool spill
- Soft contact shadows, with the light kept on the pad
- One face, two weights
- Light theme retints the same tokens and leaves the layout alone

## Colors

Color is rationed. One cool spill handles touch and latch. Three lamps handle connection. Neutrals do the rest. Dark is the default room.

### Primary

- **Cool Spill** (`#c9d7ff`): The wash on the pad, the finger spill, focus, selection, and the fill of a latched, pressed, or chosen control. Type on that fill is **Spill Ink** (`#12151c`).

### Secondary

- **Link Lamp** (`#3ddc97`): The status lamp and the status word while connected. The checked settings toggle uses this same green.

### Tertiary

- **Warm Lamp** (`#e7a15a`): The status lamp and the status word while connecting or reconnecting. The lamp's resting fill, before a state class, is this warm value.
- **Stopped Link** (`#ff5d4a`): The status lamp and the status word when the link has stopped, and the pair-error line.

### Neutral

- **Room Black** (`#090b10`): The page, the app column, `theme-color`, the manifest, and the icon ground.
- **Cooler Pad** (`#161d2e`): The touchpad, key and mouse faces, text fields, and the segmented track.
- **Pad Under Hand** (`#1c263c`): The touchpad field while a finger is down.
- **Sheet** (`#10141c`): Bottom sheets and the pairing card.
- **Monitor White** (`#eef2f8`): Default type, and the bright core of the finger spill.
- **Dim Type** (`#b7c0d4`): Hints, setting support lines, placeholders, inactive segments, and the status word before a connection color takes over.
- **Hairline** (`#2c3548`): Key, pill, and field borders, setting dividers, the sheet handle, the slider track, and the toggle when off.

`body.light-theme` replaces those custom properties and nothing structural:

- **Daylight Room** (`#d7dde8`) replaces room black. Runtime `theme-color` follows it.
- **Daylight Pad** (`#f4f6fb`) and **Daylight Pad Hot** (`#ffffff`) replace the pad fields.
- **Daylight Sheet** (`#eef1f6`) replaces the sheet.
- **Daylight Ink** (`#141820`) is both type and spill ink. **Daylight Dim** (`#3c465c`) replaces dim type.
- **Daylight Spill** (`#d5def2`) replaces the cool spill.
- **Daylight Link** (`#0c7a4b`), **Daylight Warm** (`#8a4e10`), and **Daylight Stop** (`#b42318`) replace the three lamps.
- **Daylight Hairline** (`#c5cedd`) replaces the hairline.

### Named Rules

**The Lamp Rule.** The status lamp and the one state word use the link lamp while connected, the warm lamp while connecting or reconnecting, and the stopped-link color when the link has stopped. The pair-error line uses that stopped-link color. The checked toggle is the other place the link lamp appears.

**The Spill Rule.** The cool spill is the finger, the pad wash, focus, and the latched control. Chrome at rest stays on the pad color with a hairline.

**The One Theme Swap Rule.** Light theme replaces the custom properties under `body.light-theme`. It keeps the same layout, typeface, and radii.

## Typography

**Body Font:** Source Sans 3, self-hosted (400 and 600), with "Segoe UI", sans-serif

**Character:** One upright humanist sans. Titles sit slightly tight. Weight does the hierarchy, because only two weights are loaded. Setting values and the PIN use tabular numerals. There is no display face and no monospace.

### Hierarchy

- **Headline** (600, 22px, line-height 1.1, letter-spacing -0.03em): Sheet titles and the pairing title.
- **Title** (600, 16px, line-height 1.1, letter-spacing -0.03em): The product name. Group titles in a sheet are the same size and weight at letter-spacing -0.02em.
- **Body** (400, 16px, line-height 1.35): The page default. Supporting setting lines are 14px at the same weight.
- **Label** (600, 13px, line-height 1.35): The status word and the gesture badge. Pill and key labels are 15px at weight 600. Mouse keys and Send are 16px at weight 600. The PIN is 28px at weight 600 with letter-spacing 0.28em.

### Named Rules

**The Two Weights Rule.** Only 400 and 600 are hosted. Supporting copy stays at 400. Names, controls, state, and titles stay at 600.

## Layout

The phone is a portrait column, `min(440px, 100%)` wide and `100dvh` tall, centered on the room. Padding is the safe-area insets. Inside it: a status row, a pad that flexes to fill, and a thumb stack that does not shrink. From `800px` up the column centers vertically, caps its height at `min(920px, 100dvh)`, rounds to 28px, and takes the frame shadow.

The stack rhythm is 8px: the stage gap, the thumb-stack gap, and every key grid. The page inset is 12px. The status row is 8px on top, 12px on the sides, and 10px underneath, with 10px between the lamp and the name and 6px between the trailing pills. Sheets rise from the bottom to `min(86%, 720px)`. The pairing card sits in a 12px inset, up to `min(92%, 640px)`.

Key rows are four equal columns. Mouse buttons are `1.2fr 1fr 1.2fr`. The arrow block is `1fr 1.15fr` beside a three-column pad. The segmented control is three equal parts.

## Elevation & Depth

Depth is tonal first. The room sits behind the sheet, the sheet sits behind the pad, and the pad warms one step while a finger is down. Shadows are soft and dark, a contact under the lit plane. The radial light belongs to the pad wash and the finger.

### Shadow Vocabulary

- **Pad** (`box-shadow: 0 10px 24px rgba(0, 0, 0, 0.32)`): The touchpad. This is the `--shadow` token. Light theme replaces it with `0 10px 24px rgba(20, 24, 32, 0.12)`.
- **Sheet** (`0 -10px 32px rgba(0, 0, 0, 0.38)`): Bottom sheets, cast upward.
- **Pairing card** (`0 -12px 36px rgba(0, 0, 0, 0.4)`): The modal card.
- **Frame** (`16px 24px 48px rgba(0, 0, 0, 0.38)`): The centered column from 800px up.
- **Lamp contact** (`0 1px 2px rgba(0, 0, 0, 0.45)`): The 10px status dot.
- **Thumb** (`0 2px 4px rgba(0, 0, 0, 0.35)`): The slider knob.

Sheet and pairing scrims are `rgba(5, 7, 12, 0.56)` and `rgba(5, 7, 12, 0.62)`. Sheet, pairing, frame, lamp, and thumb shadows are literal and stay as written in both themes. Only the pad shadow follows `--shadow`.

### Named Rules

**The No Chrome Glow Rule.** Radial light is the pad wash and the finger spill. Borders, lamps, and buttons carry no colored halo.

## Shapes

Corners follow the object. The pad, the top of a sheet, and the pairing card are 22px. Keys, fields, Send, and the segmented shell are 14px. Mouse keys are 16px. Trailing actions, the gesture badge, the sheet handle, the slider, and the toggle are pills (999px). The wide frame is 28px. The status button is 12px. A segment inside the track is 10px.

Focus is a 2px cool-spill outline, 2px outside the control. Selection is the spill at 55% opacity (`rgba(201, 215, 255, 0.55)`) with spill ink.

### Named Rules

**The Radius Follows the Object Rule.** Pills are for trailing actions and tracks. The pad and the sheets share 22px. Keys share 14px.

## Components

Shared motion is `cubic-bezier(0.16, 1, 0.3, 1)`. The finger fades in 160ms, the pad hint in 220ms, and the toggle knob in 180ms. Reduced motion removes those three transitions.

### Status

A 10px round lamp, the product name in the title style, and one state word in the label style. The lamp and the word take the link, warm, or stopped color for the current connection. The control is a button with a 12px radius, a 44px minimum height, and no fill.

### Buttons

- **Shape:** Trailing actions (Type, Keys, Settings, Close) are pills (999px).
- **Default:** Transparent, hairline border, 15px at weight 600, padding 0 12px, minimum height 44px.
- **Active:** Spill fill, spill ink, spill border, when the button is expanded or active.
- **Focus:** The shared 2px spill outline.

### Keys

- **Shape:** 14px corners, pad fill, hairline, 15px at weight 600, minimum height 48px.
- **Latched / pressed:** Spill fill and spill ink. Modifiers use the same invert while held.
- **Mouse:** 16px corners, 16px type, minimum height 56px, in a `1.2fr 1fr 1.2fr` row. Pressed and held keys invert the same way.
- **Arrows:** The key centers a 22px chevron in `currentColor`, with a 1.75 stroke and round caps. That mark is local to the arrow keys.

### Send

Spill fill, spill ink, no border, 14px corners, minimum height 48px, padding 0 16px, 16px at weight 600.

### Touchpad

The pad flexes to fill, with 22px corners and the pad shadow. Its field is the cooler pad plus a radial wash of the cool spill at 16% opacity, centered at 50% 42% and gone by 62%. While a finger is down the field shifts to pad-under-hand and the wash rises to 28%. The finger mark is a 76px circle on the contact point: monitor white at the core, falling through the spill, gone by 70% of the radius. The hint sits at the bottom in dim type, 15px at weight 600, max 28ch. A gesture badge is a spill pill with spill ink, 13px at weight 600.

### Air Mouse

Air Mouse uses the same surface, thumb stack, colors, and type. Its sensor status is glanceable and communicates permission or secure-context limitations without hiding the fallback mouse buttons. Calibration, freeze, and sensitivity controls stay inside the surface. The active mode uses the same spill fill as other selected controls; no additional glow or theme tokens are introduced.

### Sheets

Sheet color, 22px on the top corners, the sheet shadow, and a 36×4 hairline pill for the handle. The title is the headline. The body stacks on a 10px gap with padding 8px 16px 18px. The pairing card uses the sheet color, 22px on every corner, and the pairing shadow.

### Inputs / Fields

- **Style:** Pad fill, hairline, 14px corners, minimum height 48px, padding 0 14px, 16px type.
- **Focus:** The border shifts to the cool spill. The caret is the current type color.
- **PIN:** Minimum height 56px, padding 8px 12px, 28px at weight 600, letter-spacing 0.28em, centered, tabular numerals.
- **Placeholder:** Dim type.

### Segmented control

A pad track with 14px corners, 4px of padding, and a 4px gap. Each segment is transparent, dim type, 15px at weight 600, 10px corners, minimum height 40px. The active segment is spill with spill ink.

### Toggle and slider

The toggle is a 46×28 pill: hairline when off, link lamp when checked. The knob is 22px, type color when off, and `#f4fff8` when checked. The slider track is a 4px hairline pill. The thumb is a 22px spill circle with the thumb shadow. `accent-color` on the range is the spill.

### Navigation

The status row is the only navigation: the lamp and name on the leading edge, Type, Keys, and Settings on the trailing edge. Keys and Settings open sheets over the pad.

## Do's and Don'ts

### Do:

- **Do** keep the default on room black, with the pad as the only lit field.
- **Do** show connection as a 10px lamp and one state word, in the link, warm, or stopped color for that state.
- **Do** invert a latched, pressed, or selected control to the cool spill with spill ink.
- **Do** open secondary tools as bottom sheets over the pad, then dismiss them.
- **Do** set type in self-hosted Source Sans 3 at 400 or 600.
- **Do** switch theme by applying `body.light-theme`, which replaces the custom properties.

### Don't:

- **Don't** put a neon glow, a colored halo, or gradient type on the chrome.
- **Don't** turn the phone into a gray tabbed remote or a set of peer panels.
- **Don't** use the warm lamp except while connecting or reconnecting.
- **Don't** use the stopped-link color except for a stopped link or a pair error.
- **Don't** load another typeface or a third weight.
