# Fridge assets

All PNGs preserve alpha. Render with imageSmoothingEnabled=false and integer scaling; do not stretch aspect ratios. Originals are in art-source/fridge, outside runtime assets. Export uses nearest-neighbor sampling, centered aspect-fit, no source crop.

| File | Pixels | Bytes | Use |
| --- | --- | --- | --- |
| fridge-open.png | 156×216 | 55793 | Silver fridge, three glass shelves; display 312×432 |
| trash-bin.png | 32×32 | 1253 | Grass-green water bucket, black handle and trash bag; display 64×64 |
| hidden-foil.png | 32×32 | 1658 | Shared hidden suluguni, ham, lemon; display 64×64 |
| container-blue-closed.png | 64×48 | 2531 | Shared hidden chicken/rice; display 128×96 (2×) |
| pate-closed.png | 32×24 | 913 | Hidden pate in glass bowl; display 64×48 |
| pate-open.png | 96×96 | 16772 | Moldy pate inspection; display 288×288 |
| suluguni-open.png | 96×96 | 10342 | Moldy cheese inspection; display 288×288 |
| ham-open.png | 96×96 | 12140 | Good ham inspection; display 288×288 |
| chicken-open.png | 96×96 | 11825 | Good roasted chicken inspection; display 288×288 |
| lemon-open.png | 96×96 | 10694 | Severely moldy lemon inspection; display 288×288 |
| rice-open.png | 96×96 | 12477 | Good rice inspection; display 288×288 |

Integrated in src/fridge.ts. Tap a food to inspect it at 288×288 over the blurred refrigerator, without labels. Tap again or press Escape to return to the shelves and drag spoiled food into the bottom disposal area. Canvas uses object-fit: contain to preserve all asset proportions. Pate, suluguni and lemon are spoiled; ham, chicken and rice are good. Product anchors align to the generated glass shelves.

Plastic containers are round bowls with plain press-on lids, without clips or latches.
