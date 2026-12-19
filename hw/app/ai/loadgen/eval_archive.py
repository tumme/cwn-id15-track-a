"""Safe, shared unpacking for the hidden-evaluation archive.

The Modal pipeline uses this in the GPU container. The local C1 driver uses
the same routine in a temporary directory to select the ten images it uploads
through the local web.
"""

from pathlib import Path, PurePosixPath
import zipfile


def safe_extract_hidden(zip_path: Path, destination: Path) -> tuple[Path, Path, Path | None]:
    """Extract a manifest-backed evaluation set while rejecting path traversal."""
    destination.mkdir(parents=True, exist_ok=True)
    root = destination.resolve()
    with zipfile.ZipFile(zip_path) as archive:
        for member in archive.infolist():
            target = (destination / PurePosixPath(member.filename)).resolve()
            if target != root and root not in target.parents:
                raise RuntimeError("hidden-eval archive contains an unsafe path")
        archive.extractall(destination)
    manifests = list(destination.rglob("manifest.csv"))
    if len(manifests) != 1:
        raise RuntimeError("hidden-eval archive must contain exactly one manifest.csv")
    manifest = manifests[0]
    order_files = [
        path for path in manifest.parent.rglob("*")
        if path.is_file() and path.name.casefold() in {"order", "order.csv", "order.txt"}
    ]
    if len(order_files) > 1:
        raise RuntimeError("hidden-eval archive has ambiguous ORDER files")
    image_dir = manifest.parent / "images" if (manifest.parent / "images").is_dir() else manifest.parent
    return image_dir, manifest, order_files[0] if order_files else None
