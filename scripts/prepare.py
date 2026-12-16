"""Download approved SmugMug photos, find faces, resize, convert to AVIF.

Writes out/<key>.avif plus out/manifest.json. Each entry records the face
focal point ("focus", as a CSS object-position value) so the site keeps faces
in frame at every screen width, and a phone/desktop crop preview in out/preview/.
"""
import json, os, sys, io, urllib.request
import numpy as np, cv2
from PIL import Image, ImageOps, ImageDraw
import pillow_avif  # noqa: registers AVIF

SIZES = ["O", "X5", "X4", "X3", "X2", "XL", "L"]
MODEL = "face_detection_yunet_2023mar.onnx"
UA = {"User-Agent": "ccc-site-photos/1.0"}

def fetch(url):
    cur = next(s for s in SIZES if f"/{s}/" in url)
    for s in SIZES:
        u = url.replace(f"/{cur}/", f"/{s}/").replace(f"-{cur}.jpg", "" if s == "O" else f"-{s}.jpg")
        if s == "O":
            u = u.rsplit("/", 1)[0] + "/" + url.rsplit("/", 1)[1].replace(f"-{cur}.jpg", ".jpg")
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
                return r.read(), s
        except Exception:
            continue
    raise RuntimeError("could not download " + url)

def faces(img):
    a = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
    h, w = a.shape[:2]
    scale = 1280 / max(w, h)
    small = cv2.resize(a, (round(w * scale), round(h * scale)))
    det = cv2.FaceDetectorYN.create(MODEL, "", (small.shape[1], small.shape[0]), 0.7, 0.3, 5000)
    _, f = det.detect(small)
    out = []
    for r in (f if f is not None else []):
        x, y, fw, fh = (r[:4] / scale).tolist()
        if fw >= w * 0.04:  # ignore small background faces so they do not pull the crop
            out.append((x, y, fw, fh, float(r[-1])))
    return out

def focus(fs, w, h):
    if not fs:
        return 0.5, 0.4
    wt = sum(f[2] * f[3] for f in fs)
    cx = sum((f[0] + f[2] / 2) * f[2] * f[3] for f in fs) / wt
    cy = sum((f[1] + f[3] / 2) * f[2] * f[3] for f in fs) / wt
    return min(max(cx / w, 0), 1), min(max(cy / h, 0), 1)

def crop_box(w, h, ratio, fx, fy):
    """Mimic CSS object-fit: cover + object-position fx% fy% for a box of `ratio` (w/h)."""
    if w / h > ratio:
        cw, ch = h * ratio, h
    else:
        cw, ch = w, w / ratio
    return (w - cw) * fx, (h - ch) * fy, cw, ch

def main():
    spots = json.load(open("launch.json"))
    os.makedirs("out/preview", exist_ok=True)
    man = {}
    for s in spots:
        if s.get("keep"):
            continue
        k = s["key"]
        raw, size = fetch(s["smugmug"])
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        fs = faces(img)
        w, h = img.size
        fx, fy = focus(fs, w, h)
        if s.get("focus"):  # a person set the main subject by hand
            fx, fy = (float(v.rstrip("%")) / 100 for v in s["focus"].split())
        src = img
        if h > w:  # portrait: trim to 4:5 around the faces, cap width to save bandwidth
            x, y, cw, ch = crop_box(w, h, 4 / 5, fx, fy)
            src = img.crop((round(x), round(y), round(x + cw), round(y + ch)))
            fx, fy = (fx * w - x) / cw, (fy * h - y) / ch
            fs = [(f[0] - x, f[1] - y, f[2], f[3], f[4]) for f in fs]
            img, w, h = src, src.width, src.height
            tw = min(round(s["width"] * 0.7), w)
        else:
            tw = min(s["width"], w)
        out = img.resize((tw, round(h * tw / w)), Image.LANCZOS)
        buf = io.BytesIO()
        out.save(buf, "AVIF", quality=62, speed=4)  # no exif passed = metadata stripped
        open(f"out/{k}.avif", "wb").write(buf.getvalue())
        # preview: desktop 16:9 and phone 9:16 crops with face boxes
        pv = img.copy(); pv.thumbnail((900, 900)); sc = pv.width / w
        d = ImageDraw.Draw(pv)
        for x, y, fw, fh, _ in fs:
            d.rectangle([x * sc, y * sc, (x + fw) * sc, (y + fh) * sc], outline=(255, 220, 0), width=3)
        for ratio, col in ((16 / 9, (0, 200, 255)), (9 / 16, (255, 60, 120))):
            x, y, cw, ch = crop_box(pv.width, pv.height, ratio, fx, fy)
            d.rectangle([x, y, x + cw, y + ch], outline=col, width=4)
        pv.save(f"out/preview/{k}.jpg", quality=80)
        man[k] = {"file": f"out/{k}.avif", "width": out.width, "height": out.height,
                  "bytes": len(buf.getvalue()), "source_size": size, "faces": len(fs),
                  "focus": f"{round(fx*100)}% {round(fy*100)}%"}
        print(k, man[k], flush=True)
    json.dump(man, open("out/manifest.json", "w"), indent=1)

if __name__ == "__main__":
    main()
