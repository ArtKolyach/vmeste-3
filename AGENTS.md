# Visual style

The entire game uses pixel art. Always generate and edit game images, environments, characters, props, and projectiles in a consistent pixel-art style: crisp pixel edges, a limited palette, and no photorealistic textures or smooth rendered gradients. Apply this rule to every future image-generation prompt for this project unless the user explicitly requests an exception. Preserve transparency for standalone sprites and disable smoothing when rendering pixel assets.

# Default character references

## Pixel resolution and delivery

Before generating assets, inspect their intended Canvas draw size (including source crops). Specify a logical pixel grid in the prompt, not merely a large output resolution. Default targets:

- Tiny balls and simple pickups: 16x16; tall pickups such as juice: 16x24.
- Compact projectiles and effects: 24x24 for a 48x48 draw size; up to 32x32 when readability requires it.
- Individual characters: 32x48 or 48x64, chosen to match their actual draw size and silhouette.
- A joined character pair: 48x64 or 64x96, preserving aspect ratio.
- Repeating floor textures: 32x32 or 64x64; detailed architectural modules: 128x128 or 128x256. Use 256x256 only when the displayed detail needs it.
- Full courts/backgrounds: choose dimensions from the actual game canvas and detail scale; do not apply the small-sprite limits to a full scene.

These are logical grids and runtime export targets, not guaranteed generator output sizes. If the generator returns an enlarged image, export a compact runtime PNG before connecting it to the game. Preserve alpha, use nearest-neighbor sampling, and inspect the result at actual gameplay size, including rotation or animation. Avoid fine textures, dithering, and smooth gradients; prefer broad color clusters and roughly 8-24 colors for small sprites. Do not distort aspect ratios or blindly shrink existing source-cropped assets without updating crop coordinates.

Prefer integer display scaling (1x, 2x, 3x) and integer positions where practical; disable image smoothing. For rotating sprites, prefer a coarse grid, simple silhouettes, and small palettes to reduce shimmer.

Keep high-resolution generation originals outside runtime asset paths; preserve canonical character references. Report final dimensions and file size. Review small sprites above 20 KB and architectural tiles above 100 KB for unnecessary detail, alpha noise, or oversized exports; these are review thresholds, not hard limits. Do not load large source atlases when only their exported individual sprites are used.

## Character accent colors

- Boy: purple, taken from his headband in `assets/characters/boy/default/idle-front.png`.
- Girl: orange, taken from her socks in `assets/characters/girl/default/front.png`.

These are the characters' primary identity colors. Use them consistently for character-associated UI accents, player indicators, and asset accents. When an exact color value is needed, sample the corresponding clothing region in the canonical reference; do not infer identity colors from rackets or other generated accessories.

## Reference paths

Both characters are right-handed padel players. Keep the racket in their anatomical right hand across idle and strike sprites. In the north-facing overhead back view, the right arm is on image right. Verify shoulder-to-hand continuity when generating action poses.

Paths are relative to the repository root:

- Girl default skin: `assets/characters/girl/default/`; canonical front reference: `assets/characters/girl/default/front.png`.
- Boy default skin: `assets/characters/boy/default/`; canonical front reference: `assets/characters/boy/default/idle-front.png`. The user's shorthand `boy/default/front` refers to this file.
- Default overhead padel sprites: `assets/characters/girl/default/pong-idle-overhead.png` and `assets/characters/boy/default/pong-idle-overhead.png`.

When creating alternative skins, poses, or camera angles, inspect and supply the canonical character images as visual references. Preserve recognizable character identity and pixel-art style; preserve default clothing unless the requested skin changes it. Use existing angle-specific sprites as supplementary pose references when useful. Keep default reference assets intact and save alternatives separately unless replacement is explicitly requested.
