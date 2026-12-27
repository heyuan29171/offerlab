"""Build one standalone HTML file from explicitly listed anonymous sources."""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
STYLES = ('resume-print.css', 'studio.css', 'start.css', 'polish.css')
SCRIPTS = (
    'dictionary.js', 'jobs.js', 'demo.js', 'state.js', 'search.js', 'suggest.js',
    'plan.js', 'engine.js', 'jdlibrary.js', 'recommend.js', 'gate.js', 'pages.js',
    'details.js', 'app.js', 'features.js', 'studio.js', 'imports.js', 'start.js',
    'pdf-local.js', 'intake.js', 'workspace.js', 'migration.js', 'drafts.js'
)


def read(name):
    path = ROOT / name
    if path.is_symlink() or path.resolve().parent != ROOT:
        raise ValueError(f'Unexpected path: {name}')
    text = path.read_text(encoding='utf-8')
    if name == 'jobs.js':
        text = re.sub(r'[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}', '[see original listing]', text)
    return text


def render():
    html = read('index.html')
    style = r'<link rel="stylesheet" href="([^"]+)">'
    script = r'<script src="([^"]+)"></script>'
    if tuple(re.findall(style, html)) != STYLES or tuple(re.findall(script, html)) != SCRIPTS:
        raise ValueError('Check application asset allowlist and script order')
    html = re.sub(style, lambda m: '<style>\n' + read(m[1]) + '\n</style>', html)
    html = re.sub(script, lambda m: '<script>\n' + re.sub(
        r'</script', lambda _: '<\\/script', read(m[1]), flags=re.I) + '\n</script>', html)
    if re.search(r'<(?:script|img|iframe|link)\s[^>]*\b(?:src|href)\s*=', html.split('<script>')[0], re.I):
        raise ValueError('Unexpected external resource')
    return html


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pages', type=Path, help='Create a fresh directory with only index.html')
    args = parser.parse_args()
    html = render()
    if args.pages:
        args.pages.mkdir(exist_ok=False)
        output = args.pages / 'index.html'
    else:
        output = ROOT / 'OfferLab-Contest.html'
    output.write_bytes(html.encode('utf-8'))
    print(f'{output.name}: {len(html)} characters')


if __name__ == '__main__':
    main()
