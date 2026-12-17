# Reference: Exact 12-Phase Running Biomechanics (Richard Williams / Split-Row NEAR/FAR Canon)

Validated production kinematics imported from GREY ASH (Pylyp V4.2, Townsfolk V3, Crossbowman NB3 V2, Executioner NB3).

## 1. Joint Angle Table (`PHASES_A` & `PHASES_B`)
Angle convention: `0° = right (+X)`, `90° = straight down (+Y)`, `> 90° = back/left (-X)`.  
Torso pitch: `shoulder = (hip_x + 46 * s, hip_y - 96 * s)` (`~25.6°` forward lean), `head = (sh_x + 24 * s, sh_y - 26 * s)`.

| Frame | Phase | `hip_dy` | `NEAR` Right Leg `(thigh, shin, foot)` | `FAR` Left Leg `(thigh, shin, foot)` | Role in Cycle |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `F00` | `01 NEAR Contact` | `+2` | `(52°, 74°, -10°)` | `(124°, 168°, 130°)` | Heel strike on NEAR leg; FAR shin kicked high horizontally back |
| `F01` | `02 NEAR Down` | `+14` | `(64°, 96°, 0°)` | `(118°, 178°, 145°)` | Lowest compression on flat NEAR foot; FAR shin horizontal in air |
| `F02` | `03 NEAR Passing` | `-4` | `(90°, 94°, 0°)` | `(64°, 156°, 138°)` | Straight NEAR leg in front; FAR knee driving forward tucked behind |
| `F03` | `04 NEAR Push-Off` | `-8` | `(120°, 134°, 60°)` | `(42°, 102°, 82°)` | Full rear toe extension on NEAR leg; FAR knee lifted high forward |
| `F04` | `05 Flight A (air)` | `-18` | `(132°, 174°, 142°)` | `(38°, 78°, 15°)` | Full airborne apex — both feet off ground, horizontal NEAR back kick |
| `F05` | `06 Pre-Contact B` | `-9` | `(128°, 172°, 136°)` | `(46°, 72°, -12°)` | FAR leg reaching forward-down for heel strike; NEAR kicked high back |
| `F06` | `07 FAR Contact` | `+2` | `(124°, 168°, 130°)` | `(52°, 74°, -10°)` | Mirror swap of `F00` (FAR leads in background) |
| `F07` | `08 FAR Down` | `+14` | `(118°, 178°, 145°)` | `(64°, 96°, 0°)` | Mirror swap of `F01` (FAR planted, NEAR kicked back in foreground) |
| `F08` | `09 FAR Passing` | `-4` | `(64°, 156°, 138°)` | `(90°, 94°, 0°)` | **Critical overlap:** NEAR bent leg crosses **IN FRONT OF** straight FAR leg |
| `F09` | `10 FAR Push-Off` | `-8` | `(42°, 102°, 82°)` | `(120°, 134°, 60°)` | Mirror swap of `F03` (NEAR high knee in front, FAR pushing off) |
| `F10` | `11 Flight B (air)` | `-18` | `(38°, 78°, 15°)` | `(132°, 174°, 142°)` | Mirror swap of `F04` (airborne apex, NEAR reaching forward) |
| `F11` | `12 Pre-Contact A` | `-9` | `(46°, 72°, -12°)` | `(128°, 172°, 136°)` | Mirror swap of `F05` (NEAR preparing heel strike) |

## 2. Physics `4/2`, Squash/Stretch & Parabolic `head_y` Scaling
Given a character's standing idle sprite height `H_idle` (pixels in atlas space):
- `TARGET_H` ratios relative to `H_idle`: `[0.978, 0.970, 0.993, 0.960, 0.963, 0.970] * 2`
- `STRETCH_XY`:
  - Contact: `(1.000, 1.000)`
  - Down: `(1.015, 0.960)`
  - Passing: `(1.005, 0.975)`
  - Push-Off: `(0.990, 1.015)`
  - Flight: `(1.000, 1.000)`
  - Pre-Contact: `(1.000, 1.000)`
- `CLEARANCE` (pixels off ground, calibrated for `H_idle ≈ 315 px` — scale proportionally for smaller/larger canvases):
  - Standard sprint/run: `[0, 0, 0, +5, +14, +6] * 2` (fast sprint: `[0, 0, 0, +6, +18, +7] * 2`).
  - Heavy stride (`H_idle` larger or grounded heavy fighter): `[0, 0, 0, +2, +4, +2] * 2` or scaled `[0, 0, 0, +4, +10, +5] * 2` — always ensuring `Flight` is the highest `head_y` apex.
  - Pixel-art / compact Canvas 2D sprite (e.g., `H_idle ≈ 64–128 px`): scale clearance linearly by `H_idle / 315.0` and round to integer pixels (`[0, 0, 0, +1..2, +3..6, +1..2]`).

## 3. Arm & Weapon Carry Locks
| `--weapon` | Archetype | Hand/Arm Pose Rule |
| :--- | :--- | :--- |
| `unarmed` | Unarmed fighters / superheroes / brawlers (default in SPvsHK) | Both arms bent `~90°` pumping naturally in anti-phase to legs |
| `sabre` | One-handed blade (`Low-Ready Guard`) | Right (`NEAR`) arm compact at hip, blade forward-down `~25°`; left (`FAR`) arm pumps in anti-phase |
| `flail` | Short pole/flail | Right (`NEAR`) hand at hip, beater trailing behind; left (`FAR`) arm pumps in anti-phase |
| `spear_shield` | Shield + spear | Shield on left (`FAR`) arm; spear in right (`NEAR`) hand at hip angled `~15°` |
| `crossbow` | Two-handed ranged | Held compactly in BOTH hands at waist/lower-chest, projectile visible on all 12 frames |
| `greatblade` | Heavy two-hand / cleaver | Massive blade held heavy & low in right (`NEAR`) hand trailing back-down (`~25–35°`); left (`FAR`) arm counterbalances in anti-phase |
