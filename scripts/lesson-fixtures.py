"""Generate synthetic Office and text PDF files in a disposable directory."""
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET

from docx import Document
from pptx import Presentation
from pptx.util import Inches
from reportlab.pdfgen.canvas import Canvas

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
if (out/'complete').exists():
    sys.exit()
line = 'Water evaporates when the sun warms an ocean. Clouds form when water vapor cools.'
for count in [120, 121]:
    pdf = Canvas(str(out/f'{count}.pdf'), invariant=True)
    for i in range(count):
        pdf.drawString(45, 780, f'Unit{i+1:03d}')
        for j in range(15):
            pdf.drawString(45, 750-24*j, line)
        pdf.showPage()
    pdf.save()

word = Document()
for i in range(80):
    if i:
        word.add_page_break()
    p = word.add_paragraph('Unit')
    p.add_run(f'{i+1:03d}').bold = True
    for j in range(10):
        word.add_paragraph(line)
word.save(out/'80.docx')

deck = Presentation()
for i in range(100):
    slide = deck.slides.add_slide(deck.slide_layouts[6])
    box = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(8), Inches(5))
    box.text_frame.word_wrap = True
    box.text = f'Unit{i+1:03d}\n' + '\n'.join([line]*4)
deck.save(out/'100.pptx')
# Real PowerPoint edits change sldIdLst, while file names often stay the same.
with ZipFile(out/'100.pptx') as src, ZipFile(out/'moved.pptx', 'w', ZIP_DEFLATED) as dest:
    for name in src.namelist():
        data = src.read(name)
        if name == 'ppt/presentation.xml':
            root = ET.fromstring(data)
            ids = root.find('{*}sldIdLst')
            ids.insert(0, ids[-1])
            del ids[-1]
            data = ET.tostring(root, encoding='utf-8', xml_declaration=True)
        dest.writestr(name, data)
assert Presentation(out/'moved.pptx').slides[0].shapes[0].text.startswith('Unit100')
for ext in ['pdf','docx','pptx']:
    (out/f'broken.{ext}').write_bytes((out/({'pdf':'120','docx':'80','pptx':'100'}[ext]+'.'+ext)).read_bytes()[:64])
    with (out/f'over.{ext}').open('wb') as f:
        f.truncate(10*1024*1024+1)
with ZipFile(out/'invalid.docx','w') as z:
    z.writestr('word/document.xml','<document><p>incomplete')
with ZipFile(out/'expanded.docx','w',ZIP_DEFLATED) as z:
    z.writestr('word/document.xml',' '* (40*1024*1024+1))

pdf = Canvas(str(out/'blank.pdf'), invariant=True)
for marker in ['Visible first page. '+line, '', 'Visible third page. '+line]:
    if marker:
        pdf.drawString(45, 780, marker)
    pdf.showPage()
pdf.save()

for length in [29, 30, 24000, 24001]:
    word = Document()
    word.add_paragraph('X'*length)
    word.save(out/f'length{length}.docx')
(out/'complete').touch()
