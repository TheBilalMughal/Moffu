# UI/UX Design System

## Visual direction
Primary `#6C55E8` with hover `#5A42D1`, light-first, white/off-white/neutrals, charcoal text, subtle borders and restrained shadows. Modern sans (Inter/comparable). Marketing spacious, customer guided/content-first, Admin dense/operational.

No pill/capsule language, emoji icons, colorful icon tiles, sparkle/robot/brain imagery, glowing AI orbs, purple/blue AI gradients, glassmorphism or decorative “AI SaaS” clutter. One restrained outline icon family.

## Components
Central primitives: Button/Input/Textarea/Select/Checkbox/Radio/Switch/Badge/Avatar/Tooltip/Popover/Dropdown/Modal/Drawer/Tabs/Table/Pagination/Breadcrumb/Alert/Toast/Skeleton/EmptyState/StatCard/PageHeader/FilterBar. Domain components include ReviewCard/Detail, AIDraftEditor, RiskBadge, BrandBrainForm, GoogleConnectionCard, PlanCard, UsageMeter, AddonSelector.

### Shared web control rules
Use `Button` from `@moffu/ui` for primary, secondary, outline, ghost, destructive and link actions. Standard sizes are `sm` (32px), `md` (36px), `lg` (40px) and `icon` (36px). Keep the semantic variant appropriate to the action instead of page-specific height and color classes.

Use `Dropdown` from `@moffu/ui` for filters and form choices. It renders an accessible, viewport-aware popover, supports clearable filters and searchable long lists, and replaces native `<select>` controls. Use `FilterBar` to align search, dropdown and toggle filters; use `FilterToggle` for on/off filter chips. New page-local dropdown implementations should not be added.

Keep active filter styling distinct from destructive actions, and preserve accessible labels, keyboard focus and disabled/loading states when migrating existing controls.

## Interaction
Purposeful 150-300ms motion, reduced-motion support. Airline-style compact filters and DateRangePicker. Intentional loading/empty/error/403/404/500. Unsaved-change protection. Optimistic updates only where safe; never Google publish, finance or permissions. Accessibility, keyboard, responsive and touch QA mandatory.
