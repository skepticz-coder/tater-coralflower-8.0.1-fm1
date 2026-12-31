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
doc.set_metadata({'title':'Blinding Lights | FM-1 Song Card 06'})
for alias,font in [('B','Lato:style=Bold'),('R','Lato'),('M','DejaVu Sans Mono')]:
    pdfmetrics.registerFont(TTFont(alias,subprocess.check_output(['fc-match','-f','%{file}',font]).decode()))
buf=io.BytesIO()
c=Canvas(buf,pagesize=(612,792))
def txt(x,y,s,size=10,font='B',color='101521',center=False):
    c.setFont(font,size);c.setFillColor(HexColor('#'+color))
    (c.drawCentredString if center else c.drawString)(x,792-y,s)
def box(x,y,w,h,col):
    c.setFillColor(HexColor('#'+col));c.roundRect(x,792-y-h,w,h,3,fill=1,stroke=0)
txt(68,60,'BLINDING LIGHTS',29,'B','FAF7F1')
txt(69,78,'THE WEEKND  /  CORALFLOWER FM-1',11,'B','54DBCB')
txt(507,39,'SONG CARD / 06',8,'M','FAF7F1')
txt(100,143,'F Dorian',11)
txt(100,177,'170 live + score  /  60 slow',9.3)
for i,n in enumerate('F G Ab Bb C D Eb'.split()):txt(53+i*23,210,n,9,center=True)
txt(140,275,'FM STRINGS')
for i,(sym,func,notes,bass,steps) in enumerate([('Fm','i','F Ab C','F2',31),('Cm','v','C Eb G','C3',31),('Eb','bVII','Eb G Bb','Eb2',32),('Bb','IV','Bb D F','Bb2',30)]):
    x=278+81*i
    for y,s,z,font in [(155,sym,19,'B'),(179,func,10,'B'),(193,notes,9,'M')]:txt(x,y,s,z,font,center=True)
    x=43+131*i
    box(x,395,123,23,'F1E2A6')
    txt(x+5,410,sym,9)
    box(x+35,400,83,13,'DCE0DF')
    box(x+35,400,83*steps/32,13,'F9CD56')
    txt(x+40,410,bass+'   '+str(steps)+'/32',9)
txt(241,212,'Two bars each. Upper 10 locks minor. Switch to upper 9 for major at bar 15.',9,'R')
txt(399,273,'Hall  /  decay 32%  /  mix 8%',9.2)
for i,(a,b) in enumerate([('KEY / MODE','Eb major  /  Basic  /  0 backing, +1 lead'),('LIVE LAYER','Pattern A  /  REC off  /  ARP off')]):
    txt(326,311+19*i,a,8,'B','5D6A79');txt(399,311+19*i,b,9.2)
txt(43,436,'Lower 6, 10, 5, 9. Bass follows each chord. Hold for the marked sixteenths out of 32. Grey shows the lift.',9.5,'R')
txt(43,501,'Live lower keys     9  Bb4      10  C5      12  Eb5      13  F5      14  G5      16  Bb5',9.7)
box(136,520,427,104,'F9F6EF')
rows=[('11, 13',[(13,8),(13,6),(12,2)]),('12, 14',[(13,2),(14,4),(10,4),(12,6)]),('15',[(16,2),(14,4),(13,4),(12,6)]),('16',[(16,2),(14,4),(13,4),(12,4),(13,2)]),('17',[('13   HOLD FROM BAR 16',16)]),('18',[(0,8),(10,2),(9,2),(10,2),(9,2)])]
for i,(name,events) in enumerate(rows):
    y=529+17*i
    txt(43,y+3,('BARS ' if i<2 else 'BAR ')+name,9)
    for j in range(16):box(138+26.5*j,y-7,25,14,'DCE0DF')
    x=138
    for k,n in events:
        w=26.5*n
        if k:box(x,y-7,w-2,14,{9:'B8B5F1',10:'83C8F2',12:'F477AD',14:'F9CD56',16:'F9CD56'}.get(k,'68D8CC'))
        txt(x+w/2-1,y+3,str(k) if k else 'REST',9,center=True)
        for tick in range(1,n):box(x+26.5*tick-1,y+4,1,3,'F9F6EF')
        x+=w
    assert x==562
txt(155,643,'Strike 13 on 1 and 3. Catch 12 on 4 &. In bar 15 jump to 16 and fall left.',9.6)
txt(155,659,'Count 1 & 2 & 3 & 4 &. Hold each block. Tie the last 13 through all of bar 17.',9.6,'R')
txt(43,726,'Keep a finger over 13 as you play 12 in bar 16. Return to 13 on 4 & and hold for four and a half beats.',9.7)
txt(43,741,'Lift on bar 18 beat 1. Move left in the silence. On beat 3 play 10, 9, 10, 9 in eighths, then jump to 13.',9.5,'R')
txt(306,785,'Bars 11–18   •   Live upper line at written pitch   •   Held triads and roots replace piano figures   •   Added Pop drums',8,'R','5D6A79',True)
c.save()
p.show_pdf_page(p.rect,fitz.open(stream=buf.getvalue(),filetype='pdf'),0)
doc.save('Blinding-Lights.pdf',garbage=4,deflate=True)
