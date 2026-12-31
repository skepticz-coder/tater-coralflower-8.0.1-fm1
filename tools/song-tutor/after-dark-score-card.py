# SPDX-License-Identifier: GPL-3.0-only
"""Pass the private v2 PDF template as argument 1. Only retain shared design elements."""
import sys,re,fitz,io,subprocess
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
doc=fitz.open(sys.argv[1],filetype='pdf')
p=doc[0]
assert tuple(p.rect)==(0,0,612,792)
def keep(m):
    pos=re.search(rb'1 0 0 1 ([.0-9]+) ([.0-9]+) Tm',m[0])
    if not pos:return m[0]
    x,y=float(pos[1]),792-float(pos[2])
    if any(a<y<b for a,b in [(110,120),(155,163),(240,300),(369,382),(471,481),(512,518),(700,710)]) or (x<90 and 130<y<200) or (x<300 and 300<y<343) or (x<145 and 641<y<660) or (x>500 and 490<y<505):return m[0]
    return b''
doc.update_stream(p.get_contents()[0],re.sub(rb'BT .*? ET',keep,p.read_contents(),flags=re.S))
doc.set_metadata({'title':'After Dark | FM-1 Song Card 02'})
for alias,font in [('B','Lato:style=Bold'),('R','Lato'),('M','DejaVu Sans Mono')]:
    pdfmetrics.registerFont(TTFont(alias,subprocess.check_output(['fc-match','-f','%{file}',font]).decode()))
buf=io.BytesIO()
c=Canvas(buf,pagesize=(612,792))
def txt(x,y,s,size=10,font='B',color='101521',center=False):
    c.setFont(font,size);c.setFillColor(HexColor('#'+color))
    (c.drawCentredString if center else c.drawString)(x,792-y,s)
def box(x,y,w,h,col):
    c.setFillColor(HexColor('#'+col));c.roundRect(x,792-y-h,w,h,3,fill=1,stroke=0)
txt(68,60,'AFTER DARK',29,'B','FAF7F1')
txt(69,78,'Mr.Kitty  /  CORALFLOWER FM-1',11,'B','54DBCB')
txt(507,39,'SONG CARD / 02',8,'M','FAF7F1')
txt(100,143,'G minor',11)
txt(100,177,'140 BPM  /  score + live',9.6)
for i,n in enumerate('G A Bb C D Eb F'.split()):txt(53+i*23,210,n,9,center=True)
for i in range(4):
    x=278+81*i
    for y,s,z,f in [(155,'Eb' if i<2 else 'Gm',19,'B'),(179,'VI' if i<2 else 'i',10,'B'),(193,'Eb G Bb' if i<2 else 'G Bb D',9,'M')]:txt(x,y,s,z,f,center=True)
    txt(50+131*i,408,'Bar '+str(6+i),9)
    txt(96+131*i,409,['Eb2','hold','G2','hold'][i],8,center=True)
txt(241,212,'Hold each chord for two bars. Both share G and Bb.',9,'R')
for i,(a,b) in enumerate([('KEY / MODE','Eb major  /  Basic  /  octave 0'),('LIVE LAYER','Pattern A  /  REC off  /  ARP off')]):
    txt(326,311+19*i,a,8,'B','5D6A79');txt(399,311+19*i,b,9.2)
txt(43,436,'Bass follows the chords. Release just before bar 8 to switch to minor, then just before the loop repeats.',9.5,'R')
txt(43,501,'Lower keys from the left     5  Eb3      7  G3      9  Bb3      10  C4      11  D4')
box(136,521,427,98,'F9F6EF')
for i,(label,bars) in enumerate([('MAIN THEME','bars 6–7'),('ROOT SHIFT','bar 8'),('TURNAROUND','bar 9')]):
    y=535+35*i
    txt(43,y-3,label,9);txt(43,y+8,bars,9,'R','5D6A79')
    for j in range(16):box(138+26.5*j,y-12,25,23,'E9E9E6')
    root='5  Eb3' if i==0 else '7  G3'
    for j,l,n,col in [(0,4,root,'F9CD56'),(4,2,root,'F9CD56'),(6,4,'11  D4','68D8CC'),(10,2,'11  D4','68D8CC'),(12,2 if i==2 else 4,'9  Bb3','83C8F2')]+([(14,2,'10  C4','F477AD')] if i==2 else []):
        box(139+26.5*j,y-10,l*26.5-4,19,col)
        txt(137+26.5*(j+l/2),y+3,n,9,center=True)
txt(155,643,'Start on 5 twice, then jump to 11 twice. In bar 8, start on 7 instead.')
txt(155,659,'Strike on 1, 2, 2 &, 3 & and 4. Hold the first D through beat 3.',9.6,'R')
txt(43,726,'At 60 BPM, lift between matching blocks. Each block starts a new note. There are no rests or ties.',9.8)
txt(43,741,'Bar 9 splits beat 4. Play 9 on 4, then 10 on the &. Land on 5 as the bass returns at 140 BPM.',9.5,'R')
txt(306,785,'Peer Hollmann arrangement  /  bars 6–9   •   Original pitches   •   Added triads and Pop drums   •   Live lead',8,'R','5D6A79',True)
c.save()
p.show_pdf_page(p.rect,fitz.open(stream=buf.getvalue(),filetype='pdf'),0)
doc.save('After-Dark-Score.pdf',garbage=4,deflate=True)
