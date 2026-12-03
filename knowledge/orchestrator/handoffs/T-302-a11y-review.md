# REVIEW T-302 · ux-accessibility-designer (Axel) reviews the built UI · no blockers

Copy added: nav.skip, app.livePreview, settings.sensitivity.mog2Note, settings.roi.presetsLabel, settings.roi.presets.{full,center,left,right,top,bottom,custom}, status.zonePreset, keyboardNote updated.
Measured passes: keyboard path and focus management (skip link, Start→Stop, Esc, dialogs trap and return focus), live regions not chatty, text contrast ≥ 4.5:1 light and dark, reduced motion, reflow at 200 %/400 %/375 px, honest demo and denied-camera copy, no console/CSP errors.

Findings for Uma (orchestrator decisions in brackets):
1. MAJOR 2.5.7: Focus Zone drag-only → add preset `<select id="roi-preset">` (full/center/left/right/top/bottom + custom when a drawn zone matches none), rects center {.25,.25,.5,.5}, left {0,0,.5,1}, right {.5,0,.5,1}, top {0,0,1,.5}, bottom {0,.5,1,.5}; on change set roi, save, showZone, announce `fmt(COPY.status.zonePreset,{name})` (full → status.zoneCleared); sync select from showZone (±0.005); overlay canvas aria-hidden.
2. MAJOR 1.4.11: control borders too faint → `--control-border` #6b7587 light / #6f7b90 dark on selects, .btn borders, .thumb.
3. MAJOR mobile header 225 px at 375 → compact header CSS (measured 53 px). [Decision: do NOT hide the privacy badge; show it compact using `COPY.indicator.privacyShort`.] Optional: hide the before-start notice while the camera is on.
4. minor 4.1.3: "Camera off." overwritten 45 ms later by "Event saved" → combine or queue (~700 ms); skip status write while an alert shows.
5. minor: per-event Delete buttons need names → aria-label from `COPY.timeline.deleteLabel` with {time}.
6. minor: sliders → aria-valuetext with units.
7. minor: MOG2 note → COPY.settings.sensitivity.mog2Note.
8. minor forced-colors: dots and current-page pill → @media (forced-colors: active) fixes.
9. minor: disabled Start opacity .55 → ~.7.
10. minor 2.5.8: footer link min-height 24 px; checkboxes 24 px; skip link 44 px.
11. minor copy: "Motion: Motion detected" → label "Motion" + values from `COPY.motion.values` (Axel adds).
