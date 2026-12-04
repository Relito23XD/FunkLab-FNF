# Friday Night Funkin’ artwork

The character and note PNG previews in this directory are crops of the original game atlases already bundled in the Character Editor and NoteSkin Editor supplied in this repository. They were not AI-generated or drawn for FunkLab.

- Characters: Boyfriend, Girlfriend, Daddy Dearest, Pico.
- Notes: the four directional receptor sprites.
- HUD: `icon-bf.png` and `icon-dad.png` are the original two-frame health-icon strips extracted unchanged from the same bundled Character Editor assets; the HUD preview uses the normal frame.
- Original game: Friday Night Funkin’, The Funkin’ Crew and its artists, including PhantomArcade and evilsk8r.
- Upstream game: https://github.com/FunkinCrew/Funkin
- Bundled resource provenance: P-Slice, https://github.com/Psych-Slice/P-Slice

Artwork remains the property of its respective creators. Its inclusion does not imply that the artwork is covered by FunkLab's code license or that FunkLab is an official game project. Consult the upstream projects for applicable artwork licensing and redistribution terms. Engine and resource license notices embedded in the supplied editors are preserved in the native editor data.

## Stages home card

`stages-preview.png` is the image supplied by the user as `fnf-daddy-dearest-stage-background.png`, included unchanged for the Stages information card. The upload did not include an author or license statement; no additional license is asserted here. It replaces the previous character composition only in the home card.

`hud-preview.svg` is an original FunkLab interface illustration composed with the same local FNF receptor and health-icon artwork. `src/hud/preview-assets.js` embeds those PNGs unchanged as data URLs solely to keep Canvas/WebGL origin-clean when opened via file://; it introduces no new artwork license.
