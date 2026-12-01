"""เตรียมไฟล์สำหรับ GitHub Pages: คัดลอกเฉพาะไฟล์ที่เว็บต้องใช้ + สร้าง robots.txt / sitemap.xml

ใช้ URL จริงของ repo อัตโนมัติ (ไม่ต้องแก้ชื่อบัญชีด้วยมือ):
  https://<owner>.github.io/<repo>/        (repo ปกติ)
  https://<owner>.github.io/               (repo ชื่อ <owner>.github.io)
"""

import json
import os
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"

PAGES = ["index.html", "works.html", "work.html", "about.html", "contact.html", "404.html"]
EXTRA = ["favicon.svg", ".nojekyll"]
DIRS = ["assets"]
FILES_IN_DATA = ["site.json"]  # โลโก้/ไอคอนที่ตั้งไว้ในหลังบ้าน (ไม่มีข้อมูลลูกค้า)


def base_url():
    owner = os.environ.get("GITHUB_REPOSITORY_OWNER", "").strip()
    repo = (os.environ.get("GITHUB_REPOSITORY") or "").split("/")[-1]
    if not owner:
        raise SystemExit("ไม่พบ GITHUB_REPOSITORY_OWNER — สคริปต์นี้ออกแบบให้รันบน GitHub Actions")
    owner = owner.lower()  # GitHub Pages ใช้ host ตัวพิมพ์เล็ก
    repo = repo.lower()
    if repo == owner + ".github.io":
        return "https://%s.github.io/" % owner
    return "https://%s.github.io/%s/" % (owner, repo)


def read_content():
    path = ROOT / "data" / "content.json"
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception as err:  # noqa: BLE001
        raise SystemExit("อ่าน data/content.json ไม่ได้: %s" % err)


def write_public_data():
    """สร้าง content.js / text.js ของเว็บจาก JSON ที่แก้ผ่านหลังบ้านหรือ Pages CMS"""
    js_dir = OUT / "assets" / "js"
    if not js_dir.is_dir():
        return

    content_path = ROOT / "data" / "content.json"
    if content_path.exists():
        content = read_content()
        payload = {k: content[k] for k in ("rev", "updatedAt", "categories", "works") if k in content}
        js = (
            "/* สร้างอัตโนมัติจาก data/content.json — แก้ที่ระบบหลังบ้านหรือ Pages CMS */\n"
            "window.BAANELLE_CONTENT = %s;\n"
            % json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        )
        (js_dir / "content.js").write_text(js, encoding="utf-8")

    text_js = js_dir / "text.js"
    pages_path = ROOT / "data" / "pages.json"
    if pages_path.exists() and text_js.is_file():
        overrides = {}
        try:
            pages = json.loads(pages_path.read_text(encoding="utf-8-sig"))
            for key, value in (pages.get("t") or {}).items():
                if isinstance(value, str) and value.strip():
                    overrides[key] = value
        except Exception as err:  # noqa: BLE001
            raise SystemExit("อ่าน data/pages.json ไม่ได้: %s" % err)
        if overrides:
            text_js.write_text(
                text_js.read_text(encoding="utf-8")
                + "\n/* ข้อความที่แก้จากหลังบ้าน / Pages CMS */\nwindow.BAANELLE_TEXT.overrides = %s;\n"
                % json.dumps(overrides, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    for name in PAGES + EXTRA:
        src = ROOT / name
        if src.exists():
            shutil.copy2(src, OUT / name)

    for name in DIRS:
        src = ROOT / name
        if src.is_dir():
            shutil.copytree(src, OUT / name, dirs_exist_ok=True)

    # คัดลอก data/site.json ไปด้วย เพื่อให้เว็บบน Pages ใช้โลโก้เดียวกันกับหลังบ้าน
    for name in FILES_IN_DATA:
        src = ROOT / "data" / name
        if src.exists():
            (OUT / "data").mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, OUT / "data" / name)

    write_public_data()

    base = base_url()
    content = read_content()
    works = content.get("works") or []
    lastmod = str(content.get("updatedAt") or "")[:10]

    urls = [base, base + "works.html", base + "about.html", base + "contact.html"]
    urls += [base + "work.html?slug=" + str(w.get("slug", "")) for w in works if w.get("slug")]

    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url in urls:
        lines.append("  <url>")
        lines.append("    <loc>%s</loc>" % url.replace("&", "&amp;"))
        if lastmod:
            lines.append("    <lastmod>%s</lastmod>" % lastmod)
        lines.append("  </url>")
    lines.append("</urlset>")
    (OUT / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")

    robots = "\n".join([
        "User-agent: *",
        "Allow: /",
        "",
        "Sitemap: %ssitemap.xml" % base,
        "",
    ])
    (OUT / "robots.txt").write_text(robots, encoding="utf-8")

    print("base url :", base)
    print("sitemap  :", len(urls), "urls")
    print("files    :", sum(1 for _ in OUT.rglob("*") if _.is_file()))


if __name__ == "__main__":
    main()
