# ICON-REGISTER - one icon, one meaning, across the app (CB Accounts, CRM, Finance, Home, the shell)

Athi, 16 Dec 2026 walk: *"in many places I noticed too many times repeating the same icon, possibly two different actions, but still the icon states the same."*
This is the app's half of the icon rule; [ICON-MAP.md](ICON-MAP.md) is the till and online shop's half and its rows are in force here too. **An icon sits in ONE row of ONE of the two files.**
It extends, never replaces, the presentation principles (DECISIONS 2026-10-10 "Icons instead of words"; "no clutter, graphical, correct"): a picture where a picture is enough, and words always reachable.

## Rules
1. **One icon = one meaning.** A glyph or drawing that means "Menu" in one place does not mean "Lines" or "People" in another. A new icon is added to the register in the same change.
2. **One meaning = one icon.** The same action wears the same picture on every screen (a pillar and its own front door on Home may share: sell and till, money and accounts, people and employees).
3. **A picture repeated on every row only when each row's own action differs.** If every row offers the same action, the action belongs on the selection (the list's bulk bar, CMP037), not on each row.
4. **Every icon has words.** Icon-only controls carry `aria-label` AND `title` (the tooltip; a held press on touch). A rail that folds to icons keeps each item's name as its tooltip. A disabled control says why.
5. **Disclosure is the caret ▾.** One caret for "opens a menu or list"; sort arrows are the list header's own.
6. **Drawings are told apart at a glance.** No two rail drawings share half their strokes; no two Home or switcher areas wear one glyph.

Checked by `e2e/icon-register-guard.cjs` (CI, Offline guards): R1 the table, R2 the library's own glyphs, R3 the manifest, R4 the Accounts rail, R5 icon-only buttons without words (a ratchet).
Measured by `e2e/scan-icon-clash.cjs` (a browser, on a SIT box): the first measure is docs/walks/ICON-CLASH-2026-12-16.md in the docs repo.

## Register
| icon | meaning | where | words (aria-label / title) |
|---|---|---|---|
| ✓ | Save, or done | ui.js save / done; "All clear" | Save / Done |
| ‹ | Back; the step before | ui.js back; Earlier on a period step | Back / Earlier |
| › | The step after | period step | Later |
| ↗ | Open | ui.js open | Open |
| ✎ | Edit | ui.js edit | Edit |
| − | Remove a line or one off | ui.js remove | Remove |
| ⓘ | Info | ui.js info | Info |
| ⋯ | More | ui.js more | More |
| ⌂ | Home (no area wears it) | CMP023 | Home |
| 💬 | Assistant | CMP024 | Assistant |
| ↘ | Send to the background | CMP031 | Background |
| ▾ | Opens a menu or a list | CMP033 openers, area switcher, Filters, View | the opener's word |
| ▸ | Expand a row (it turns to open) | CMP034 | Expand / Collapse |
| ⇣ ⇡ | Expand all / collapse all | CMP034 | Expand all / Collapse all |
| ⇅ | Sort by this column | CMP039 | the column's name |
| ▥ | Choose the columns | CMP033 | Columns |
| ☐ | Select rows | CMP034 | Select |
| ⤢ | Open this box large | CMP069 | Focus |
| ∥ | Parallel run (their books beside ours) | manifest:compare | Parallel run |
| ⌒ | Trend | manifest:trend | Trend |
| ⇥ | Delivery (out) | manifest:delivery | Delivery |
| ⇤ | Suppliers (in) | manifest:suppliers | Suppliers |
| ◨ | Sell and the Till | manifest:sell manifest:till | Sell / Till |
| ◒ | People and Employees | manifest:people manifest:employees | People / Employees |
| ◩ | Combo Lab | manifest:combo-lab | Combo Lab |
| ◪ | Product Lab | manifest:product-lab | Product Lab |
| ◎ | Network Lab | manifest:network-lab | Network Lab |
| ◲ | Conversion Lab | manifest:conversion-lab | Conversion Lab |
| ▧ | Reports | manifest:reports | Reports |
| ▨ | Operations | manifest:operations | Operations |
| ◰ | Your business (the shop's details) | manifest:shop | Your business |
| ▩ | Policy | manifest:governance | Policy |
| ◭ | Standards | manifest:standards | Standards |
| ≈ | Compatibility | manifest:compatibility | Compatibility |
| ⊡ | Connectors | manifest:connectors | Connectors |

Rows in ICON-MAP.md that the app also uses, by their one meaning: ✕ dismiss (close, cancel, clear, remove from a list) · ☰ Menu · 🔑 what they can do (Capabilities in the top bar) · ↻ read again / try again · ⚙ Settings (the Setup area) · ≡ names / lines view · ☑ To do (the Tasks area) · ▤ Grid view · ▦ the Catalogue's products · 🔒 Lock · 🗑 clear / delete · 🔔 notifications / Activity.

## Clashes found on 16 Dec 2026 and how this resolves them
| was | now |
|---|---|
| ☰ meant Menu (top bar), Lines (list view) and People / Employees (Home) | Menu keeps ☰; Lines becomes ≡; People and Employees become ◒ |
| ⚙ meant Settings, Columns (every list) and Operations | Settings keeps ⚙; Columns becomes ▥; Operations becomes ▨ |
| ▤ meant Grid (every list) and Sell / Till (Home) | Grid keeps ▤; Sell and Till become ◨ |
| ⌂ meant Home and "Your business" (Settings, in the switcher) | Home keeps ⌂; Your business becomes ◰ |
| ☑ meant To do (Tasks) and Select (every list) | To do keeps ☑; Select becomes ☐ |
| ⇅ meant Sort (every header) and Conversion Lab | Sort keeps ⇅; Conversion Lab becomes ◲ |
| ↗ meant Open (library) and Trend | Open keeps ↗; Trend becomes ⌒ |
| ⇆ meant Trade network and Parallel run; ⇄ meant Connectors and Arrange keys | Trade keeps ⇆; Parallel run becomes ∥; Connectors becomes ⊡ |
| ◈ Labs and Product Lab; ▣ Buy and Combo Lab; ⌾ Network and Network Lab; ⚑ Policy and Raise dispute | Labs, Buy, Network keep theirs; the lab and the Policy take ◪ ◩ ◎ ▩ |
| ▼ and ▾ both drew "opens" (and ▼ also means sorted descending) | the switchers draw ▾ |
| Standards ✓ (Home foot) and ≡ (the entry) | both ◭ |
| the Accounts rail: Balance sheet ~ Bank (82% alike), How we are doing ~ Assets (80%), Closing stock ~ Packs (78%) | Balance sheet, Assets and Packs redrawn |
| icon-only with a name for a screen reader and no tooltip: Activity, the list's ▸ Expand, the Accounts rail when it folds | each carries `title` |

## Known, not yet resolved (named so they are not forgotten)
- ▲ / ▼ mean sorted ascending / descending in list headers and ahead / behind in the Trial balance line and the Standards compare. Needs a decision on the trend arrows (a coloured ▲ ▼ is the usual finance reading).
- Back is ‹ in the app and ← in the till (ICON-MAP). One of them should win.
- 🔑 in the top bar (Capabilities) and in Employees (What they can do) are near cousins; the rail screen (RAL002) menu draws 💬 / ⚙️ / 📊 / 🗑️ again for other meanings (messages vs Assistant, rules vs catalogue setup, metrics vs MIS, delete vs trash). That screen is the rail's, not the circle's.
