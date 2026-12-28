# MFG ERP — Frontend Design System

> **Single source of truth for the entire MFG ERP frontend.** Every page, module, component, form, table, dashboard, dialog and navigation element must follow this document. Do not introduce page-specific colors, fonts, spacing or component styles without updating this design system first.

## 1. Design direction

Build a calm, modern, enterprise-grade manufacturing ERP interface inspired by the supplied Meldima Comfort ERP design-system reference.

- Visual character: professional, structured, minimal, confident and operational.
- Primary identity: deep teal with a brighter teal secondary palette.
- Surfaces: cool, near-white neutrals with subtle borders.
- Tertiary accent: warm brown/orange, used sparingly for secondary emphasis.
- Status colors: semantic green, amber and red.
- Avoid: purple/AI gradients, random accent colors, excessive shadows, glassmorphism, decorative animations, oversized rounded cards and inconsistent page styling.
- The interface must prioritize clarity, data density, scanability and fast daily use by office and factory teams.

## 2. Color tokens

Use these semantic tokens everywhere. Never scatter raw hex values through page components. The values below are calibrated from the supplied reference image; if a higher-resolution official palette is provided later, update the tokens here and propagate them centrally.

| Token | Hex | Usage |
|---|---|---|
| Primary | `#004D4F` | Main brand, primary buttons, active navigation, key actions |
| Primary Container | `#0F5A61` | Selected/contained primary surfaces |
| Secondary | `#006A63` | Secondary actions, supporting highlights |
| Secondary Container | `#8EF0E6` | Soft teal highlights, selected chips, subtle emphasis |
| Tertiary | `#5B3000` | Rare warm accent, tertiary emphasis |
| Tertiary Container | `#FFDCC6` | Soft warm accent backgrounds |
| Surface | `#F5F7F8` | Main application background |
| Surface Container | `#E8ECEF` | Cards, panels, grouped controls |
| Surface Bright | `#FFFFFF` | Inputs, elevated content and clean surfaces |
| Outline | `#757A7A` | Borders, dividers and neutral outlines |
| Success | `#008F50` | Completed, active, approved, success |
| Warning | `#9A5200` | Pending, attention, at-risk |
| Error | `#BA161A` | Failed, rejected, destructive actions |
| Background | `#F5F7F8` | App canvas |
| Deep Teal | `#0D5A61` | Deep accent and selected emphasis |
| Error Container | `#FFDAD5` | Soft error backgrounds |

### Color usage rules

- Primary text: `#172124`.
- Secondary text: `#596568`.
- Disabled text: `#929B9D`.
- Main page background uses Surface/Background.
- Cards use Surface Bright or Surface Container depending on hierarchy.
- Primary buttons use Primary with white text.
- Secondary buttons use Surface Bright with Primary text and Outline border.
- Tertiary color is an accent, not a second primary.
- Use semantic status colors only for status, feedback and meaningful indicators.
- Maintain accessible contrast. Never use pale teal or pale warm fills for small text without a sufficiently dark foreground.
- Do not communicate status by color alone; always include a label or icon.

## 3. Typography

Use the same type roles throughout the application.

| Role | Font | Weight | Usage |
|---|---|---:|---|
| Display SM | Instrument Sans | 700 | Large dashboard KPI or page-level display only |
| Heading / Title | Instrument Sans | 600–700 | Page titles and section headings |
| Body LG | Instrument Sans | 400 | Main body and descriptions |
| Body MD | Instrument Sans | 400–500 | Default interface text |
| Label / Button | Instrument Sans | 600 | Form labels, buttons, tabs and navigation |
| Mono MD | Red Hat Mono | 500 | IDs, reference numbers, codes and technical values |

### Type scale

