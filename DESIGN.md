---
name: Taskpilot
description: A shared month calendar and task board where the month carries the numbers and each day stays a quiet cell.
colors:
  ground: "#eceee8"
  surface: "#f7f8f4"
  surface-2: "#e3e6de"
  line: "#d2d6cc"
  ink: "#1c221e"
  ink-2: "#56615a"
  shell: "#26332b"
  shell-ink: "#e9ede6"
  amethyst-dot: "#7a5c8e"
  sage-done: "#dce7d2"
  sage-done-ink: "#3f6a3e"
  turmeric-holiday: "#f1e5c8"
  turmeric-holiday-ink: "#8a5f12"
  clay-overdue: "#a4553a"
  slate-convo: "#4c6a85"
typography:
  title:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.45
  headline:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
  subhead:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.25
rounded:
  control: "6px"
  panel: "8px"
  round: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "4px 14px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
  button-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "4px 14px"
    height: "32px"
  button-default-hover:
    backgroundColor: "{colors.surface-2}"
  field:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
    height: "32px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "16px"
  cell:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    padding: "8px"
    height: "104px"
  cell-done:
    backgroundColor: "{colors.sage-done}"
    textColor: "{colors.sage-done-ink}"
  cell-holiday:
    backgroundColor: "{colors.turmeric-holiday}"
    textColor: "{colors.turmeric-holiday-ink}"
  shell-bar:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.shell-ink}"
    height: "48px"
---

# Design System: Taskpilot

## Overview

**Creative North Star: "The Reservation Chart"**

Taskpilot is a ruled, labelled ledger for a month of work. A deep-forest bar sits over a pale sage-grey ground; everything else is near-white cells and panels separated by 1px hairlines. The month carries the numbers (Given, Done, Open, Overdue, Absent, Holidays) in a segmented strip; each day is a quiet cell. Per-day counts are never shown, and a day's only task mark is a small amethyst dot.

The density is compact and tabular: Public Sans at small sizes, tabular figures everywhere, 32px controls, 6-8px corners. Status is carried by a few earthy tints (sage for done, turmeric for holidays, clay for overdue) that wash a surface or colour a numeral. Nothing is loud and nothing is decorative.

The build follows PRODUCT.md's commitment to calm over loud, and one template for every task: a task looks identical whoever created it.

**Key Characteristics:**
- Ruled and flat: 1px `line` hairlines and tonal surfaces do all the separating; no shadows.
- One typeface, three weights (400, 500, 600), tabular figures on the whole page.
- Status as quiet wash or tint, never a badge or colour chip.
- Calendar left, 360px day panel right at 1024px and above; bottom tab bar under 640px.
- Automatic dark mode through `prefers-color-scheme`, same roles, re-tuned values.

## Colors

An earthy sage-and-forest neutral field with one muted amethyst accent and three status tints, each used for one meaning only.

