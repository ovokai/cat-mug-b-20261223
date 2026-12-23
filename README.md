# The Cat Clearly Did Not Knock Over That Mug

[![make.fun](https://make.fun/badge/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d.svg)](https://make.fun/bounty/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d)
[![rank](https://make.fun/badge/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d/ovokai/cat-mug-b-20261223/rank.svg)](https://make.fun/bounty/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d)
[![reward](https://make.fun/badge/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d/ovokai/cat-mug-b-20261223/reward.svg)](https://make.fun/bounty/u-bryanphan-the-cat-clearly-did-not-knock-over-that-d5833c8d)

A zero-dependency Node program that hand-rasterizes one square 1024×1024 picture:
a wide-eyed orange tabby sitting primly in a warm kitchen, one paw raised in
denial, beside a toppled teal mug and a glossy coffee puddle complete with
splashes, steam, and one incriminating paw print. The cat, clearly, did not
knock over that mug.

Rendering is done from scratch at 2× supersampling (ellipses, polygons,
capsules, arcs, rotated rounded rectangles) and the PNG is encoded by hand
(zlib + CRC32), using only the Node standard library.

Run: `node main.ts` — writes `entry.png` to `$MAKEFUN_OUTPUT_DIR` (or `./output`).