| Element | Size | Line height |
|---|---:|---:|
| Display | 32px | 40px |
| Page title | 24px | 32px |
| Section heading | 18px | 26px |
| Card heading | 16px | 24px |
| Body | 14px | 21px |
| Secondary/body small | 13px | 19px |
| Label | 12px | 16px |
| Caption / metadata | 11px | 16px |
| Data code / ID | 12px | 18px |

- Use Instrument Sans as the default UI font.
- Use Red Hat Mono only for IDs, codes, serial numbers and compact technical metadata.
- Avoid using more than three font weights in one view.
- Use tabular numerals for quantities, money, dates and KPI values where supported.
- Do not use all-caps for long labels.

## 4. Spacing and layout

Use a consistent 4px spacing system.

| Token | Value |
|---|---:|
| space-1 | 4px |
| space-2 | 8px |
| space-3 | 12px |
| space-4 | 16px |
| space-5 | 20px |
| space-6 | 24px |
| space-8 | 32px |
| space-10 | 40px |
| space-12 | 48px |

- Desktop page content: max-width 1440px, centered where appropriate.
- Desktop page padding: 32px.
- Tablet page padding: 24px.
- Mobile page padding: 16px.
- Standard section gap: 24px.
- Standard card gap: 16px.
- Form field vertical gap: 16px.
- Dense table row height: 48px minimum.
- Standard table row height: 52px.
- Use responsive grids; do not force desktop tables to overflow the viewport. Provide a deliberate responsive table/card treatment.

## 5. Shape, borders and elevation

| Element | Rule |
|---|---|
| Small controls | 8px radius |
| Inputs and buttons | 10px radius |
| Cards and panels | 12px radius |
| Large grouped surfaces | 16px radius |
| Pills / status chips | Fully rounded |
| Standard border | 1px solid Outline at low visual intensity |
| Divider | 1px neutral border |
| Shadow | Subtle and rare |

- Prefer clear borders and surface contrast over heavy shadows.
- Do not put every element inside a card. Use cards only to group related information.
- Keep card padding consistent: 16px standard, 20–24px for major dashboard panels.
- Use a clear focus ring for keyboard navigation.

## 6. Core components

All components must be reusable and visually consistent.

### Buttons
- Primary: filled Primary; used for the main action in a section or form.
- Secondary: neutral surface, teal text and border.
- Tertiary / text: no filled background; use for low-emphasis actions.
- Destructive: Error color and explicit confirmation for irreversible actions.
- Standard height: 40px; compact: 32px; large: 48px.
- Include loading, disabled, hover, focus and pressed states.
- Avoid multiple competing primary buttons in one action group.

### Inputs and forms
- Input height: 40px standard.
- Textarea minimum height: 96px.
- Label above the control; helper/error text below.
- Required fields must be clearly marked.
- Show validation beside the relevant field.
- Use appropriate input types, autocomplete and keyboard behavior.
- Do not rely on placeholder text as a label.
- Group long forms into logical sections with clear headings.
- Keep save/cancel actions consistently positioned.

### Cards and panels
- Use Surface Bright for primary content cards.
- Use Surface Container for secondary groupings or KPI backgrounds.
- Header, body and footer spacing must be consistent.
- Avoid nested cards unless there is a clear information hierarchy.

### Tables
- Use clear column headers, consistent alignment and row spacing.
- Right-align numeric and currency columns.
- Keep status chips compact.
- Provide search, filters, sorting and pagination when relevant.
- Include loading skeleton, empty state and error state.
- Row actions should be discoverable and should not clutter the table.
- Support horizontal scrolling only when a responsive alternative is not practical.

### Badges and status chips
- Use semantic colors for status only.
- Use concise labels such as Active, Pending, Approved, Rejected, In Progress and Completed.
- Keep badge size and padding consistent.
- Do not use status colors as decorative category colors.

### Navigation
- Use the same navigation structure, active state and icon style across all modules.
- Active navigation uses Primary or Primary Container.
- Keep labels visible and unambiguous.
- Module access must follow backend RBAC permissions; hide or disable actions only according to the established authorization behavior.

