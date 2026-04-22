import os
import re

dir_to_scan = r"d:\ImpactAIthon\Frontend\src"

# Color mappings
hex_replacements = {
    "#05080f": "#f8fafc", # background deep dark -> slate-50
    "#0a101e": "#f8fafc", # background dark -> slate-50
    "#0b1220": "#ffffff", # card dark -> white
    "#111827": "#ffffff", # card dark -> white
    "#0c1425": "#ffffff", # navbar dark -> white
    "#0f172a": "#f1f5f9", # input dark -> slate-100
    "#0f1a2e": "#f8fafc", # kpibox dark -> slate-50
    "#162236": "#e2e8f0", # border dark -> slate-200
    "#1e3050": "#cbd5e1", # border dark highlight -> slate-300
    "#b8d4e8": "#334155", # text light -> slate-700
    "#e2eef8": "#0f172a", # text lighter -> slate-900
    "#4a6a80": "#64748b", # text muted -> slate-500
    "#2a4060": "#94a3b8", # text muted dark -> slate-400
    "#00c8ff": "#0284c7", # cyan neon -> sky-600
    "#00ffb3": "#059669", # mint neon -> emerald-600
    "#ff7733": "#ea580c", # orange neon -> orange-600
}

def process_file(filepath):
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    orig_content = content
    
    # Simple hex replacements
    for dark_hex, light_hex in hex_replacements.items():
        # Case insensitive replacement for hex
        content = re.sub(re.escape(dark_hex), light_hex, content, flags=re.IGNORECASE)

    # Invert white transparency borders to black transparency borders in stylesheets and inline styles
    def replace_white_transparency(match):
        val = match.group(1)
        return f"rgba(15, 23, 42, {val})" # use slate-900 with transparency
    
    content = re.sub(r"rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*(0\.\d+)\)", replace_white_transparency, content)

    # Invert cyan transparency
    def replace_cyan_transparency(match):
        val = match.group(1)
        return f"rgba(2, 132, 199, {val})"
    
    content = re.sub(r"rgba\(\s*0\s*,\s*200\s*,\s*255\s*,\s*(0\.\d+)\)", replace_cyan_transparency, content)

    # Special handling for Dashboard.tsx map styles:
    if "Dashboard.tsx" in filepath:
        content = content.replace("background: \"rgba(11,18,32,0.85)\"", "background: \"rgba(255,255,255,0.85)\"")
        content = content.replace("background: \"rgba(15, 20, 30, 0.97)\"", "background: \"rgba(255,255,255,0.97)\"")
        content = content.replace("background: \"rgba(6,12,24,0.96)\"", "background: \"rgba(255,255,255,0.96)\"")

    # Change explicit #ffffff text colors to slate-900 ONLY where it makes sense
    # Since it's risky, we'll only do it in index.css for typical text headings
    if "index.css" in filepath:
        content = content.replace("color: #ffffff;", "color: #0f172a;")
        content = content.replace("-webkit-text-fill-color: #ffffff !important;", "-webkit-text-fill-color: #0f172a !important;")

    if content != orig_content:
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Updated {filepath}")

for root, dirs, files in os.walk(dir_to_scan):
    for f in files:
        if f.endswith(".tsx") or f.endswith(".css"):
            filepath = os.path.join(root, f)
            process_file(filepath)

print("Done.")
