#!/usr/bin/env python3
"""
Fetch one or two songs from the URSing dataset without downloading the whole 16.8 GB zip.

URSing (University of Rochester Multi-Modal Singing Dataset), Zenodo record 6404999,
DOI 10.5281/zenodo.6404999, licensed CC BY 4.0. Credit it wherever you show its clips.

It reads the zip's table of contents with HTTP range requests, then downloads only
the entries you ask for.

  npm run ursing:list                          # list songs and files
  npm run ursing:fetch -- --song 01              # fetch the files of songs whose path contains "01"
  npm run ursing:fetch -- --song 01 --max-mb 400 # skip any single file bigger than 400 MB
  (or call it directly: python3 / python / py -3 scripts/ursing/fetch.py ...)

Files land in scripts/ursing/clips/.  Standard library only.
"""
import argparse, os, struct, sys, urllib.request, zlib

URL = "https://zenodo.org/records/6404999/files/data.zip?download=1"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "clips")
MEDIA = (".mp4", ".mov", ".avi", ".mkv", ".wav", ".flac", ".mp3", ".m4a", ".txt", ".csv", ".json", ".mid", ".lab")


class Source:
    """Random access to a zip, over HTTP ranges or a local file (for testing)."""

    def __init__(self, where):
        self.where = where
        self.local = os.path.exists(where)
        if self.local:
            self.size = os.path.getsize(where)
        else:
            req = urllib.request.Request(where, method="HEAD", headers={"User-Agent": "breath-map-ursing-fetch"})
            with urllib.request.urlopen(req) as r:
                self.size = int(r.headers["Content-Length"])
                if "bytes" not in (r.headers.get("Accept-Ranges") or "bytes"):
                    sys.exit("Server does not support range requests.")
            self.where = r.geturl()  # follow redirects once

    def read(self, offset, length):
        if self.local:
            with open(self.where, "rb") as f:
                f.seek(offset)
                return f.read(length)
        req = urllib.request.Request(self.where, headers={"Range": f"bytes={offset}-{offset + length - 1}", "User-Agent": "breath-map-ursing-fetch"})
        with urllib.request.urlopen(req) as r:
            data = r.read()
        if len(data) != length:
            raise IOError(f"short read at {offset}: wanted {length}, got {len(data)}")
        return data

    def stream(self, offset, length, chunk=8 << 20):
        pos = offset
        end = offset + length
        while pos < end:
            n = min(chunk, end - pos)
            yield self.read(pos, n)
            pos += n


def central_directory(src):
    tail_len = min(src.size, 1 << 16)
    tail = src.read(src.size - tail_len, tail_len)
    i = tail.rfind(b"PK\x05\x06")
    if i < 0:
        sys.exit("End of central directory not found.")
    _, _, _, _, total, cd_size, cd_off, _ = struct.unpack("<IHHHHIIH", tail[i:i + 22])
    if cd_off == 0xFFFFFFFF or total == 0xFFFF or cd_size == 0xFFFFFFFF:
        j = tail.rfind(b"PK\x06\x07")  # zip64 locator
        if j < 0:
            sys.exit("zip64 locator not found.")
        _, _, eocd64_off, _ = struct.unpack("<IIQI", tail[j:j + 20])
        rec = src.read(eocd64_off, 56)
        if rec[:4] != b"PK\x06\x06":
            sys.exit("zip64 end record not found.")
        total, cd_size, cd_off = struct.unpack("<QQQ", rec[32:56])
    cd = src.read(cd_off, cd_size)
    entries, p = [], 0
    for _ in range(total):
        if cd[p:p + 4] != b"PK\x01\x02":
            break
        (method, csize, usize, nlen, xlen, clen, lho) = (
            struct.unpack("<H", cd[p + 10:p + 12])[0],
            *struct.unpack("<II", cd[p + 20:p + 28]),
            *struct.unpack("<HHH", cd[p + 28:p + 34]),
            struct.unpack("<I", cd[p + 42:p + 46])[0],
        )
        name = cd[p + 46:p + 46 + nlen].decode("utf-8", "replace")
        extra = cd[p + 46 + nlen:p + 46 + nlen + xlen]
        # zip64 extra field: values appear only for fields that are 0xFFFFFFFF, in this order.
        q = 0
        while q + 4 <= len(extra):
            hid, hlen = struct.unpack("<HH", extra[q:q + 4])
            if hid == 1:
                vals, k = extra[q + 4:q + 4 + hlen], 0
                if usize == 0xFFFFFFFF:
                    usize = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
                if csize == 0xFFFFFFFF:
                    csize = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
                if lho == 0xFFFFFFFF:
                    lho = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
            q += 4 + hlen
        entries.append({"name": name, "method": method, "csize": csize, "usize": usize, "offset": lho})
        p += 46 + nlen + xlen + clen
    return entries