### Dialogs, drawers and menus
- Use dialogs for focused confirmation or short workflows.
- Use drawers for contextual detail or longer secondary workflows.
- Destructive actions require a clear action label and confirmation.
- Close controls, escape behavior and focus management must work.

## 7. Iconography

- Use one consistent outline icon family throughout the app.
- Prefer Lucide icons.
- Standard sizes: 16px inline, 18px control, 20px navigation, 24px prominent action.
- Icons must have accessible labels when they are the only visible control content.
- Do not mix emoji, filled icon packs and outline icons in the same navigation or toolbar.

## 8. Motion and interaction

Motion should clarify state changes, not decorate the ERP.

- Use short transitions, generally 120–200ms.
- Use subtle hover and pressed feedback.
- Animate menus, dialogs and drawers with restrained movement.
- Loading should use skeletons or compact progress indicators.
- Respect `prefers-reduced-motion`.
- Avoid continuous animation, bouncing, parallax and large page transitions.
- Never delay a business action for the sake of animation.

## 9. Responsive behavior

- Desktop: full sidebar/navigation and data-rich workspace.
- Tablet: compact navigation and responsive multi-column layouts.
- Mobile: single-column content, compact header, touch-friendly controls and responsive data presentation.
- Breakpoints should be centralized in the frontend styling system.
- Minimum touch target: 44px.
- Prevent horizontal page overflow.
- Forms, dialogs and menus must fit small screens.
- Preserve the same brand, type scale, semantic colors and component behavior on every device.

## 10. Application states

Every data-driven page must consider:

1. Loading — skeletons or progress indicator.
2. Empty — explain what is empty and provide a relevant next action if permitted.
3. Error — clear message and safe retry where possible.
4. Success — concise confirmation.
5. Disabled — explain why an action is unavailable where useful.
6. Permission denied — show an appropriate access message without exposing restricted data.

## 11. Accessibility and usability

- Use semantic HTML and correct heading hierarchy.
- All controls must be keyboard accessible.
- Visible focus indicators are mandatory.
- Associate labels and validation messages with form controls.
- Maintain readable contrast.
- Do not rely on color alone for meaning.
- Use descriptive button labels and accessible names for icon-only controls.
- Announce important asynchronous status changes to assistive technology.

## 12. Engineering rules

- Keep design tokens centralized (CSS variables or the existing theme/token layer).
- Reusable UI primitives must consume these tokens.
- Do not hardcode hex values, spacing, font families or radii in individual pages.
- Do not create a separate design language for HR, Sales, Sampling, Sourcing, Production, Dispatch, Inventory, Accounts, Karigar or Super Admin.
- Module-specific screens may have different information architecture, but their visual language must remain identical.
- Preserve existing routes, API contracts, backend logic, RBAC and business workflows.
- Do not invent backend functionality in the UI. If an API is missing, document the dependency rather than faking a successful operation.
- Keep components responsive and reusable.
- Before considering a page complete, verify loading, empty, error, success, disabled and permission states.

## 13. Module consistency checklist

Before merging or completing any page, confirm:

- [ ] Correct semantic color tokens are used.
- [ ] Instrument Sans and Red Hat Mono roles are followed.
- [ ] Spacing and radii follow this document.
- [ ] Shared buttons, inputs, cards, tables and badges are reused.
- [ ] Responsive behavior works on desktop, tablet and mobile.
- [ ] Loading, empty, error and success states are implemented.
- [ ] Accessibility and keyboard focus are covered.
- [ ] RBAC is respected.
- [ ] Existing backend/API behavior is preserved.
- [ ] No new one-off colors or styling rules were introduced.

---

**Source of truth:** This file is the frontend-wide design contract for MFG ERP. Read and follow it before implementing or modifying any frontend page or component. If the design changes, update this document and the centralized tokens first, then apply the change consistently across all modules.
