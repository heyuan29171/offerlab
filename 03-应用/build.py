"""Rebuild the standalone page from the adjacent source files."""
import os
from pathlib import Path
import re
def read(f):return Path(f).read_text(encoding='utf8')
def put(f,s):Path(f).write_bytes(s.encode('utf8'))
os.chdir(Path(__file__).resolve().parent)
s=read('index.html')
s=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>\n'+read(m[1])+'\n</style>',s)
s=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>\n'+re.sub(r'</script',lambda _:'<\\/script',read(m[1]),flags=re.I)+'\n</script>',s)
put('OfferLab-Contest.html',s)
print(len(s))