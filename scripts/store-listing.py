"""
Builds the Google Play store images in `store-listing/`.

    python scripts/store-listing.py

Makes, for each language (en, hi, bn):
  - screenshots/<lang>/0N-<screen>.png   1080x1920 phone screenshots
  - feature-graphic-<lang>.png           1024x500 feature graphic
and copies the 512x512 app icon to icon-512.png.

WHY A BROWSER DRAWS THEM. Hindi and Bengali need proper text shaping (joined
letters, vowel signs), which this machine's Pillow cannot do. Each image is laid
out as HTML and photographed by headless Chrome/Edge, which shapes every script
correctly with the system font Nirmala UI.

WHY NOT THE RAW SCREENSHOTS. `public/landing/screens/` are 780x1688. Play
refuses a screenshot whose long side is more than twice its short side, and
1688/780 = 2.16. Here each one sits, whole, on a 9:16 canvas with a caption.

The captions are the landing page's own feature titles and leads from
`lib/marketing-copy.ts`, so the store says what the website says. If that copy
changes, change CAPTIONS below to match.

Every source picture is of the demo shop (Annapurna Bhandar, made-up
customers), never a real shop.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "landing" / "screens"
OUT = ROOT / "store-listing"
LOCKUP = ROOT / "public" / "brand" / "halkhata-lockup.png"
ICON = ROOT / "public" / "brand" / "halkhata-logo-512.png"

BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

LANGS = ["en", "hi", "bn"]

# (source screen, {lang: (title, subtitle)}) in the order Play shows them.
# Text from lib/marketing-copy.ts FEATURES[*].title / .lead.
CAPTIONS: list[tuple[str, dict[str, tuple[str, str]]]] = [
    ("storefront", {
        "en": ("Your own online store, opened with a QR code",
               "Customers scan your QR code and order in their own language. No app, no sign-up."),
        "hi": ("QR कोड से खुलने वाली आपकी अपनी ऑनलाइन दुकान",
               "ग्राहक QR कोड स्कैन करके अपनी भाषा में ऑर्डर देते हैं। न ऐप, न साइन-अप।"),
        "bn": ("QR কোডে খোলে আপনার নিজের অনলাইন দোকান",
               "গ্রাহক QR কোড স্ক্যান করে নিজের ভাষায় অর্ডার দেন। অ্যাপ বা সাইন-আপ লাগে না।"),
    }),
    ("billing", {
        "en": ("Fast counter billing, with bills on WhatsApp",
               "Record walk-in sales in a few taps: cash, UPI or credit."),
        "hi": ("काउंटर पर तेज़ बिलिंग, और बिल व्हाट्सएप पर",
               "दुकान पर आए ग्राहक की बिक्री कुछ टैप में दर्ज कीजिए — नकद, UPI या उधार।"),
        "bn": ("কাউন্টারে দ্রুত বিল, আর বিল হোয়াটসঅ্যাপে",
               "দোকানে আসা গ্রাহকের বিক্রি কয়েক ট্যাপে তুলুন — নগদ, UPI বা বাকি।"),
    }),
    ("khata", {
        "en": ("A digital khata for customer credit",
               "Every customer’s udhaar, always added up. Send reminders on WhatsApp."),
        "hi": ("ग्राहकों के उधार के लिए डिजिटल खाता",
               "हर ग्राहक का उधार — हमेशा जुड़ा हुआ। याद व्हाट्सएप पर भेजिए।"),
        "bn": ("গ্রাহকের বাকির জন্য ডিজিটাল খাতা",
               "প্রত্যেক গ্রাহকের বাকি — সবসময় যোগ করা। তাগাদা পাঠান হোয়াটসঅ্যাপে।"),
    }),
    ("reports", {
        "en": ("Know exactly what came in, every day",
               "Today’s and this month’s sales, split into cash, UPI and credit."),
        "hi": ("हर दिन ठीक कितना आया, साफ़ जानिए",
               "आज की और इस महीने की बिक्री — नकद, UPI और उधार में बँटी हुई।"),
        "bn": ("রোজ ঠিক কত এল, পরিষ্কার জানুন",
               "আজকের আর এই মাসের বিক্রি — নগদ, UPI আর বাকিতে ভাগ করা।"),
    }),
    ("products", {
        "en": ("Add products in seconds, without typing",
               "Speak, type or photograph a packet. Names in English, Bengali and Hindi."),
        "hi": ("बिना टाइप किए कुछ ही सेकंड में सामान जोड़ें",
               "बोलिए, लिखिए या पैकेट की फ़ोटो लीजिए। नाम अंग्रेज़ी, बांग्ला और हिंदी में।"),
        "bn": ("টাইপ না করেই কয়েক সেকেন্ডে জিনিস যোগ করুন",
               "মুখে বলুন, লিখুন বা প্যাকেটের ছবি তুলুন। নাম ইংরেজি, বাংলা আর হিন্দিতে।"),
    }),
]

FEATURE_TAGLINE = {
    "en": ("Orders, billing and khata for your shop",
           "QR ordering · Counter billing · Digital khata · Stock"),
    "hi": ("आपकी दुकान के लिए ऑर्डर, बिल और खाता",
           "QR ऑर्डर · काउंटर बिलिंग · डिजिटल खाता · स्टॉक"),
    "bn": ("আপনার দোকানের জন্য অর্ডার, বিল আর খাতা",
           "QR অর্ডার · কাউন্টারে বিল · ডিজিটাল খাতা · স্টক"),
}

FONT = "'Segoe UI', 'Nirmala UI', sans-serif"


def browser() -> str:
    for b in BROWSERS:
        if Path(b).exists():
            return b
    sys.exit("No Chrome or Edge found.")


def shoot(html: str, out: Path, w: int, h: int, work: Path) -> None:
    page = work / (out.stem + ".html")
    page.write_text(html, encoding="utf-8")
    raw = work / (out.stem + ".raw.png")
    subprocess.run([
        browser(), "--headless=new", "--disable-gpu", "--hide-scrollbars",
        "--force-device-scale-factor=1", f"--window-size={w},{h}",
        f"--screenshot={raw}", "--default-background-color=00000000",
        page.as_uri(),
    ], check=True, capture_output=True)
    # Play wants no transparency in screenshots or the feature graphic.
    img = Image.open(raw).convert("RGB")
    if img.size != (w, h):
        img = img.crop((0, 0, w, h))
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)


def screenshot_html(shot: Path, title: str, sub: str, lang: str) -> str:
    return f"""<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><style>
