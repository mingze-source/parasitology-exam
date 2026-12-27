"""Keep image file names stable across a new edition of the notes.

Image names come from page numbers (v2-p125-146.webp), so a new edition with
shifted pages renames every picture. That breaks the hotspot keys in
curated.py and per-user data saved by file name (hidden photos, photo
reports). Run this after parse_notes.py and before build_content.py:

    python3 keep_names.py OLD_IMG_DIR OUT_DIR

Every new image whose pixels match an old image takes the old name. A new
image that matches nothing but happens to reuse an old name gets a "-r2"
suffix, so old references never point at a different picture.
"""
import hashlib, json, os, sys
from PIL import Image


def pix_hash(path):
    with Image.open(path) as im:
        return hashlib.md5(im.convert('RGB').tobytes() + str(im.size).encode()).hexdigest()


def main(old_dir, out):
    new_dir = os.path.join(out, 'img')
    old = {}
    for f in sorted(os.listdir(old_dir)):
        if f.endswith('.webp'):
            old.setdefault(pix_hash(os.path.join(old_dir, f)), f)
    old_names = set(f for f in os.listdir(old_dir) if f.endswith('.webp'))

    rename = {}
    taken = set()
    new_files = sorted(f for f in os.listdir(new_dir) if f.endswith('.webp'))
    for f in new_files:
        h = pix_hash(os.path.join(new_dir, f))
        if h in old and old[h] not in taken:
            rename[f] = old[h]
            taken.add(old[h])
    for f in new_files:
        if f in rename:
            continue
        target = f
        while target in old_names or target in taken:
            stem = target[:-5]
            target = stem + '-r2.webp' if not stem.endswith('-r2') else stem[:-3] + '-r3.webp'
        rename[f] = target
        taken.add(target)

    # Two-phase rename on disk.
    for f in new_files:
        os.rename(os.path.join(new_dir, f), os.path.join(new_dir, '__tmp__' + f))
    for f in new_files:
        os.rename(os.path.join(new_dir, '__tmp__' + f), os.path.join(new_dir, rename[f]))

    def fix(o):
        if isinstance(o, dict):
            return {k: fix(v) for k, v in o.items()}
        if isinstance(o, list):
            return [fix(v) for v in o]
        if isinstance(o, str) and o in rename:
            return rename[o]
        return o

    for f in os.listdir(out):
        if f.endswith('.json'):
            p = os.path.join(out, f)
            d = json.load(open(p, encoding='utf-8'))
            json.dump(fix(d), open(p, 'w', encoding='utf-8'), ensure_ascii=False)

    kept = sum(1 for a, b in rename.items() if b in old_names)
    print(f'images: {len(new_files)}  kept old name: {kept}  new pictures: {len(new_files) - kept}')
    json.dump({a: b for a, b in rename.items() if a != b}, open(os.path.join(out, 'renamed.json'), 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
