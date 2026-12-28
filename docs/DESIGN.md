# Depoo design guidelines

Depoo keeps the maintenance records for a small business fleet. It should
feel like a well-kept logbook: calm, factual and quick to scan. It should not
look like a marketing site or a game.

**In one line:** warm paper, graphite ink, one oxide accent, square edges.
Colour carries meaning; it is never decoration.

These guidelines are for anyone changing the UI, including contributors to
the open-source project. To use the logo, see
[Brand use](#10-brand-use).

**Contents**

1. [Brand](#1-brand): name, tagline, logo, assets
2. [Bay status icons](#2-bay-status-icons)
3. [Colour](#3-colour)
4. [Typography](#4-typography)
5. [Shape, space, motion](#5-shape-space-motion)
6. [Page patterns](#6-page-patterns)
7. [UX principles](#7-ux-principles)
8. [Writing and accessibility](#8-writing-and-accessibility)
9. [Implementation](#9-implementation): where things live, enforcement, source files
10. [Brand use](#10-brand-use)

---

## 1. Brand

### Name

**Depoo** is the Estonian word for a depot, as in _bussidepoo_ and
_trammidepoo_: the home base every vehicle returns to, gets checked at, and
leaves from ready for the road.

- Running text: _Depoo_. Logo: _depoo_ (lowercase). Never DEPOO.
- The project is European by substance, not by symbol: built in Estonia,
  self-hosted, open source, GDPR by design. Do not use the EU flag, its stars
  or EU blue in the brand; that emblem is protected and implies official
  backing.

### Tagline

| Language           | Text                                         |
| ------------------ | -------------------------------------------- |
| Estonian (primary) | Sõidukite hooldustoimik igale ettevõttele    |
| English            | Fleet maintenance records for every business |

The tagline is site text (`common.tagline`), never part of the logo image.

### Logo

![Logo](brand/depoo-logo.png)

The symbol is a **depot bay with a closed roller door**. It reads two ways at
once: a garage, and a ruled page or table of records. The **oxide bottom
slat** is the single accent: the next service that is due. The same door is
the app's [status icon](#2-bay-status-icons), and the logo is exactly the
_Due soon_ state, so logo and UI share one shape and one meaning.

| Element  | Value                                                                                     |
| -------- | ----------------------------------------------------------------------------------------- |
| Colours  | ink `#211d1b`, paper `#f3efe8`, oxide `#a3402a` (on dark: paper letters, oxide `#d4694e`) |
| Typeface | Albert Sans ExtraBold, lowercase, letter spacing 94 %                                     |
| Licence  | Albert Sans is under the SIL Open Font License                                            |

**Construction** (measured from the wordmark):

- The door is **square**, as tall as the "d" (ascender to baseline), and sits
  on the baseline.
- Frame stroke = the letters' stem width = **20.3 %** of the door height. The
  frame has no bottom bar.
- **Three slats**, inset from the jambs and from each other by
  **0.42 × stroke**; together they fill the opening evenly (each ≈ 15.2 % of
  the door height). Only the bottom slat is coloured.
- Gap between door and "d": about one counter of the "o".
- On a 24-unit grid (as in `BayIcon.tsx`): stroke 4.87, gap 2.04, slat 3.65.

**App icon:** the door (ink, oxide slat) centred on a paper square with 22 %
rounded corners, the door 62.5 % of the icon's width. Readable down to 32 px.

**Rules**

- Use the `-dark` file on dark backgrounds. Its slat uses the dark-mode oxide
  `#d4694e`, so it matches the UI. Do not recolour the logo beyond the
  supplied versions.
- Clear space around the logo: at least the width of the door.
- Minimum height: 20 px for the logo, 16 px for the icon.
- Keep it flat, without gradients, glow, outlines or shadows.
- Do not stretch, rotate, add slats, or rebuild it in another font.

### Assets

| File                                                            | Use                                 |
| --------------------------------------------------------------- | ----------------------------------- |
| `public/depoo-logo.png` / `-dark.png`                           | App header                          |
| `public/icon-512.png`, `apple-touch-icon.png`, `favicon-32.png` | App icon, favicon                   |
| `docs/brand/depoo-logo.png` / `-dark.png`                       | Logo, full resolution (transparent) |
| `docs/brand/depoo-logo-mono.png` / `-mono-white.png`            | One colour: print, stamps, stickers |
| `docs/brand/depoo-icon.png` / `-icon-white.png`                 | Symbol alone (transparent)          |
| `docs/brand/depoo-appicon-1024.png`                             | Store and social icon               |
| `docs/brand/depoo-bay-states.png`, `depoo-palette.png`          | Reference sheets                    |

The vector source is a Blender file; see [Source files](#source-files).

---

## 2. Bay status icons

![Bay states](brand/depoo-bay-states.png)

Every vehicle has one status, shown as the state of its bay door.
`src/components/BayIcon.tsx` draws it; `vehicleBayState()` decides it.

| State     | Door                                   | Means                                        | Label (en / et)                   |
| --------- | -------------------------------------- | -------------------------------------------- | --------------------------------- |
| `ok`      | Closed                                 | Dates set, nothing due within 30 days        | Ready / Korras                    |
| `soon`    | Closed, oxide bottom slat (= the logo) | A deadline within 30 days                    | Due soon / Tähtaeg läheneb        |
| `overdue` | Closed, all three slats oxide          | A deadline has passed (wins over everything) | Overdue / Tähtaeg ületatud        |
| `issue`   | Closed, oxide middle slat              | An open issue, medium severity or higher     | Open issue / Lahtine probleem     |
| `service` | Half open                              | An issue is _in progress_                    | Being serviced / Hoolduses        |
| `open`    | Open                                   | Empty: no vehicle or no date set             | No dates set / Kuupäevad puuduvad |

- **One accent colour.** Urgency is carried by shape (one slat vs. all
  three), not by a second colour, so it also works for colour-blind users and
  in one-colour print.
- Labels are `dashboard.board.*`; the text colour for a state is
  `bayStateTone`.
- Use the bay wherever a vehicle's status appears. Do not add other status
  dots or stripes.
- The icon must keep the logo's geometry: change `BayIcon.tsx` and the
  Blender master together.

### What counts as a deadline

- **Stored deadlines** (`vehicle_deadlines`): inspection, recertification,
  tachograph calibration, ADR approval, vehicle tax, warranty, fire
  extinguisher, a fixed service appointment, and custom ones with a name. A
  vehicle has at most one of each kind, but any number of custom ones.
  Each is due by a date, a mileage, or both: whichever comes first.
- **Insurance** expiry (`insurance_policies`, kasko and traffic) and **lease
  end**.
- **Next service**, worked out from the service plan (every N km and/or
  months) and the latest record marked _scheduled service_. Average km/day
  from the odometer readings in the last year gives an estimated date
  ("≈ 8 Feb 2027"). A fixed service deadline replaces the plan.
- Due soon means within **30 days** or **1,500 km**, the estimate included.
  The text shows whichever measure decides: "12d left" or "300 km over".
- Each vehicle type suggests deadlines (all: inspection; trucks and buses:
  tachograph). Suggestions are chips to add, never required fields. A fire
  extinguisher is optional for buses and trailers: a chip in the form, but never
  shown as missing.
- Tyre changes are not deadlines. They are records or issues.

---

## 3. Colour

All colours are **CSS variables** in `src/styles.css`, exposed as Tailwind
classes (`bg-card`, `text-muted-foreground`, …), each with a light and a dark
value. Components never contain raw colours (ESLint enforces this).

![Palette](brand/depoo-palette.png)

### Neutrals: paper and ink

| Token                  | Light                 | Dark                  | Use                                                 |
| ---------------------- | --------------------- | --------------------- | --------------------------------------------------- |
| `background`           | `#f3efe8`             | `#171412`             | Page                                                |
| `card` / `popover`     | `#fbf9f5`             | `#1f1b18` / `#26221e` | Raised surfaces, menus, dialogs                     |
| `muted`                | `#ebe6dd`             | `#27231f`             | Hover rows, toolbars, thumbnails                    |
| `secondary` / `accent` | `#e7e1d7`             | `#2c2723`             | Secondary fills, selected backgrounds               |
| `foreground`           | `#211d1b`             | `#efe9e0`             | Body text                                           |
| `muted-foreground`     | `#69625b`             | `#aba298`             | Labels, metadata                                    |
| `faint`                | `#948c83`             | `#7f776e`             | Icons and placeholders only, **never text to read** |
| `border` / `input`     | `#e0d9ce` / `#d3cbbf` | `#332d28` / `#3e3832` | Dividers / field outlines                           |

### Actions and accent

| Token                | Light     | Dark      | Use                                          |
| -------------------- | --------- | --------- | -------------------------------------------- |
| `primary`            | `#211d1b` | `#efe9e0` | The main action on a screen: **ink buttons** |
| `primary-foreground` | `#f3efe8` | `#1a1715` | Text on primary                              |
| `brand-foreground`   | `#ffffff` | `#1a0d08` | Text on oxide                                |

### One accent: oxide

Depoo uses **paper, ink and one oxide per mode**. There is no amber, green or
second red. Oxide marks what needs attention and the brand itself: the logo
slat, due-soon and overdue bays and dates, errors, delete actions, links,
the active nav underline and the focus ring. Because it means "look here",
never use it for decoration or categories.

The semantic tokens stay so code reads by meaning, but they all resolve to
the same values:

| Token         | Value              | Means                                    |
| ------------- | ------------------ | ---------------------------------------- |
| `destructive` | oxide              | Overdue, error, delete                   |
| `warning`     | oxide              | Due within 30 days, open issues          |
| `link`        | oxide              | Inline links (underline them)            |
| `ok`          | ink (`foreground`) | Done, resolved, linked: quiet, not green |

- Each has a `*-foreground` token for text on it.
- Cut-offs live in one place, `deadlineStatus()`: below 0 days is overdue,
  below 30 is soon.
- Never use colour as the only signal: pair it with text ("overdue") or the
  bay icon, whose shape also changes.

### Other tokens

| Token        | Use                                                                                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `overlay`    | Modal backdrop (`bg-overlay`)                                                                                                                                                                              |
| `shadow-ink` | Tint for the `shadow-*` scale                                                                                                                                                                              |
| `chart-1…5`  | Charts, in that order                                                                                                                                                                                      |
| `plate-*`    | Licence plates. They copy real plates, so they ignore the theme. Country colours are reference data in `src/lib/countries.ts`. Only that file and the [email layout](#6-page-patterns) may hold hex values |

### Contrast (WCAG 2.2 AA)

Every text pair reaches **4.5:1**. `faint` does not, so it is limited to
icons and placeholders. Check any new token against `card` and `background`.

| Pair                         | Light | Dark |
| ---------------------------- | ----- | ---- |
| foreground / background      | 14.6  | 15.2 |
| muted-foreground / card      | 5.7   | 6.8  |
| primary-foreground / primary | 14.6  | 14.8 |
| oxide / card                 | 6.0   | 4.8  |
| oxide / background           | 5.5   | 5.2  |
| brand-foreground / oxide     | 6.3   | 5.4  |

In dark mode oxide on `muted` is 4.4:1, so do not set oxide text on muted
fills; use it on card or background.

---

## 4. Typography

| Role    | Font                    | Where                                                   |
| ------- | ----------------------- | ------------------------------------------------------- |
| Display | **Albert Sans** 700–800 | `h1`–`h3`, big figures, vehicle names (the logo's face) |
| Body    | **Inter** 400–600       | Everything else, including numbers                      |

- Numbers use Inter's **tabular digits** (`tabular-nums`; `font-mono` maps to
  the same) so columns line up. There is no monospace face.
- Sentence case everywhere: "Add record", not "Add Record". No uppercase
  labels.
- Both fonts are self-hosted via `@fontsource-variable` (SIL OFL). Never load
  fonts from a third-party CDN: for an EU product that is a GDPR problem.

---

## 5. Shape, space, motion

- **Radius:** small and square like the logo: `rounded` 4 px, cards
  `rounded-lg` 6 px. Full pills only for counts and avatars.
- **Borders over shadows:** cards are flat with a 1 px `border-border`.
  `shadow-md` only on hover, `shadow-xl` for dialogs.
- **Width:** `.page-wrap`, at most 1440 px.
- **Motion:** 150–180 ms fades and pops only, off under
  `prefers-reduced-motion`.

---

## 6. Page patterns

**Header.** Logo, then _Fleet_; the active item has a 2 px oxide underline.
Language and theme (same as device, light, dark) are dropdowns, both quiet
ghost buttons. The account
is an ink circle with initials; its menu holds the distance unit, import and
export, _Password and account_, licenses, the operator's own pages if
there are any, and sign out. There is no other
settings page.

**Fleet dashboard.** A status strip with one bay per state (Overdue, Due
soon, Being serviced, Ready; Open issue and No dates set only when they apply) that
also filters the page; then _Needs attention_, the to-do list (overdue and
due-soon deadlines, and open issues); then _All vehicles_ as a board of bays or a
table. Search sits beside _Add vehicle_ and filters everything; search, tile, view
and sorting are kept when coming back from a vehicle. A card leads with the worst
open issue. The most urgent item is always on top.

**Vehicle page.** Bay icon, name, plate and status; the country shows
when the plate is hovered or tapped. Quick actions: log service, update mileage,
report issue, edit (phones: one row of four). One slim line holds what matters
now: the worst open issue, the next deadline as a sentence ("Inspection in 7
days"), the mileage, the year; nothing empty. Then
underline tabs (Info, Records, Issues, Files). Info shows deadlines as a ledger
list on the left and one short list of costs on the right; clicking a deadline
changes or removes it. A fact is shown once, unless it is the next deadline.
Costs are shown for a chosen period, with insurance and leasing as their share of
it (≈), above the latest records of that period.

**Records.** Grouped by year, newest first, with a yearly cost subtotal. Each
row: date, description, mileage, cost, attachment thumbnails.

**Issues.** Open issues by default; Closed and All one click away. Severity
is a filled badge and status an outlined one, photos as thumbnails.

**Documents.** People come to find _a receipt, a photo or a PDF_:

- Always a search box; it also matches the record or issue a file belongs to.
- Type filter: All / Photos / PDF. Cards with real image thumbnails; PDFs get
  an oxide PDF tile.
- Click to preview; files that can't be previewed download.
- Attaching a file to a record or issue uses `PickerDialog`: thumbnails, date and
  what a file already belongs to, never a bare list of names.
- Drop files anywhere on the panel. The large dropzone shows only when empty.

**Import and export.** One page, linked from the account menu and the empty
fleet. Import: choose a file, check what each column means, see the first rows
and every row that will be left out, then import. Nothing is saved before that,
and existing vehicles are never changed. Export uses the same columns, so a
file can be read back.

**Forms.** Create and edit share one component, `VehicleForm`, under the same
header as the vehicle page (bay icon, name, plate, live as you type). It starts
with what a new vehicle needs: basic info, deadlines and third-party insurance.
Service plan, kasko, leasing and notes sit behind _Add more details_, open when
filled in. Deadlines are a ledger card, one row per date: bay icon, label, date,
time left and a clear button. A set date looks like text until hovered; an empty
one is a field. Required fields are marked *.

**Save bar.** Sticks to the bottom of the screen: the number of unsaved changes
or fields to fix, Cancel and Save. Saving an edit asks first, in a dialog that
lists every old and new value. A mileage that drops or more than doubles is
questioned wherever it is entered. Saving with an error goes to the first field to fix. Leaving
with unsaved changes asks first, also for records and issues.

**Focus.** Text fields focus with an ink border, so focus never looks like an
error; invalid fields get the oxide border. Buttons and links use the oxide
focus ring.

**Sign in / sign up.** A dark brand panel explaining the bay states, next to
the form. The pages behind email links (new password, confirm email) use it too.
A quiet row at the bottom links to the operator's own pages, source code and licenses.

**Emails.** All share one layout, `src/lib/email-template.ts`: the logo on paper,
one card, one ink button, and a plain-text version. The logo travels inside the
message (`src/lib/email-logo.ts`), never loaded from a server. Light only, since
mail apps handle dark mode differently. Oxide marks overdue rows and links.
Wording is under `email` in the locales, in the language the person last used.

**Buttons and actions.** One primary button per view: ink fill, `h-10`,
semibold. Secondary: card fill with an `input` border. Item actions live in a
⋮ overflow menu. Every destructive action is confirmed in a `ConfirmDialog`
that names what is deleted.

**Empty states.** Say what goes here and give one action ("Upload receipts,
invoices and photos"), not just "No documents". Use the open bay icon.

---

## 7. UX principles

Every screen is checked against these. They are the classic usability
heuristics (Nielsen, Norman), applied to a fleet manager with little time.

1. **Show status at a glance.** The bay says how a vehicle is doing before you
   read anything. Live previews (the form header) show the result of an edit
   before saving.
2. **Speak the user's language.** Deadlines, garages and insurance, not
   records and entities. Estonian uses the formal register.
3. **Ask before it counts.** Saving edits, destructive actions and leaving
   unsaved work are all confirmed in the same dialog.
4. **Be consistent.** The same door, ledger and header appear on the
   dashboard, vehicle page and forms. One accent colour always means "look here".
5. **Prevent errors.** Sensible defaults, date pickers, numeric keyboards, and
   validation next to the field, in words.
6. **Recognition over recall.** Show what changed instead of making people
   remember; show the saved value next to the new one.
7. **Most important first.** Urgent deadlines top the dashboard; the form
   starts with what people edit most. Nobody should have to scan the page.
8. **Calm and minimal.** Paper and ink, few borders, one accent. Every element
   earns its place.
9. **Help in context.** Short hints where a decision is made, not a manual.
10. **Accessible by default.** Keyboard, screen reader and colour-blind users
    get the same information (see below).

---

## 8. Writing and accessibility

**Writing**

- Plain words for a busy fleet manager: "Next service in 7 days", not
  "Service interval threshold approaching".
- Every string exists in **both** `en.json` and `et.json`.
- **Estonian uses the formal _teie_ register:** "Lohistage failid siia", not
  "Lohista".
- Dates follow the user's locale. Money is shown in EUR.

**Accessibility**

- Click targets at least 36 px (`min-h-9`); main actions on mobile at least
  44 px.
- Keyboard focus is always visible: an ink border on fields, an oxide ring on
  buttons and links.
- Icon-only buttons have an `aria-label`; decorative icons `aria-hidden`.
- Toggles use `aria-pressed`; live errors use `role="alert"`.
- Every page has a `PageMeta` with its own title and description, and one `h1`.
  After navigation the focus moves to that `h1`.
- Explain a field with `hint` on `Field`; it is linked with `aria-describedby`.
  A placeholder is only ever an example.
- "Skip to content" is the first stop on every page.

---

## 9. Implementation

### Where things live

| Piece                                 | File                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| Tokens, fonts, radius, shadows        | `src/styles.css`                                                             |
| Bay icon                              | `src/components/BayIcon.tsx`                                                 |
| Vehicle status, its colour            | `vehicleBayState()`, `bayStateTone` in `src/components/VehicleTable.tsx`     |
| Deadlines, cut-offs, service estimate | `src/lib/deadlines.ts` (shared), `src/lib/deadline-data.ts` (server loader)  |
| Header and nav                        | `src/components/Header.tsx`                                                  |
| Sign-in / sign-up layout              | `AuthShell` in `src/components/BrandHero.tsx`                                |
| Shared controls (see below)           | `src/components/ui/`                                                         |
| Form fields with label and error      | `src/components/form/fields.tsx`                                             |
| Create and edit vehicle form          | `src/components/VehicleForm.tsx`                                             |
| Licence plates                        | `src/components/LicensePlate.tsx`, `src/lib/countries.ts`                    |
| Import and export                     | `src/routes/data.tsx`, `src/components/ImportFleet.tsx`, `src/lib/transfer/` |
| Page title and description            | `src/components/PageMeta.tsx`                                                |

### Shared controls

Screens use these instead of styling raw elements, so a change lands
everywhere at once. Behaviour (focus, keyboard) comes from Base UI.

| Need                                  | Use                                                      |
| ------------------------------------- | -------------------------------------------------------- |
| Button, or a link that looks like one | `Button`, `buttonVariants()` on a `<Link>`               |
| Text field, select, search, checkbox  | `Input`, `Textarea`, `Select`, `SearchInput`, `Checkbox` |
| Pick a view or filter                 | `Segmented`                                              |
| Status label, count                   | `Badge`, `CountBadge`                                    |
| Error or success message              | `Alert`                                                  |
| Nothing here yet, no results          | `EmptyState`                                             |
| Section heading                       | `SectionTitle`                                           |
| Modal, bottom sheet, confirmation     | `Dialog`, `ConfirmDialog`                                |
| ⋮ item actions                        | `OverflowMenu`                                           |

Controls are 44 px tall on phones and 36 px on larger screens; `size="lg"`
(40 px) is for a page's main action.

### Enforcement

`npm run lint` fails on raw colours in `src/` (`#hex`, `rgb()`, `hsl()`,
`oklch()`) and on Tailwind palette classes (`bg-white`, `text-gray-500`, …).
To add a colour, create a token in `src/styles.css` with a light and a dark
value, map it in `@theme inline`, then use the class.

---

## 10. Brand use

Who may use the logo, the status icons and the name, and how, is set in
[BRANDING.md](../BRANDING.md). The code is under the [AGPL-3.0](../LICENSE).
