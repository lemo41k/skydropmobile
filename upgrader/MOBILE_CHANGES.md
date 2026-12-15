# Mobile UI simplification (v11.3)

Desktop layout is unchanged; all changes apply only below `lg` / `sm`.

- Bottom nav: 5 tabs (Cases, Upgrade, Battles, Inventory, VIP). Market opens from Inventory.
- Upgrade: wheel + 2 slots + stake + big button on one screen; tap a slot -> full-screen picker.
- Duels builder: same picker pattern; slots-preview card hidden on phones.
- Case battle builder: pinned bottom bar with total + Create.
- Filters (Inventory, Market, target skins): search + one Filters button.
- Case opening: full-width count selector and big Open button; result window trimmed.
- Log out moved into Profile on phones; live drops strip only on Cases tab.
- New: src/lib/mobile.ts, MobileFilters + SheetBar in src/components/ui.tsx.

# v11.4

- Live feed: player nicknames removed everywhere. The backend (`ws/manager.py`) no longer sends `username` in `init` / `live_drop`, and the desktop feed row shows only the time.
- Phones: the Live strip is sticky at the top of the Cases tab, chips are bigger and tinted by rarity.
- Phones: tap the strip -> bottom sheet with the full feed, rakeback claim and FAQ / Support / Terms (the desktop sidebar is hidden on phones). Close with the X, a tap on the backdrop, or by swiping the handle down.
- Phones: every tab opens scrolled to the top; light haptic tap on the bottom nav.
