# Expected Behaviors Baseline

Item text: `~/.codex/skills/new-app/references/ux-baseline.md`.
One row per item. N/A needs a reason; silence is not N/A. Missing rows
without a reason block Gate A.

| Item | Status (present / missing / N/A) | Reason | Evidence (file:line or screenshot) |
| --- | --- | --- | --- |
| Lists the user can order are drag-to-reorder, with a drag handle or long-press pickup, haptic on lift/drop, and a visible drop target. | missing | Pending native implementation review | — |
| Long-press (or right-click on desktop) on any item opens a context menu: edit, duplicate, share, move, delete. | missing | Pending native implementation review | — |
| Swipe actions on rows (trailing = delete/archive, leading = pin/complete) with a full-swipe default. | missing | Pending native implementation review | — |
| Pull-to-refresh on any list backed by remote data. | missing | Pending native implementation review | — |
| Pinch/double-tap zoom on images, maps, and canvases. | missing | Pending native implementation review | — |
| Text fields: tap-away dismisses the keyboard, Return advances or submits, and the right keyboard type and autofill hints are set. | missing | Pending native implementation review | — |
| Destructive actions use undo (toast with Undo, ~5-8s) instead of "Are you sure?" modals. Use a confirm dialog only when the action is irreversible and undo is impossible. | missing | Pending native implementation review | — |
| Autosave drafts; never lose typed input on navigation, backgrounding, or crash. | missing | Pending native implementation review | — |
| Shake/Cmd-Z undo and Cmd-Shift-Z redo where editing exists. | missing | Pending native implementation review | — |
| Every screen has designed loading (skeletons, not spinners), empty (with a next action), error (with retry), and offline states. | missing | Pending native implementation review | — |
| Optimistic UI for fast actions; roll back with a message on failure. | missing | Pending native implementation review | — |
| Haptics on meaningful events only (toggle, drop, success, error); no haptic spam. | missing | Pending native implementation review | — |
| Buttons show pressed, disabled, and in-progress states; no double-submit. | missing | Pending native implementation review | — |
| Search on any collection over ~15 items, plus sort and filter with the choice remembered. | missing | Pending native implementation review | — |
| Back swipe/gesture always works; deep links open the right screen; state restores after relaunch. | missing | Pending native implementation review | — |
| Keyboard shortcuts and menu-bar commands on desktop/iPad; full tab/focus order on web. | missing | Pending native implementation review | — |
| Share sheet, copy, and export where content is shareable. | missing | iOS demo plan preview and system cancellation passed. Android and connected account export still need verification. | tests/native/Flow/Journey.swift, docs/design/screenshots/share-preview.png |
| Dark mode, Dynamic Type/text scaling, Reduce Motion, and high contrast are respected. | missing | Pending native implementation review | — |
| VoiceOver/TalkBack labels and 44pt minimum targets; every gesture has a visible, non-gesture alternative. | missing | Pending native implementation review | — |
| Respect safe areas, landscape/iPad/resizable windows, and system language/locale/units. | missing | Pending native implementation review | — |
| Notifications are opt-in, asked for in context (not on first launch), and manageable in settings. | missing | Pending native implementation review | — |
| Settings includes data export, account deletion, and privacy controls. | missing | Pending native implementation review | — |
| Animations are 150-300ms, interruptible, and spring-based for physical moves. | missing | Pending native implementation review | — |
| Onboarding is skippable and under 3 screens; first-run value comes before sign-up where possible. | missing | Pending native implementation review | — |
| Sensible defaults: remember last-used choices, prefill from context, and never ask for what you already know. | missing | Pending native implementation review | — |
