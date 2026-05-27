from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
PIECES_DIR = ROOT / "public" / "pieces"
PIECE_TYPES = ("p", "n", "b", "r", "q", "k")
CANVAS_SIZE = 512
SIDE_PADDING = 38
BOTTOM_PADDING = 28


@dataclass(frozen=True)
class ExtractedPiece:
    color: str
    kind: str
    image: Image.Image
    bbox: tuple[int, int, int, int]


def is_background(pixel: tuple[int, int, int]) -> bool:
    r, g, b = pixel
    brightness = (r + g + b) / 3
    saturation = max(pixel) - min(pixel)

    return brightness >= 238 and saturation <= 18


def flood_background_mask(image: Image.Image) -> Image.Image:
    rgb = image.convert("RGB")
    width, height = rgb.size
    pixels = rgb.load()
    visited = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()

    def add(x: int, y: int) -> None:
      index = y * width + x
      if visited[index] == 0 and is_background(pixels[x, y]):
          visited[index] = 1
          queue.append((x, y))

    for x in range(width):
        add(x, 0)
        add(x, height - 1)

    for y in range(height):
        add(0, y)
        add(width - 1, y)

    while queue:
        x, y = queue.popleft()
        if x > 0:
            add(x - 1, y)
        if x < width - 1:
            add(x + 1, y)
        if y > 0:
            add(x, y - 1)
        if y < height - 1:
            add(x, y + 1)

    subject = Image.new("L", (width, height), 0)
    subject_pixels = subject.load()

    for y in range(height):
        row_offset = y * width
        for x in range(width):
            if visited[row_offset + x] == 0:
                subject_pixels[x, y] = 255

    return subject.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.35))


def extract_half(source: Image.Image, kind: str, color: str) -> ExtractedPiece:
    width, height = source.size
    half_width = width // 2
    box = (0, 0, half_width, height) if color == "w" else (half_width, 0, width, height)
    half = source.crop(box)
    mask = flood_background_mask(half)
    bbox = mask.point(lambda value: 255 if value > 28 else 0).getbbox()

    if bbox is None:
        raise RuntimeError(f"No subject found for {color}{kind}")

    left = max(0, bbox[0] - SIDE_PADDING)
    top = max(0, bbox[1] - SIDE_PADDING)
    right = min(half.size[0], bbox[2] + SIDE_PADDING)
    bottom = min(half.size[1], bbox[3] + SIDE_PADDING)
    padded_bbox = (left, top, right, bottom)

    rgba = half.convert("RGBA")
    rgba.putalpha(mask)

    return ExtractedPiece(color=color, kind=kind, image=rgba.crop(padded_bbox), bbox=bbox)


def normalize_pieces(pieces: list[ExtractedPiece]) -> None:
    max_width = max(piece.image.size[0] for piece in pieces)
    max_height = max(piece.image.size[1] for piece in pieces)
    usable_width = CANVAS_SIZE - SIDE_PADDING * 2
    usable_height = CANVAS_SIZE - BOTTOM_PADDING - SIDE_PADDING
    scale = min(usable_width / max_width, usable_height / max_height)

    for piece in pieces:
        width, height = piece.image.size
        resized = piece.image.resize(
            (round(width * scale), round(height * scale)),
            Image.Resampling.LANCZOS,
        )
        canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (255, 255, 255, 0))
        x = (CANVAS_SIZE - resized.size[0]) // 2
        y = CANVAS_SIZE - BOTTOM_PADDING - resized.size[1]
        canvas.alpha_composite(resized, (x, max(SIDE_PADDING // 2, y)))
        canvas.save(PIECES_DIR / f"{piece.color}{piece.kind}.png", optimize=True)


def main() -> None:
    extracted: list[ExtractedPiece] = []

    for kind in PIECE_TYPES:
        source_path = PIECES_DIR / f"{kind}.png"
        if not source_path.exists():
            raise FileNotFoundError(source_path)

        source = Image.open(source_path).convert("RGB")
        extracted.append(extract_half(source, kind, "w"))
        extracted.append(extract_half(source, kind, "b"))

    normalize_pieces(extracted)

    for piece in extracted:
        print(f"created {piece.color}{piece.kind}.png from {piece.kind}.png")


if __name__ == "__main__":
    main()