### Primary
- **Muted Amethyst** (`amethyst-dot`, #7a5c8e): the only task mark. Task dots on calendar cells (hollow ring when done, clay outline when overdue), the active top-nav underline, the active bottom-nav icon, the focus ring, text caret, selection tint and date-picker accent.

### Secondary
- **Sage Done** (`sage-done`, #dce7d2) with **Done Green** (`sage-done-ink`, #3f6a3e): a day where any task was completed washes the whole cell sage and its numeral turns Done Green. The same green fills a checked task checkbox.
- **Turmeric Holiday** (`turmeric-holiday`, #f1e5c8) with **Turmeric Ink** (`turmeric-holiday-ink`, #8a5f12): gazetted and company holidays wash the cell; restricted holidays keep the plain surface and show the name at 70% opacity. On mobile a 4px bar at the cell top replaces the name.

### Tertiary
- **Clay Overdue** (`clay-overdue`, #a4553a): overdue due-dates, inline error text, the delete link, and the hold-to-confirm fill (22% mix).
- **Slate Conversation** (`slate-convo`, #4c6a85): the 10x2px dash at a cell's lower right marking a day with an imported conversation.

### Neutral
- **Forest Shell** (`shell`, #26332b) with **Shell Ink** (`shell-ink`, #e9ede6): the 48px top bar only.
- **Sage Ground** (`ground`, #eceee8): page background.
- **Paper Surface** (`surface`, #f7f8f4): cells, panels, buttons, mobile tab bar.
- **Recessed Sage** (`surface-2`, #e3e6de): fields, hover state, outside-month and Sunday cells (Sunday is a 55/45 mix of surface and surface-2).
- **Hairline** (`line`, #d2d6cc): every border, divider and the 1px grid gaps.
- **Forest Ink** (`ink`, #1c221e): text, primary button fill, today's numeral fill, selected-cell inset ring.
- **Muted Ink** (`ink-2`, #56615a): secondary text, labels, placeholders, unchecked checkbox border.

### Named Rules
**The One Mark Rule.** A calendar day carries at most one kind of task mark: the amethyst dot. Status lives in the cell wash or the dot's ring, never in a second mark or a count.

**The Tint Is a Meaning Rule.** Sage means done, turmeric means holiday, clay means overdue or destructive, slate means conversation. A tint is never reused as decoration.

## Typography

**Display Font:** none; Public Sans carries every role (with system-ui, sans-serif fallback)
**Body Font:** Public Sans, weights 400, 500, 600
**Label/Mono Font:** none; tabular figures on `body` stand in for a mono face

**Character:** A neutral, civic grotesque set small and tabular, reading like a printed timetable rather than a product marketing page.

### Hierarchy
- **Title** (600, 1.5rem, 1.45): page headings on Tasks, Inbox, Settings and Login.
- **Headline** (600, 1.25rem, 1.25): month name in the strip, strip figures, day-panel date.
- **Subhead** (600, 1rem): panel section headings (Tasks, Tell Taskpilot); the app name in the shell bar.
- **Body** (400 or 500, 0.875rem): task titles (500), fields, buttons (500), nav links, secondary lines.
- **Label** (400, 0.75rem): weekday headers, strip captions, holiday names, provenance lines.
- Calendar numerals: 500, 0.8125rem, in a 24px pill; today is 600 on an ink fill.

### Named Rules
**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on `body`; every figure in the product aligns.

**The Sentence Case Rule.** Labels are sentence case at their natural size. No uppercase, no letter-spaced captions.

## Layout

Page content sits in a 1280px max container with 16px side gutters (24px from 640px). The calendar view is a two-column grid at 1024px and up: a flexible month column and a fixed 360px day panel, with a 24px gap. Below that the panel stacks beneath the month.

The month grid is seven equal columns joined by 1px gaps over the `line` colour, so the hairlines are the grid itself. Cells are 56px tall on mobile and 104px from 640px. The month strip above it is one ruled segmented panel: month navigation, then label-over-figure segments divided by hairlines. Overdue and Absent segments appear only when non-zero. Top shell nav shows from 640px; below, a fixed 56px bottom tab bar (five items, 16px icons with labels) replaces it.

Spacing rhythm is Tailwind's 4px base: 8px inside tight clusters, 12px between a checkbox and its label, 16px panel padding, 24px between regions.

## Elevation & Depth

Flat. There are no drop shadows anywhere in the build. Depth comes from tone: Ground under Surface, Recessed Sage for fields and hover, and 1px hairlines. The only inset effect is the selected day's 1.5px ink ring (`box-shadow: inset 0 0 0 1.5px`), which is a border, not elevation. The small account menu is a bordered panel, not a raised one.

### Named Rules
**The Flat Rule.** Surfaces stay flat at rest and on hover; hover shifts the tone to Recessed Sage and nothing lifts.

## Shapes

Two corner radii and one pill. Controls (buttons, fields, file selectors) are 6px; panels and the month grid container are 8px. Checkboxes, today's numeral, initials badges and dots are fully round (999px). Month cells are square-cornered and clipped by the grid container's 8px radius. Absence is a 135-degree hatch of 1px hairlines every 7px; this is the one pattern in the system.

## Components

### Buttons
- **Shape:** gently rounded (6px), 32px minimum height, 14px horizontal padding, 14px type at weight 500.
- **Default:** Paper Surface fill, 1px hairline border, Forest Ink text; hover shifts to Recessed Sage.
- **Primary:** Forest Ink fill with Paper Surface text; hover dims to 88% opacity.
- **Disabled:** Recessed Sage fill, Muted Ink text, not-allowed cursor.
- **Hold button:** destructive-adjacent actions (Mark absent) fill with a 22% Clay tint over 1.5s while held.
- Transition: 150ms ease-out on background and border colour.

### Fields
- **Style:** Recessed Sage fill, 1px hairline border, 6px radius, 32px min height, 14px type.
- **Hover:** border moves to Muted Ink. **Focus:** global 2px amethyst outline at 2px offset.

### Panels
- Paper Surface, 1px hairline, 8px radius, 16px padding. Section dividers inside are hairlines with 12px padding.

### Calendar Cell
- The signature component. Square, Paper Surface, numeral top-left, dots pinned bottom-left, holiday name (sm and up) under the numeral, conversation dash bottom-right.
- States by data attribute: Sunday (slightly recessed), outside-month (Recessed Sage, muted text), done (sage wash), holiday (turmeric wash), absent (hatch), selected (inset ink ring), hover (Recessed Sage unless washed). 200ms ease-out.
- Keyboard: roving tabindex with arrow-key movement (1 and 7 days).

### Task Row
- 44px minimum, hairline-separated. 20px round checkbox (1.5px muted border, fills Done Green with a white 14px check), task title at 500 truncated, struck through and muted when done, due date right (clay when overdue), 22px initials disc. Expands inline to a form with fields and Save, Cancel, Delete (double-click confirm).

### Navigation
- **Top:** on Forest Shell, 14px links at 70% shell ink; active is full ink with a 2px amethyst underline. 150ms colour transition.
- **Bottom (mobile):** Paper Surface with a top hairline; five equal items, active label in Forest Ink and icon in amethyst.

### Month Strip
- A panel holding month nav (16px chevron links, 20px month name) then label-over-figure segments: 12px muted caption above a 20px/600 figure, divided by hairlines.

## Do's and Don'ts

### Do:
- **Do** separate surfaces with 1px `line` hairlines and tonal steps (Ground, Surface, Recessed Sage).
- **Do** keep amethyst for task dots, the focus ring and active-nav marks only.
- **Do** express day status as a cell wash or hatch (sage done, turmeric holiday, hatch absent) and put numbers in the month strip.
- **Do** use 6px radius for controls and 8px for panels; round only checkboxes, dots, numerals and initials.
- **Do** keep type to Public Sans at 400, 500 and 600 with tabular figures.
- **Do** include a dark-mode value for every new colour token, mirroring the existing role.

### Don't:
- **Don't** add per-day counts, colourful event chips or per-day badges to calendar cells.
- **Don't** introduce drop shadows or lifted hover states.
- **Don't** use a second accent hue for tasks; tints are reserved for done, holiday, overdue and conversation.
- **Don't** mark a task differently according to who created it.
- **Don't** add uppercase or letter-spaced captions; labels are sentence case.
