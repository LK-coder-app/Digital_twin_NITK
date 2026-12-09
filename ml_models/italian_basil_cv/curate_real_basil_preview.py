"""
Real Italian Basil (Ocimum basilicum) Curated Image Fetcher (Preview Only — No Synthetic Images)
================================================================================================
Searches Wikimedia Commons & iNaturalist for:
1. Hydroponic & clean single-plant Italian Basil across growth stages (sapling -> mature)
2. REAL Basil Downy Mildew / Yellowing (Peronospora belbahrii)
3. REAL Basil Black/Brown Leaf Spots (Pseudomonas / Cercospora / Colletotrichum)
4. REAL Basil Wilting / Dying (Fusarium oxysporum f. sp. basilici)

NO artificial/synthetic disease marks are generated.
Saves preview images into preview_curated/ + generates an HTML visual gallery for user approval.
"""

import os
import json
import urllib.request
import urllib.parse
from pathlib import Path
import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
PREVIEW_DIR = BASE_DIR / "preview_curated"

CATEGORIES = {
    "1_hydroponic_sapling_to_mature": {
        "wikimedia": [
            "hydroponic basil",
            "basil seedling",
            "Ocimum basilicum seedling",
            "Ocimum basilicum plant",
            "sweet basil pot",
        ],
        "inaturalist_taxa": ["Ocimum basilicum"],
    },
    "2_real_yellow_leaf_mildew": {
        "wikimedia": [
            "Peronospora belbahrii",
            "basil downy mildew",
            "Ocimum basilicum chlorosis",
        ],
        "inaturalist_taxa": ["Peronospora belbahrii"],
    },
    "3_real_black_spots": {
        "wikimedia": [
            "basil leaf spot",
            "Cercospora ocimicola",
            "Pseudomonas cichorii basil",
        ],
        "inaturalist_taxa": [],
    },
    "4_real_dying_wilt": {
        "wikimedia": [
            "Fusarium oxysporum basilici",
            "basil wilt",
            "wilted basil",
        ],
        "inaturalist_taxa": [],
    },
}


def fetch_wikimedia(query: str, limit: int = 12) -> list[tuple[str, str]]:
    q = urllib.parse.quote(query)
    url = (
        f"https://commons.wikimedia.org/w/api.php?action=query&generator=search"
        f"&gsrsearch={q}&gsrnamespace=6&gsrlimit={limit}&prop=imageinfo&iiprop=url|mime&format=json"
    )
    out = []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BioCircaRealCurator/1.0"})
        with urllib.request.urlopen(req, timeout=12) as r:
            data = json.loads(r.read().decode("utf-8"))
            for p in data.get("query", {}).get("pages", {}).values():
                info = (p.get("imageinfo") or [{}])[0]
                mime = info.get("mime", "")
                u = info.get("url", "")
                if ("jpeg" in mime or "png" in mime) and u:
                    out.append((query, u))
    except Exception as e:
        print(f"[WARN] Wikimedia '{query}': {e}")
    return out


def fetch_inaturalist(taxon: str, per_page: int = 15) -> list[tuple[str, str]]:
    t = urllib.parse.quote(taxon)
    url = f"https://api.inaturalist.org/v1/observations?taxon_name={t}&quality_grade=research&photos=true&per_page={per_page}"
    out = []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BioCircaRealCurator/1.0"})
        with urllib.request.urlopen(req, timeout=12) as r:
            data = json.loads(r.read().decode("utf-8"))
            for obs in data.get("results", []):
                for ph in obs.get("photos", [])[:1]:
                    u = ph.get("url", "").replace("square.", "medium.")
                    if u:
                        out.append((taxon, u))
    except Exception as e:
        print(f"[WARN] iNaturalist '{taxon}': {e}")
    return out


def download_and_check(url: str) -> np.ndarray | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BioCircaRealCurator/1.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            arr = np.frombuffer(r.read(), dtype=np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if img is None:
                return None
            h, w = img.shape[:2]
            if w < 224 or h < 224:
                return None
            blur = float(cv2.Laplacian(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())
            if blur < 35.0:
                return None
            return img
    except Exception:
        return None


def main():
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    summary = {}
    html_cards = []

    for cat, cfg in CATEGORIES.items():
        cat_dir = PREVIEW_DIR / cat
        cat_dir.mkdir(parents=True, exist_ok=True)
        candidates = []
        for q in cfg["wikimedia"]:
            candidates.extend(fetch_wikimedia(q, limit=10))
        for t in cfg["inaturalist_taxa"]:
            candidates.extend(fetch_inaturalist(t, per_page=12))

        seen_urls = set()
        saved = []
        for idx, (src_q, u) in enumerate(candidates):
            if u in seen_urls:
                continue
            seen_urls.add(u)
            img = download_and_check(u)
            if img is not None:
                fname = f"{cat}_{len(saved)+1:02d}.jpg"
                fpath = cat_dir / fname
                cv2.imwrite(str(fpath), img)
                saved.append({"file": fname, "query": src_q, "url": u, "shape": list(img.shape[:2])})
                html_cards.append(
                    f'<div class="card"><img src="{cat}/{fname}"/><div class="meta"><b>{cat}</b><br/>{fname} ({src_q})</div></div>'
                )
                if len(saved) >= 12:
                    break
        summary[cat] = len(saved)
        print(f"[CURATED] {cat}: {len(saved)} real images saved")

    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Real Italian Basil Preview Gallery</title>
<style>
body {{ font-family: sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }}
.grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }}
.card {{ background: #1e293b; border-radius: 10px; overflow: hidden; border: 1px solid #334155; }}
.card img {{ width: 100%; height: 200px; object-fit: cover; display: block; }}
.meta {{ padding: 10px; font-size: 12px; }}
</style></head><body>
<h1>Real Italian Basil (Ocimum basilicum) Curated Dataset Preview</h1>
<p>Summary: {json.dumps(summary)}</p>
<div class="grid">{''.join(html_cards)}</div>
</body></html>"""
    (PREVIEW_DIR / "preview_gallery.html").write_text(html, encoding="utf-8")
    (PREVIEW_DIR / "manifest.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("[DONE] Preview gallery written to:", PREVIEW_DIR / "preview_gallery.html")


if __name__ == "__main__":
    main()