html,body{{margin:0;width:1080px;height:1920px;overflow:hidden}}
body{{font-family:{FONT};color:#fff;
  background:radial-gradient(circle at 85% 8%, #17a155 0, transparent 45%),
             linear-gradient(170deg,#047a3c 0%,#045c2d 60%,#033d1e 100%);}}
.cap{{position:absolute;top:96px;left:80px;right:80px;text-align:center}}
h1{{margin:0;font-size:68px;line-height:1.22;font-weight:700;letter-spacing:-.5px}}
p{{margin:28px 0 0;font-size:36px;line-height:1.4;color:#d6f0e2}}
.phone{{position:absolute;left:50%;bottom:70px;transform:translateX(-50%);
  height:1340px;border-radius:56px;padding:18px;background:#0b0f0d;
  box-shadow:0 40px 90px rgba(0,0,0,.45), 0 0 0 3px rgba(255,255,255,.08)}}
.phone img{{display:block;height:100%;border-radius:40px}}
</style></head><body>
<div class="cap"><h1>{title}</h1><p>{sub}</p></div>
<div class="phone"><img src="{shot.as_uri()}"></div>
</body></html>"""


def feature_html(lang: str) -> str:
    head, sub = FEATURE_TAGLINE[lang]
    return f"""<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><style>
html,body{{margin:0;width:1024px;height:500px;overflow:hidden}}
body{{font-family:{FONT};background:linear-gradient(160deg,#ffffff 0%,#eefaf3 55%,#d6f0e2 100%);
  display:flex;flex-direction:column;align-items:center;justify-content:center}}
img{{width:640px;display:block}}
h1{{margin:34px 0 0;font-size:44px;font-weight:700;color:#046b35;text-align:center}}
p{{margin:14px 0 0;font-size:26px;color:#045c2d;opacity:.8}}
.bar{{position:absolute;left:0;right:0;bottom:0;height:14px;background:#058742}}
</style></head><body>
<img src="{LOCKUP.as_uri()}"><h1>{head}</h1><p>{sub}</p><div class="bar"></div>
</body></html>"""


def main() -> None:
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for lang in LANGS:
            for n, (screen, caps) in enumerate(CAPTIONS, start=1):
                title, sub = caps[lang]
                out = OUT / "screenshots" / lang / f"0{n}-{screen}.png"
                shoot(screenshot_html(SRC / lang / f"{screen}.png", title, sub, lang),
                      out, 1080, 1920, work)
                print("wrote", out.relative_to(ROOT))
            out = OUT / f"feature-graphic-{lang}.png"
            shoot(feature_html(lang), out, 1024, 500, work)
            print("wrote", out.relative_to(ROOT))
    shutil.copyfile(ICON, OUT / "icon-512.png")
    print("wrote", (OUT / "icon-512.png").relative_to(ROOT))


if __name__ == "__main__":
    main()
