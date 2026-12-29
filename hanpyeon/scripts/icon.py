from playwright.sync_api import sync_playwright
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="display:block"><rect width="100" height="100" fill="#7350f2"/><g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M27 31h46M27 43h30"/><path d="M27 60h46M27 72h30" opacity=".55"/></g></svg>'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for s in (180,192,512):
        g=b.new_page(viewport=dict(width=s,height=s)); g.set_content(f"<body style='margin:0'>{svg}"); g.screenshot(path=f"public/icon-{s}.png")
