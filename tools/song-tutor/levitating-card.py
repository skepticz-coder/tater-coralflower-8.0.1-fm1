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
    if (139<x<145 and 274<y<277) or (x>390 and 270<y<276):return b''
    if any(a<y<b for a,b in [(110,120),(155,163),(240,300),(369,382),(471,481),(512,518),(700,710)]) or (x<90 and 130<y<200) or (x<300 and 300<y<343) or (x<145 and 641<y<660) or (x>500 and 490<y<505):return m[0]
    return b''
doc.update_stream(p.get_contents()[0],re.sub(rb'BT .*? ET',keep,p.read_contents(),flags=re.S))
doc.set_metadata({'title':'Levitating | FM-1 Song Card 05'})
for alias,font in [('B','Lato:style=Bold'),('R','Lato'),('M','DejaVu Sans Mono')]:
    pdfmetrics.registerFont(TTFont(alias,subprocess.check_output(['fc-match','-f','%{file}',font]).decode()))
buf=io.BytesIO()
c=Canvas(buf,pagesize=(612,792))
def txt(x,y,s,size=10,font='B',color='101521',center=False):
    c.setFont(font,size);c.setFillColor(HexColor('#'+color))
    (c.drawCentredString if center else c.drawString)(x,792-y,s)
def box(x,y,w,h,col):
    c.setFillColor(HexColor('#'+col));c.roundRect(x,792-y-h,w,h,3,fill=1,stroke=0)
txt(68,60,'LEVITATING',29,'B','FAF7F1')
txt(69,78,'DUA LIPA  /  CORALFLOWER FM-1',11,'B','54DBCB')
txt(507,39,'SONG CARD / 05',8,'M','FAF7F1')
txt(100,143,'B minor',11)
txt(100,177,'105 BPM  /  score + live',9.6)
for i,n in enumerate('B C# D E F# G A'.split()):txt(53+i*23,210,n,9,center=True)
txt(140,275,'FM DX TINE')
for i,(sym,func,notes,bass) in enumerate([('Bm','i','B D F#','B2'),('F#m','v','F# A C#','F#2'),('Em','iv','E G B','E2'),('Bm','i','B D F#','B2')]):
    x=278+81*i
    for y,s,z,font in [(155,sym,19,'B'),(179,func,10,'B'),(193,notes,9,'M')]:txt(x,y,s,z,font,center=True)
    x=43+131*i
    box(x,395,123,23,'F1E2A6')
    txt(x+5,410,bass,9)
    for j in range(8):
        box(x+32+j*10.8,400,10,13,'F9CD56' if j<4 else 'E9E9E6')
        if j<4:txt(x+37+j*10.8,410,['x','–','–','x'][j],9,center=True)
txt(241,212,'Two beats each. Repeat four times for bars 5–12. Lock minor with upper 10.',9,'R')
txt(399,273,'Hall  /  decay 32%  /  mix 8%',9.2)
for i,(a,b) in enumerate([('KEY / MODE','D major  /  Basic  /  0 backing, +1 lead'),('LIVE LAYER','Pattern A  /  REC off  /  ARP off')]):
    txt(326,311+19*i,a,8,'B','5D6A79');txt(399,311+19*i,b,9.2)
txt(43,436,'Lower 10, 7, 6, 10. Each box is a sixteenth. Hit on x, hold through the dashes, then lift for the grey beat.',9.5,'R')
txt(43,501,'Lower keys    9  A4     10  B4     11  C#5     12  D5     13  E5     14  F#5     16  A5',9.7)
box(136,520,427,102,'F9F6EF')
rows=[('5, 7, 11',[14,14,13,13,12,12,11,11]),('6, 8, 12',[10,10,10,9,10,None,0,None]),('9',[10,10,11,None,12,12,13,None]),('10',[14,14,14,16,14,None,0,None])]
for i,(name,keys) in enumerate(rows):
    y=532+25*i
    txt(43,y+3,('BARS ' if i<2 else 'BAR ')+name,9)
    for j in range(16):box(138+26.5*j,y-10,25,20,'DCE0DF')
    for j,k in enumerate(keys):
        if k is None: continue
        x=138+53*j
        width=104 if j<7 and keys[j+1] is None else 51
        if k:box(x,y-10,width,20,{9:'F477AD',10:'68D8CC',11:'B8B5F1',12:'83C8F2',13:'68D8CC',14:'F9CD56',16:'F477AD'}[k])
        txt(x+width/2,y+3,str(k) if k else 'REST',9,center=True)
        for tick in range(1,4 if width==104 else 2):box(x+26.5*tick-1,y+6,1,4,'F9F6EF')
txt(155,643,'Tap each step of the descent twice. In bar 9 climb back up from 10.',9.6)
txt(155,659,'Each colored block starts a note. Hold wide blocks for a beat. No ties.',9.6,'R')
txt(43,726,'At 60 BPM, count 1 & 2 & 3 & 4 &. In bar 6, dip to 9 on 2 &. In bar 10, reach up to 16 there instead.',9.7)
txt(43,741,'At 105 BPM, lift on beat 4 of bars 6, 8, 10 and 12. Use that silence to find your next key.',9.5,'R')
txt(306,785,'Piano score  /  bars 5–12   •   Lead at written pitch   •   Lower triads with root bass and added Pop drums',8,'R','5D6A79',True)
c.save()
p.show_pdf_page(p.rect,fitz.open(stream=buf.getvalue(),filetype='pdf'),0)
doc.save('Levitating.pdf',garbage=4,deflate=True)
