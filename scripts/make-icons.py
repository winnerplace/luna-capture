import math
import struct
import zlib
from pathlib import Path

GOLD = (0xFF, 0xC2, 0x3A)
INK = (0x00, 0x00, 0x00)
SUPERSAMPLE = 4

ICONS = {
    16: {"body": (2, 2, 96, 96, 20), "eyes": ((33, 39), (33, 61), (67, 39), (67, 61)), "eye_width": 15},
    32: {"body": (4, 4, 92, 92, 22), "eyes": ((36, 42), (36, 58), (64, 42), (64, 58)), "eye_width": 10},
    48: {"body": (4, 4, 92, 92, 22), "eyes": ((38, 43), (38, 57), (62, 43), (62, 57)), "eye_width": 7.5},
    128: {"body": (8, 8, 84, 84, 22), "eyes": ((39, 44), (39, 56), (61, 44), (61, 56)), "eye_width": 5.5},
}


def inside_rounded_rect(px, py, x, y, w, h, r):
    cx = min(max(px, x + r), x + w - r)
    cy = min(max(py, y + r), y + h - r)
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r and x <= px <= x + w and y <= py <= y + h


def distance_to_segment(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def render(size, spec):
    x, y, w, h, r = spec["body"]
    (a1, b1, a2, b2) = spec["eyes"]
    eyes = ((a1, b1), (a2, b2))
    half = spec["eye_width"] / 2
    rows = []
    samples = SUPERSAMPLE * SUPERSAMPLE
    for row in range(size):
        line = bytearray([0])
        for col in range(size):
            gold = ink = 0
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    ux = (col + (sx + 0.5) / SUPERSAMPLE) * 100 / size
                    uy = (row + (sy + 0.5) / SUPERSAMPLE) * 100 / size
                    if not inside_rounded_rect(ux, uy, x, y, w, h, r):
                        continue
                    if any(distance_to_segment(ux, uy, *start, *end) <= half for start, end in eyes):
                        ink += 1
                    else:
                        gold += 1
            covered = gold + ink
            if covered == 0:
                line += bytes(4)
                continue
            color = [round((GOLD[i] * gold + INK[i] * ink) / covered) for i in range(3)]
            line += bytes(color + [round(255 * covered / samples)])
        rows.append(bytes(line))
    return b"".join(rows)


def png(size, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main():
    out_dir = Path(__file__).resolve().parent.parent / "icons"
    out_dir.mkdir(exist_ok=True)
    for size, spec in ICONS.items():
        path = out_dir / f"icon{size}.png"
        path.write_bytes(png(size, render(size, spec)))
        print(f"wrote {path.relative_to(out_dir.parent)}")


if __name__ == "__main__":
    main()
