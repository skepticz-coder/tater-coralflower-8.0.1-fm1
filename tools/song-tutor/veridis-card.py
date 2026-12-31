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
doc.set_metadata({'title':'Veridis Quo | FM-1 Song Card 04'})
for alias,font in [('B','Lato:style=Bold'),('R','Lato'),('M','DejaVu Sans Mono')]:
    pdfmetrics.registerFont(TTFont(alias,subprocess.check_output(['fc-match','-f','%{file}',font]).decode()))
buf=io.BytesIO()
c=Canvas(buf,pagesize=(612,792))
def txt(x,y,s,size=10,font='B',color='101521',center=False):
    c.setFont(font,size);c.setFillColor(HexColor('#'+color))
    (c.drawCentredString if center else c.drawString)(x,792-y,s)
def box(x,y,w,h,col):
    c.setFillColor(HexColor('#'+col));c.roundRect(x,792-y-h,w,h,3,fill=1,stroke=0)
txt(68,60,'VERIDIS QUO',29,'B','FAF7F1')
txt(69,78,'DAFT PUNK  /  CORALFLOWER FM-1',11,'B','54DBCB')
txt(507,39,'SONG CARD / 04',8,'M','FAF7F1')
txt(100,143,'A minor',11)
txt(100,177,'110 BPM  /  score + live',9.6)
for i,n in enumerate('A B C D E F G'.split()):txt(53+i*23,210,n,9,center=True)
txt(140,275,'FM PAD')
box(238,130,336,81,'F9F6EF')
for i,(sym,func,notes) in enumerate([('Dm','iv','D F A'),('G','VII','G B D'),('Am','i','A C E'),('F','VI','F A C'),('Em','v','E G B')]):
    x=271+66*i
    box(x-29,135,59,30,'D7EFF8')
    for y,s,z,font in [(155,sym,18,'B'),(179,func,10,'B'),(193,notes,9,'M')]:txt(x,y,s,z,font,center=True)
txt(241,212,'Steps held in order    14  /  16  /  16  /  8  /  8    then Dm for 1 and rest for 1.',9,'R')
box(394,261,178,16,'F9F6EF')
txt(399,273,'Hall  /  decay 50%  /  mix 11%',9.2)
for i,(a,b) in enumerate([('KEY / MODE','C major  /  Basic  /  octave +1'),('LIVE LAYER','Pattern A  /  REC off  /  ARP off')]):
    txt(326,311+19*i,a,8,'B','5D6A79');txt(399,311+19*i,b,9.2)
for i,row in enumerate(['D3 on 1 • G3 on 4 &','Hold G3 • A3 on 4 &','Hold A3 • F3 on 4 &','E3 on 2 & • D3 on 4 &']):
    box(43+131*i,395,123,23,'F1E2A6')
    txt(104+131*i,410,row,9,center=True)
txt(43,436,'Bars 2–5. Use lower 6, 9, 10, 8, 7, 6. Tap upper 10 for minor or 9 for major. Keep minor for the last D.',9.5,'R')
txt(43,501,'Lower keys      10  A4      11  B4      12  C5      13  D5      14  E5      15  F5')
box(136,520,427,102,'F9F6EF')
for i in range(4):
    y=532+25*i
    txt(43,y+3,'BAR '+str(i+2)+'   /   '+('TIE' if i%2 else 'RUN'),9)
    for j in range(16):box(138+26.5*j,y-10,25,20,'DCE0DF')
    intervals=[(0,16,11)] if i%2 else [(1,1,15),(2,1,14),(3,1,15),(4,3,13),(7,1,15),(8,1,12),(9,1,15),(10,6,11)]
    for j,l,k in intervals:
        x=138+j*26.5
        box(x,y-10,l*26.5-2,20,{15:'F9CD56',14:'68D8CC',13:'83C8F2',12:'F477AD',11:'B8B5F1'}[k])
        label=str(k-i//2)
        if i%2:label='Keep holding '+label+' through beat 4. Release at the bar line.'
        txt(x+l*13.25-1,y+3,label,9,center=True)
    for j in (4,8,12):box(137+26.5*j,y-11,1,3,'657184')
txt(155,643,'Rest on 1. Play 15, 14, 15 on e, &, a. In bar 4 shift every key one left.',9.6)
txt(155,659,'Hold beat 2 for three steps. On 3 & sustain for 22 steps without striking again.',9.5,'R')
txt(43,726,'At 60 BPM, count “1 e & a” aloud. Grey is silent. Each colored block is one press. Tie into the next row.',9.6)
txt(43,741,'At 110 BPM, let the bass change under the long note. Keep your hand still until the next rest.',9.5,'R')
txt(306,785,'César A. Narváez H. arrangement  /  bars 2–5   •   Written pitches   •   Added triads and Pop drums   •   Last bass D shortened',8,'R','5D6A79',True)
c.save()
p.show_pdf_page(p.rect,fitz.open(stream=buf.getvalue(),filetype='pdf'),0)
doc.save('Veridis-Quo.pdf',garbage=4,deflate=True)
