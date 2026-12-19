# Test photo attribution

All images in this folder are derived from **Construction Site Safety** by Roboflow Universe Projects, <https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety>, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Copy used: Hugging Face mirror `keremberke/construction-safety-object-detection` (train and valid splits only; the Test Set is not used).

Changes: photos were cropped, letterboxed to 640 x 640 and, where one photo does not contain the required label counts, combined into 2 x 2, 3 x 3 or 4 x 4 mosaics (the same mosaic augmentation the dataset's Training Set uses). Labels were transformed with the image and recounted; each file name `p<P>_nh<NH>_nm<NM>_nv<NV>` equals the number of `person`, `no-hardhat`, `no-mask` and `no-safety vest` boxes in `labels/<name>.json`. Per-image sources and crop boxes are listed in `manifest.json`.
