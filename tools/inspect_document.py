"""Local, read-only package inspection; no extraction to disk."""
import argparse, json, zipfile
from pathlib import Path

def inspect(path):
    p=Path(path)
    with p.open("rb") as f: header=f.read(1024)
    result={"file":p.name,"bytes":p.stat().st_size,"format":"unknown","warnings":[]}
    if b"%PDF-" in header:
        result["format"]="pdf"
        with p.open("rb") as f:
            f.seek(max(0,p.stat().st_size-4096))
            if b"%%EOF" not in f.read(): result["warnings"].append("PDF end marker not found; further validation required")
    elif header.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):
        result["format"]="ole-container"
        result["warnings"].append("HWP, legacy Office or encrypted Office; exact format requires stream inspection")
    elif zipfile.is_zipfile(p):
        with zipfile.ZipFile(p) as z:
            names=set(z.namelist())
            for fmt, marker in [("docx","word/document.xml"),("xlsx","xl/workbook.xml"),("pptx","ppt/presentation.xml"),("hwpx","Contents/content.hpf")]:
                if marker in names: result["format"]=fmt; break
            else: result["format"]="zip"
            result["entries"]=len(names)
            result["encrypted_entries"]=sum(bool(i.flag_bits & 1) for i in z.infolist())
            if result["encrypted_entries"]: result["warnings"].append("Encrypted entries; no password bypass")
            if result["format"]!="zip" and p.suffix.lower()!="."+result["format"]: result["warnings"].append("Extension mismatch")
    else: result["warnings"].append("Unsupported or damaged file; cannot determine from header")
    return result

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("file")
    args=parser.parse_args()
    try: print(json.dumps(inspect(args.file),ensure_ascii=False,indent=2))
    except (OSError,zipfile.BadZipFile) as e: parser.exit(1,str(e)+"\n")
