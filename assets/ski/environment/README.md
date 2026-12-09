# Ski environment

Generated with built-in image_gen, without PixelLab. Integrated in src/ski.ts: scrolling mirrored tiles, single-use start and finish overlays, nearest-neighbor rendering. Slope posts were subsequently recolored blue.

- `slope.png`: overhead snow, edge posts and thin connecting ropes.
- `start.png`: transparent START gate and blue starting line.
- `finish.png`: transparent FINISH gate and checkered finishing line.

## Vertical repetition

Use alternating normal and vertically reflected copies of slope.png. The period is twice the image height. This makes boundary pixels identical even though the generated image is not a verified ordinary repeat tile. Do not simply repeat the unreflected image. Snap drawing coordinates to integer pixels and set Canvas `imageSmoothingEnabled = false` (CSS `image-rendering: pixelated`).

Start and finish are single-use overlays; never include them in the repeating background. Scale gate poles to align with the slope ropes. Generated gate proportions differ slightly, so align using pole positions rather than outer transparent margins.

## Generation prompt specifications

All: production pixel art, crisp square pixels, limited palette, no blur, no smooth gradients, no people.

Slope: square overhead ski slope, central 90% empty pale snow, straight boundaries at 5% and 95%, regularly spaced red/navy posts joined by subtle slate-blue ropes, sparse cold blue snow texture and edge snowbanks, no horizon or perspective narrowing. Requested identical plain snow seam margins and continuous ropes.

Start: transparent wide gate, red/navy poles, pale blue overhead START banner with navy pixel letters, small snow piles and thin blue start line.

Finish: transparent wide gate, red/navy poles, ivory FINISH banner with navy pixel letters and checker trim, snow piles and narrow black/ivory checkered finish stripe.
