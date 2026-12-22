# Task: Build a `VariantCard` component with a three-dot action menu

## Context
- Stack: <React + TypeScript + Tailwind + shadcn/ui, or yours>
- Backend: `backend/src/services/imagekit_services.py` → `get_variant_function`
  returns <describe: e.g. 3 URLs keyed by variant name: "small", "medium", "large">
- Reference screenshots:
  - `/Users/muhammadazan/Developer/fastapi/fast-api-with-crc/card-defualt1.png`: card at rest
  - `/Users/muhammadazan/Developer/fastapi/fast-api-with-crc/card-defualt2.png`: card at rest
  - `/Users/muhammadazan/Developer/fastapi/fast-api-with-crc/card-with-menu.png`: card with the menu open
## 1. Card layout
- Outer container: dark surface, subtle 1px border, large radius (~24px).
- Preview area: inset with consistent padding, thin border, rounded corners,
  image fills it (`object-cover`). Show a placeholder when there is no image.
- Footer row: title left-aligned (large, white, medium weight); three-dot
  button right-aligned on the same row.
- Overall look: minimal, premium dark UI with balanced spacing.

## 2. Three-dot button
- Rest: muted gray dots, no background.
- Hover/open: white dots on a lighter rounded-square background.
- Click toggles the dropdown. It closes on outside click and on Esc.

## 3. Dropdown menu
Darker than the card, thin border, large radius, anchored to the button.
Gray icon on the left, white label. Groups separated by divider lines:

**Group 1: Preview variants** (one item per variant from `get_variant_function`)
1. <Variant 1 name>: opens that variant's preview
2. <Variant 2 name>: ...
3. <Variant 3 name>: ...

**Group 2: Actions**
- **Retry**: calls <endpoint/handler>, shows a loading state while running
- **Delete**: red text and icon, opens a confirmation dialog before deleting

## 4. Props / data
```ts
type VariantCardProps = {
  title: string;
  imageUrl?: string;
  variants: { name: string; url: string }[];
  onRetry: () => void;
  onDelete: () => void;
};
```

## 5. Constraints
- Match the existing project components and styling tokens.
- Keyboard accessible (arrow keys in the menu, focus ring on the button).
- Don't change the backend.

## Acceptance checklist
- [ ] The card matches `card-default.png` visually
- [ ] The menu matches `card-menu-open.png`
- [ ] Preview items render one entry per variant
- [ ] Delete is red and asks for confirmation
- [ ] The menu closes on outside click and Esc