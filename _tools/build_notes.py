#!/usr/bin/env python3
"""Build the notes for agrimshar.com. No dependencies, Python 3.8+.

How to add a note
  1. Create _notes/YYYY-MM-DD.md. Write plain text. Leave a blank line between paragraphs.
  2. Run:  python3 _tools/build_notes.py
  3. Commit and push everything it changed.

What it writes
  notes/YYYY-MM-DD/index.html   one page per note, at https://agrimshar.com/notes/YYYY-MM-DD/
  notes/index.html              the list of all notes, at https://agrimshar.com/notes/
  index.html                    the Notes section, between the notes:start and notes:end markers
  sitemap.xml                   the home page, the game at /mars/ and every note
  llms.txt                      the "## Notes" section

_notes and _tools start with an underscore, so GitHub Pages does not publish them.
"""
import datetime, html, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://agrimshar.com"
MONTHS = "January February March April May June July August September October November December".split()

def label(d):
    return "%s %d, %d" % (MONTHS[d.month - 1], d.day, d.year)

def load():
    notes = []
    for f in sorted((ROOT / "_notes").glob("*.md"), reverse=True):
        try:
            d = datetime.date.fromisoformat(f.stem)
        except ValueError:
            sys.exit("Skipping nothing. %s is not named YYYY-MM-DD.md, fix the name and run again." % f.name)
        paras = [" ".join(p.split()) for p in re.split(r"\n\s*\n", f.read_text(encoding="utf-8").strip()) if p.strip()]
        if not paras:
            sys.exit("%s is empty." % f.name)
        first = paras[0]
        cut = first.find(". ")
        notes.append({"date": d, "iso": d.isoformat(), "label": label(d), "paras": paras,
                      "tease": first[:cut + 1] if cut > 0 else first,
                      "url": "%s/notes/%s/" % (SITE, d.isoformat())})
    if not notes:
        sys.exit("No notes found in _notes/.")
    return notes

E = lambda s: html.escape(s, quote=False)
A = lambda s: html.escape(s, quote=True)

def home_rows(notes):
    out = []
    for n in notes:
        ps = "\n".join("          <p>%s</p>" % E(p) for p in n["paras"])
        out.append('''      <article class="note" id="note-%(iso)s">
        <h3><button class="note-head" type="button" aria-expanded="false" aria-controls="note-%(iso)s-body"><time datetime="%(iso)s">%(label)s</time><span class="note-tease">%(tease)s</span><span class="note-x" aria-hidden="true"></span></button></h3>
        <div class="note-body" id="note-%(iso)s-body"><div class="note-in">
%(ps)s
          <p class="note-link"><a href="%(url)s">Open this note on its own page</a></p>
        </div></div>
      </article>''' % {"iso": n["iso"], "label": n["label"], "tease": E(n["tease"]), "ps": ps, "url": n["url"]})
    return "\n".join(out)

PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%%LABEL%%, a note by Agrim Sharma</title>
<meta name="description" content="%%DESC%%">
<link rel="canonical" href="%%URL%%">
<meta property="og:type" content="article">
<meta property="og:title" content="%%LABEL%%, a note by Agrim Sharma">
<meta property="og:description" content="%%DESC%%">
<meta property="og:url" content="%%URL%%">
<meta property="og:image" content="https://agrimshar.com/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="article:published_time" content="%%ISO%%">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://agrimshar.com/og.png">
<meta name="theme-color" content="#0c0b0a">
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"BlogPosting","headline":"Note, %%LABEL%%","datePublished":"%%ISO%%","dateModified":"%%ISO%%","url":"%%URL%%","mainEntityOfPage":"%%URL%%","inLanguage":"en","author":{"@type":"Person","@id":"https://agrimshar.com/#person","name":"Agrim Sharma","url":"https://agrimshar.com/"},"isPartOf":{"@id":"https://agrimshar.com/#website"},"image":"https://agrimshar.com/og.png"}
</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@300..700&family=Martian+Mono:wght@300..600&display=swap" rel="stylesheet">
<style>
:root{--void:#0c0b0a;--surface:#141210;--rule:#2a2622;--border:#6e655c;--ink:#f3efe9;--ash:#9a938b;--oxide-bright:#ff7a4d;--font-sans:"Host Grotesk","Helvetica Neue",Arial,sans-serif;--font-mono:"Martian Mono",ui-monospace,"SF Mono",Menlo,Consolas,monospace;--gutter:48px;color-scheme:dark}
@media (max-width:820px){:root{--gutter:20px}}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--void);-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--void);color:var(--ink);font:400 17px/1.7 var(--font-sans);-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration-color:var(--border);text-underline-offset:3px}
a:hover{text-decoration-color:var(--oxide-bright)}
:focus-visible{outline:2px solid var(--oxide-bright);outline-offset:3px;border-radius:2px}
::selection{background:#e4572e;color:var(--void)}
.nav{position:sticky;top:0;z-index:5;height:56px;background:rgba(12,11,10,.85);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--rule)}
.nav-in,.frame,.foot{width:100%;max-width:1240px;margin:0 auto;padding-inline:var(--gutter);border-inline:1px solid var(--rule)}
.nav-in{height:100%;display:flex;align-items:center;justify-content:space-between;gap:24px}
.mark{font:500 16px/1 var(--font-sans);letter-spacing:-.02em;text-decoration:none;white-space:nowrap}
.nav-in a+a{font-size:14px;color:var(--ash);text-decoration:none}
.nav-in a+a:hover{color:var(--ink)}
.frame{flex:1}
article{max-width:42em;padding:clamp(56px,9vw,112px) 0 clamp(48px,7vw,88px)}
.crumb{margin:0;font:400 12px/1.5 var(--font-mono);color:var(--ash)}
h1{margin:14px 0 clamp(28px,4vw,48px);font:400 clamp(36px,5.4vw,60px)/1.05 var(--font-sans);letter-spacing:-.03em}
article p{margin:0 0 1.15em;color:#d6d0c8}
.pn{display:grid;grid-template-columns:1fr 1fr;margin-inline:calc(var(--gutter)*-1);border-top:1px solid var(--rule)}
.pn>*{padding:24px var(--gutter);border-left:1px solid var(--rule);text-decoration:none;min-height:92px}
.pn>*:first-child{border-left:0}
.pn a:hover{background:var(--surface)}
.pn span{display:block;font:400 11.5px/1.5 var(--font-mono);color:var(--ash)}
.pn b{display:block;margin-top:4px;font:500 17px/1.3 var(--font-sans);letter-spacing:-.01em}
.foot{padding-block:24px;border-top:1px solid var(--rule);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 24px;font:400 12px/1.5 var(--font-mono);color:var(--ash)}
@media (max-width:560px){.pn{grid-template-columns:1fr}.pn>*{border-left:0;min-height:0}.pn>*+*{border-top:1px solid var(--rule)}.pn>div{display:none}}
</style>
</head>
<body>
<header class="nav"><div class="nav-in"><a class="mark" href="/">Agrim Sharma</a><a href="/notes/">All notes</a></div></header>
<main class="frame">
  <article>
    <p class="crumb"><a href="/notes/">Notes</a></p>
    <h1><time datetime="%%ISO%%">%%LABEL%%</time></h1>
%%BODY%%
  </article>
  <nav class="pn" aria-label="More notes">
    %%NEWER%%
    %%OLDER%%
  </nav>
</main>
<footer class="foot"><span>Agrim Sharma. Toronto, Earth.</span><a href="/">agrimshar.com</a></footer>
</body>
</html>
'''

INDEX = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Notes by Agrim Sharma</title>
<meta name="description" content="Dated notes by Agrim Sharma on local AI models, building with AI, and what he is making.">
<link rel="canonical" href="https://agrimshar.com/notes/">
<meta property="og:type" content="website">
<meta property="og:title" content="Notes by Agrim Sharma">
<meta property="og:url" content="https://agrimshar.com/notes/">
<meta property="og:image" content="https://agrimshar.com/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://agrimshar.com/og.png">
<meta name="theme-color" content="#0c0b0a">
%%HEADREST%%
<style>
.lede{margin:0;font-size:18px;line-height:1.6;color:var(--ash);max-width:34em}
.list{margin:clamp(36px,5vw,56px) calc(var(--gutter)*-1) 0;padding:0;list-style:none;border-top:1px solid var(--rule)}
.list a{display:grid;grid-template-columns:250px minmax(0,1fr);gap:8px 24px;align-items:baseline;padding:22px var(--gutter);border-bottom:1px solid var(--rule);text-decoration:none}
.list a:hover{background:var(--surface)}
.list time{font:400 22px/1.25 var(--font-sans);letter-spacing:-.02em;white-space:nowrap}
.list span{font-size:15px;line-height:1.5;color:var(--ash)}
article.wide{max-width:none;padding-bottom:0}
@media (max-width:820px){.list a{grid-template-columns:1fr}}
</style>
</head>
<body>
<header class="nav"><div class="nav-in"><a class="mark" href="/">Agrim Sharma</a><a href="/">Home</a></div></header>
<main class="frame">
  <article class="wide">
    <h1 style="margin-top:0">Notes</h1>
    <p class="lede">I don't really take notes, but I want to start documenting my thoughts and ideas. Might as well document them publicly. What's the worst that could happen?</p>
    <ul class="list">
%%ROWS%%
    </ul>
  </article>
</main>
<footer class="foot"><span>Agrim Sharma. Toronto, Earth.</span><a href="/">agrimshar.com</a></footer>
</body>
</html>
'''

def index_page(notes):
    headrest = PAGE[PAGE.index('<link rel="icon"'):PAGE.index('</style>') + len('</style>')]
    rows = "\n".join('      <li><a href="/notes/%s/"><time datetime="%s">%s</time><span>%s</span></a></li>' % (n["iso"], n["iso"], n["label"], E(n["tease"])) for n in notes)
    return INDEX.replace("%%HEADREST%%", headrest).replace("%%ROWS%%", rows)

def note_page(n, newer, older):
    desc = " ".join(n["paras"])[:155].rsplit(" ", 1)[0].rstrip(",.;") + "..."
    link = lambda x, word: ('<a href="/notes/%s/"><span>%s</span><b>%s</b></a>' % (x["iso"], word, x["label"])) if x else "<div></div>"
    body = "\n".join("    <p>%s</p>" % E(p) for p in n["paras"])
    return (PAGE.replace("%%LABEL%%", n["label"]).replace("%%ISO%%", n["iso"]).replace("%%URL%%", n["url"])
            .replace("%%DESC%%", A(desc)).replace("%%BODY%%", body)
            .replace("%%NEWER%%", link(newer, "Newer")).replace("%%OLDER%%", link(older, "Older")))

def between(text, start, end, new, name):
    a, b = text.find(start), text.find(end)
    if a < 0 or b < a:
        sys.exit("%s is missing the %s / %s markers." % (name, start, end))
    return text[:a + len(start)] + "\n" + new + "\n      " + text[b:]

def main():
    notes = load()
    for i, n in enumerate(notes):
        d = ROOT / "notes" / n["iso"]
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(note_page(n, notes[i - 1] if i else None, notes[i + 1] if i + 1 < len(notes) else None), encoding="utf-8")
    (ROOT / "notes" / "index.html").write_text(index_page(notes), encoding="utf-8")
    idx = ROOT / "index.html"
    idx.write_text(between(idx.read_text(encoding="utf-8"), "<!-- notes:start -->", "<!-- notes:end -->", home_rows(notes), "index.html"), encoding="utf-8")
    today = datetime.date.today().isoformat()
    urls = ["  <url><loc>%s/</loc><lastmod>%s</lastmod></url>" % (SITE, today), "  <url><loc>%s/mars/</loc></url>" % SITE, "  <url><loc>%s/notes/</loc><lastmod>%s</lastmod></url>" % (SITE, notes[0]["iso"])] + ["  <url><loc>%s</loc><lastmod>%s</lastmod></url>" % (n["url"], n["iso"]) for n in notes]
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(urls) + "\n</urlset>\n", encoding="utf-8")
    llms = ROOT / "llms.txt"
    if llms.exists():
        t = llms.read_text(encoding="utf-8")
        sec = "## Notes\n\n" + "\n".join("- [%s](%s): %s" % (n["label"], n["url"], n["tease"]) for n in notes) + "\n\n"
        t = re.sub(r"## Notes\n.*?(?=\n## |\Z)", sec.rstrip("\n") + "\n", t, flags=re.S) if "## Notes\n" in t else t.replace("## Contact\n", sec + "## Contact\n")
        llms.write_text(t, encoding="utf-8")
    print("Built %d notes: %s" % (len(notes), ", ".join(n["iso"] for n in notes)))

if __name__ == "__main__":
    main()
