# contact sheet: python3 scripts/sheet.py out.png img1 img2 ... (scaled to 300px wide each, 5 per row)
import sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
imgs = [Image.open(f).convert('RGB') for f in files]
w = 300
scaled = [im.resize((w, int(im.height * w / im.width))) for im in imgs]
cols = min(5, len(scaled)); rows = (len(scaled) + cols - 1) // cols
h = max(s.height for s in scaled)
sheet = Image.new('RGB', (cols * (w + 8), rows * (h + 24)), (30, 30, 30))
d = ImageDraw.Draw(sheet)
for i, (s, f) in enumerate(zip(scaled, files)):
    x, y = (i % cols) * (w + 8), (i // cols) * (h + 24)
    sheet.paste(s, (x, y + 20)); d.text((x + 4, y + 4), f.split('/')[-1][:40], fill=(255, 255, 0))
sheet.save(out)
