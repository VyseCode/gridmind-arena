# Office character models

Lumi and Nori are volumetric, skinned Blender characters. Hair locks, horns or ears, clothing, ornaments, hands and boots are modeled in 3D. The curved face meshes use a color texture prepared from the supplied artwork. Their unseen sides and backs are interpretations of the reference.

The editable scenes are in `models/lumi.blend` and `models/nori.blend`. The GLB exports used by the office are in `public/office-models`. Each model includes Idle, Walk, Run, Type and Play animation clips.

From the repository root, run the following to rebuild the models with Blender 5.

```bash
blender -b --python-exit-code 1 -P scripts/blender/detailed_characters.py
```

The face maps are already included. To regenerate them from the source sheet, install Pillow and run `python scripts/blender/prepare_face_textures.py`.

To render front, side and back previews, run `blender -b --python-exit-code 1 -P scripts/blender/render_detailed.py`. The results go to `scripts/blender/previews`.

## Earlier experiments

The `characters.py` generator and the `lumi.glb` / `nori.glb` exports are earlier volumetric prototypes. The pose and reference PNGs in `public/office-models` are retained with the earlier exports for reference. The office uses the `*-detailed.glb` models.

## Lumi idle sculpt

`models/lumi-idle-sculpt.blend` and `public/office-models/lumi-idle-sculpt.glb` contain the standalone articulated interpretation of `lumi-idle.glb`. The original remains unchanged. The new model uses individual volumetric components, an embedded reference-painted atlas, and an inferred rear hairstyle and dress. The office uses `lumi-idle-sculpt.glb` for Lumi and `nori-detailed.glb` for Nori.

To rebuild from the repository root with Blender 5, make NumPy, SciPy and Pillow available to Blender's Python and run `blender -b --python-exit-code 1 -P scripts/blender/sculpt_lumi.py`. Render the exported GLB with `blender -b --python-exit-code 1 -P scripts/blender/render_lumi_sculpt.py`. Front, side and back renders are in `previews/lumi-sculpt-*.png`.
