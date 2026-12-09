# Visual style

The entire game uses pixel art. Always generate and edit game images, environments, characters, props, and projectiles in a consistent pixel-art style: crisp pixel edges, a limited palette, and no photorealistic textures or smooth rendered gradients. Apply this rule to every future image-generation prompt for this project unless the user explicitly requests an exception. Preserve transparency for standalone sprites and disable smoothing when rendering pixel assets.

# Default character references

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
