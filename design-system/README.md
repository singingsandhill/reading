훕라 리딩클럽은 함께 책을 읽고 천천히 이야기하는 독서 모임이다. 화면은 종이책처럼 조용하고 따뜻하게 만든다.

## Content fundamentals

- Write Korean first, in a warm polite register (해요체): "밑줄 그은 문장 하나씩 들고 와서 이야기해요." Address the reader directly and softly; no slogans, no exclamation marks.
- Name the club exactly "훕라 리딩클럽". Book titles go in 『 』, quoted lines in 「 」.
- Sentence case for any Latin text. No emoji; use words or a thin line icon.
- Buttons are short verbs: "참여하기", "후기 쓰기", "책 고르기".
- Dates read "12월 셋째 주 토요일"; page references "14쪽".

## Visual foundations

**Colour.** Set pages on `paper`, cards on `paper-raised`. Text is `ink`; secondary text is `ink-muted`. `forest` is the one action colour (primary buttons, links, focus). `clay` marks a single emphasis or a quotation per view. `gold` and `sage` are fills only: gold for bookmarks and highlighter marks, sage for selected rows and tags, with `ink` text on both. Never put `gold` or `hairline` behind or as text. Text on `forest` is `on-forest`.

**Type.** Headings use the serif family (`display`, `title`, `heading`); everything functional uses the sans family (`body`, `label`, `caption`). One `display` per page. Keep body lines under about 34 Korean characters per line; leading stays at the `body` 1.75.

**Spacing.** Only `space-2`, `space-4`, `space-6`, `space-8`. Card padding is `space-4`; gaps between cards `space-6`; between sections `space-8`.

**Shape.** Near-square corners: `radius-sm` for tags, inputs and decorative spine blocks, `radius-md` for buttons and cards, `radius-lg` for modals. Separate surfaces with a 1px `hairline`, not shadows. Use no gradients and no shadows.

**Focus and states.** Focus ring is a solid 2px `forest` outline with a 2px offset (8:1 on `paper`). Hover darkens a `forest` fill slightly or underlines a link; disabled uses `ink-muted` at 50% on `hairline`. A control's own border is 1px `ink-muted` (3:1 or better).

**Imagery.** Book covers on `paper` with a hairline border, no drop shadow. Decorative motif: book spines of unequal width standing on a shelf line.

## Iconography

No icon set exists in the source. Use 1.5px-stroke line icons in `ink` or `forest`, square caps, no fills, no emoji. Flag any substitute icon library you pick.

## Fonts

Headings: Noto Serif KR (Google Fonts, 600 and 700). Text: Noto Sans KR (400 and 500). Both are hosted, so load them with a Google Fonts link; the stacks in `tokens.json` fall back to system Korean fonts.

## Using it in code

- `tokens.json` is the source of truth; `tokens.css` is generated from it (custom properties `--paper`, `--forest`, `--space-4`, `--radius-md`, `--font-serif`, plus one class per text style such as `.display` and `.body`).
- Import `design-system/tokens.css` once in the app's root layout, and load Noto Serif KR (600, 700) and Noto Sans KR (400, 500) from Google Fonts.
- Build with the variables, never raw hex values.
