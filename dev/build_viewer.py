from datetime import datetime
import json
from pathlib import Path

APP_VERSION = "0.9.33"
version_str = f"{APP_VERSION}.{datetime.now().strftime('%Y%m%d%H%M%S')}"

dev_dir = Path(__file__).resolve().parent
repo_dir = dev_dir.parent
libs_dir = dev_dir / "libs"
src_dir = dev_dir / "src"
out_path = repo_dir / "viewer.html"


def escape_inline_script(text: str) -> str:
    # Prevent premature closing of <script> tags
    return text.replace("</script>", "<\\/script>").replace("</SCRIPT>", "<\\/SCRIPT>")


def load_lib(name: str) -> str:
    return escape_inline_script((libs_dir / name).read_text(encoding="utf-8"))


marked_js = load_lib("marked.min.js")
papa_js = load_lib("papaparse.min.js")
mermaid_js = load_lib("mermaid.min.js")
mathjax_js = load_lib("tex-svg.js")
hljs_js = load_lib("highlight.min.js")
git_reader_js = load_lib("git-reader.js")
hljs_css = (libs_dir / "hljs-dark.min.css").read_text(encoding="utf-8")

template_html = (src_dir / "template.html").read_text(encoding="utf-8")
styles_css = "".join(
    p.read_text(encoding="utf-8") for p in sorted((src_dir / "css").glob("*.css"))
)
third_party_licenses = (repo_dir / "THIRD_PARTY_LICENSES.md").read_text(encoding="utf-8")
app_js_raw = "".join(
    p.read_text(encoding="utf-8") for p in sorted((src_dir / "js").glob("*.js"))
).replace(
    "__THIRD_PARTY_LICENSES_JSON__",
    json.dumps(third_party_licenses, ensure_ascii=False),
)
app_js = escape_inline_script(app_js_raw)

styles_block = styles_css.replace("/* __HLJS_CSS__ */\n", hljs_css)
if styles_block == styles_css:
    styles_block = styles_css.replace("/* __HLJS_CSS__ */", hljs_css)

mathjax_config = (
    "window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\\\(', '\\\\)']], "
    "displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']] }, "
    "svg: { fontCache: 'none' }, startup: { typeset: false } };"
)

inline_libs_block = (
    "<script>\n" + hljs_js + "\n</script>\n"
    "<script>\n" + marked_js + "\n</script>\n"
    "<script>\n" + papa_js + "\n</script>\n"
    "<script>\n" + mermaid_js + "\n</script>\n"
    "<script>\n" + mathjax_config + "\n" + mathjax_js + "\n</script>\n"
    "<script>\n" + git_reader_js + "\n</script>"
)

html_output = (
    template_html
    .replace("<!-- __INLINE_STYLES__ -->\n", styles_block)
    .replace("<!-- __INLINE_LIBS__ -->", inline_libs_block)
    .replace("<!-- __APP_SCRIPT__ -->\n", app_js)
    .replace("__APP_VERSION__", version_str)
)

out_path.write_text(html_output, encoding="utf-8")
print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
