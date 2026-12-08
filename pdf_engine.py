"""Local PDF page operations. All paths are explicit, never interpreted as commands."""
import sys, pathlib, tempfile, os
from pypdf import PdfReader, PdfWriter
import pypdfium2 as pdfium

def thumbnails(source, out):
    with pdfium.PdfDocument(source) as doc:
        if len(doc)>1000: raise ValueError('Maximum 1000 pages per input')
        for i in range(len(doc)):
            page=doc[i]
            try:
                w,h=page.get_size()
                bitmap=page.render(scale=min(210/w,270/h))
                try: bitmap.to_pil().save(pathlib.Path(out)/f'{i}.png')
                finally: bitmap.close()
            finally: page.close()
        print(len(doc))

def merge(manifest, target):
    # Manifest uses base64 for paths, so tabs/newlines in filenames cannot change records.
    import base64
    readers={}; writer=PdfWriter()
    for line in pathlib.Path(manifest).read_text(encoding='utf-8').splitlines():
        encoded,index,angle=line.split('\t'); path=base64.b64decode(encoded).decode('utf-8')
        if path not in readers: readers[path]=PdfReader(path)
        r=readers[path]
        if r.is_encrypted: raise ValueError('Encrypted PDF: unlock it before importing')
        n=int(index); rotation=int(angle)
        if rotation not in (0,90,180,270): raise ValueError('Invalid rotation')
        writer.reset_translation(r)
        p=writer.add_page(r.pages[n]); p.rotate(rotation)
    if not len(writer.pages): raise ValueError('No pages selected')
    target=pathlib.Path(target)
    # Exclusive creation; no overwrite, including if another program races us.
    created=False
    try:
        with target.open('xb') as f:
            created=True; writer.write(f); f.flush(); os.fsync(f.fileno())
    except BaseException:
        if created: target.unlink(missing_ok=True)
        raise
    print(len(writer.pages))

if __name__=='__main__':
    try:
        if sys.argv[1]=='thumbs': thumbnails(*sys.argv[2:])
        elif sys.argv[1]=='merge': merge(*sys.argv[2:])
        else: raise ValueError('Unknown command')
    except Exception as e:
        print(str(e), file=sys.stderr); sys.exit(1)
