"""Read HWPX paragraph text and table rows; does not modify source."""
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import re
def extract(path):
    result=[]
    with ZipFile(path) as z:
        names=sorted((n for n in z.namelist() if re.fullmatch(r'Contents/section\d+\.xml',n)),key=lambda n:int(re.search(r'\d+',n).group()))
        for name in names:
            if z.getinfo(name).file_size>20_000_000: raise ValueError("Section too large")
            root=ET.fromstring(z.read(name))
            for p in root.iter():
                if p.tag.split('}')[-1]=='p':
                    result.append(''.join(t.text or '' for t in p.iter() if t.tag.split('}')[-1]=='t'))
    return result
if __name__=='__main__':
    import sys
    print('\n'.join(extract(sys.argv[1])))