def extract(src, e, dest):
    head = src.read(e["offset"], 30)
    if head[:4] != b"PK\x03\x04":
        raise IOError(f"bad local header for {e['name']}")
    nlen, xlen = struct.unpack("<HH", head[26:30])
    start = e["offset"] + 30 + nlen + xlen
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    done = 0
    with open(tmp, "wb") as f:
        if e["method"] == 0:
            for chunk in src.stream(start, e["csize"]):
                f.write(chunk); done += len(chunk); progress(e, done)
        elif e["method"] == 8:
            d = zlib.decompressobj(-15)
            for chunk in src.stream(start, e["csize"]):
                f.write(d.decompress(chunk)); done += len(chunk); progress(e, done)
            f.write(d.flush())
        else:
            raise IOError(f"unsupported compression method {e['method']} for {e['name']}")
    os.replace(tmp, dest)
    print()


def progress(e, done):
    pct = 100 * done / max(1, e["csize"])
    print(f"\r  {e['name']}  {done / 1e6:7.1f} / {e['csize'] / 1e6:.1f} MB  ({pct:4.1f}%)", end="", flush=True)


def is_mac_junk(name):
    parts = name.replace("\\", "/").split("/")
    return "__MACOSX" in parts or parts[-1].startswith("._")


def safe_dest(name):
    parts = [p for p in name.replace("\\", "/").split("/") if p not in ("", ".", "..")]
    return os.path.join(OUT, *parts)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", action="store_true", help="list files in the dataset")
    ap.add_argument("--song", action="append", default=[], help="fetch entries whose path contains this text (repeatable, max 2)")
    ap.add_argument("--max-mb", type=float, default=600, help="skip single files bigger than this (default 600)")
    ap.add_argument("--first", action="store_true", help="fetch the first song folder that has a video and a vocal/audio track")
    ap.add_argument("--source", default=URL, help="zip URL or local path (for testing)")
    a = ap.parse_args()
    if not a.list and not a.song and not a.first:
        ap.print_help(); return
    src = Source(a.source)
    print(f"Dataset zip: {src.size / 1e9:.2f} GB. Reading its table of contents…")
    # Skip folders and the macOS metadata the zip carries (__MACOSX/, ._ files): they are not media.
    entries = [e for e in central_directory(src) if not e["name"].endswith("/") and not is_mac_junk(e["name"])]
    if a.list:
        for e in entries:
            if e["name"].lower().endswith(MEDIA):
                print(f"{e['usize'] / 1e6:9.1f} MB  {e['name']}")
        print(f"\n{len(entries)} files. Fetch one song with --song <text from its path>.")
        return
    if a.first:
        groups = {}
        for e in entries:
            groups.setdefault(os.path.dirname(e["name"]), []).append(e)
        for folder, es in sorted(groups.items()):
            vids = [e for e in es if e["name"].lower().endswith((".mp4", ".mov", ".avi", ".mkv")) and e["usize"] <= a.max_mb * 1e6]
            auds = [e for e in es if e["name"].lower().endswith((".wav", ".flac")) and e["usize"] <= a.max_mb * 1e6]
            if vids and auds:
                vocal = [e for e in auds if any(k in e["name"].lower() for k in ("vocal", "voice", "solo", "sing"))] or sorted(auds, key=lambda e: e["usize"])
                print(f"Picked folder {folder}")
                for e in (min(vids, key=lambda e: e["usize"]), vocal[0]):
                    extract(src, e, safe_dest(e["name"]))
                print(f"\nDone. Files are in {OUT}. Please credit: URSing dataset (Zenodo 10.5281/zenodo.6404999), CC BY 4.0.")
                return
        sys.exit("No folder with both a video and an audio track under --max-mb. Try --list.")
    if len(a.song) > 2:
        sys.exit("Fetch at most two songs at a time.")
    picked = [e for e in entries if any(s in e["name"] for s in a.song) and e["name"].lower().endswith(MEDIA)]
    if not picked:
        sys.exit("Nothing matched. Run --list and copy part of a path.")
    for e in picked:
        if e["usize"] > a.max_mb * 1e6:
            print(f"  skip {e['name']} ({e['usize'] / 1e6:.0f} MB > --max-mb)"); continue
        dest = safe_dest(e["name"])
        if os.path.exists(dest) and os.path.getsize(dest) == e["usize"]:
            print(f"  have {e['name']}"); continue
        extract(src, e, dest)
    print(f"\nDone. Files are in {OUT}. Please credit: URSing dataset (Zenodo 10.5281/zenodo.6404999), CC BY 4.0.")


if __name__ == "__main__":
    main()
