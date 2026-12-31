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
    if 139<x<145 and 274<y<277:return b''
    if any(a<y<b for a,b in [(110,120),(155,163),(240,300),(369,382),(471,481),(512,518),(700,710)]) or (x<90 and 130<y<200) or (x<300 and 300<y<343) or (x<145 and 641<y<660) or (x>500 and 490<y<505):return m[0]
    return b''
doc.update_stream(p.get_contents()[0],re.sub(rb'BT .*? ET',keep,p.read_contents(),flags=re.S))
doc.set_metadata({'title':'On Melancholy Hill | FM-1 Song Card 03'})
for alias,font in [('B','Lato:style=Bold'),('R','Lato'),('M','DejaVu Sans Mono')]:
    pdfmetrics.registerFont(TTFont(alias,subprocess.check_output(['fc-match','-f','%{file}',font]).decode()))
buf=io.BytesIO()
c=Canvas(buf,pagesize=(612,792))
def txt(x,y,s,size=10,font='B',color='101521',center=False):
    c.setFont(font,size);c.setFillColor(HexColor('#'+color))
    (c.drawCentredString if center else c.drawString)(x,792-y,s)
def box(x,y,w,h,col):
    c.setFillColor(HexColor('#'+col));c.roundRect(x,792-y-h,w,h,3,fill=1,stroke=0)
txt(68,60,'ON MELANCHOLY HILL',28,'B','FAF7F1')
txt(69,78,'GORILLAZ  /  CORALFLOWER FM-1',11,'B','54DBCB')
txt(507,39,'SONG CARD / 03',8,'M','FAF7F1')
txt(100,143,'D major',11)
txt(100,177,'120 BPM  /  score + live',9.6)
for i,n in enumerate('D E F# G A B C#'.split()):txt(53+i*23,210,n,9,center=True)
txt(140,275,'FM PLUCK')
for i in range(4):
    x=278+81*i
    for y,s,z,f in [(155,'D' if i<2 else 'A',19,'B'),(179,'I' if i<2 else 'V',10,'B'),(193,'D F# A' if i<2 else 'A C# E',9,'M')]:txt(x,y,s,z,f,center=True)
    box(43+131*i,395,123,23,'F1E2A6')
    txt(48+131*i,410,'D2' if i<2 else 'A1',9)
    for j in range(8):
        at=j+(8 if i%2 else 0)
        txt(71+131*i+12*j,410,'-' if at in [1,3,6,8] else 'x' if at in [0,2,5,7,9,11,12,14] else '.',11,'M',center=True)
txt(241,212,'Two bars each. Lock major with upper 9. Play lower 5 for D, then 2 for A.',9,'R')
for i,(a,b) in enumerate([('REVERB','Hall  /  decay 44%  /  mix 9%'),('DELAY','Factory short delay'),('KEY / MODE','D major  /  Basic  /  octave +1 live'),('LIVE LAYER','Pattern A  /  REC off  /  ARP off')]):
    if i==0:
        box(394,261,178,16,'F9F6EF')
        txt(399,273,b,9.2)
    if i>=2:
        txt(326,273+19*i,a,8,'B','5D6A79');txt(399,273+19*i,b,9.2)
txt(43,436,'Bass follows chords at octave 0. Each mark is an eighth.  x = hit,  – = hold,  . = rest. Tie across 9–10 and 11–12.',9.3,'R')
txt(43,501,'Lower keys from the left     9  A4       11  C#5       12  D5       16  A5         /       * accent')
box(136,520,427,102,'F9F6EF')
for i in range(4):
    y=532+25*i
    txt(43,y+3,'BAR '+str(i+9)+'    /    '+('D' if i<2 else 'A'),9)
    n=12 if i<2 else 11
    for j,key in enumerate([9,16,9,n,16,9,n,9] if i%2 else [n,9,16,9,n,9,16,n]):
        x=138+j*53
        box(x,y-10,50,20,{9:'68D8CC',16:'83C8F2',12:'F9CD56',11:'F477AD'}[key])
        txt(x+25,y+3,str(key)+(' *' if j in ([1,3,4,6] if i%2 else [0,2,7]) else ''),9,center=True)
        box(x+24,y+6,1,4,'F9F6EF')
txt(155,643,'Keep your thumb on 9 and little finger on 16. Swap 12 for 11 in bar 11.',9.6)
txt(155,659,'Count 1 & 2 & 3 & 4 &. Each pair of steps is one tap. No lead rests or ties.',9.6,'R')
txt(43,726,'At 60 BPM, play bars 9 and 10 twice. Keep the A notes steady as you move D5 down to C#5.',9.8)
txt(43,741,'At 120 BPM, follow the hi-hat through the bass rests. Give starred taps a little more length.',9.5,'R')
txt(306,785,'Elysiart piano arrangement  /  bars 9–12   •   Live lead at written pitch   •   Revoiced triads, lower bass and added Pop drums',8,'R','5D6A79',True)
c.save()
p.show_pdf_page(p.rect,fitz.open(stream=buf.getvalue(),filetype='pdf'),0)
doc.save('On-Melancholy-Hill.pdf',garbage=4,deflate=True)
