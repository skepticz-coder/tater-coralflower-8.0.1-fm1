# SPDX-License-Identifier: GPL-3.0-only
"""Pass the private v2 PDF template as argument 1. Only retain shared design elements."""
import sys,re,io,os,subprocess
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, NameObject
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
doc=PdfReader(sys.argv[1])
p=doc.pages[0]
assert tuple(p.mediabox)==(0,0,612,792)
def keep(m):
    pos=re.search(rb'1 0 0 1 ([.0-9]+) ([.0-9]+) Tm',m[0])
    if not pos:return m[0]
    x,y=float(pos[1]),792-float(pos[2])
    if 139<x<145 and 274<y<277:return b''
    if any(a<y<b for a,b in [(110,120),(155,163),(240,300),(369,382),(471,481),(512,518),(700,710)]) or (x<90 and 130<y<200) or (x<300 and 300<y<343) or (x<145 and 641<y<660) or (x>500 and 490<y<505):return m[0]
    return b''
stream=DecodedStreamObject()
stream.set_data(re.sub(rb'BT .*? ET',keep,p.get_contents().get_data(),flags=re.S))
p[NameObject('/Contents')]=stream
for alias,font,win in [('B','Lato:style=Bold','LatoWeb-Bold'),('R','Lato','LatoWeb-Regular'),('M','DejaVu Sans Mono','consola')]:
    filename='C:/Windows/Fonts/'+win+'.ttf' if os.name=='nt' else subprocess.check_output(['fc-match','-f','%{file}',font]).decode()
    pdfmetrics.registerFont(TTFont(alias,filename))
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
txt(100,177,'120 score + live / 60 slow',9.6)
for i,n in enumerate('D E F# G A B C#'.split()):txt(53+i*23,210,n,9,center=True)
txt(140,275,'FM PLUCK')
for i,(name,func,notes) in enumerate([('D','I','D F# A'),('A','V','A C# E'),('Bm','vi','B D F#'),('G / A','IV / V','G B D | A C# E')]):
    x=278+81*i
    for y,s,z,f in [(155,name,18,'B'),(179,func,10,'B'),(193,notes,8 if i==3 else 9,'M')]:txt(x,y,s,z,f,center=True)
txt(241,212,'Two bars each for D, A and Bm. One bar each for G and A. Use upper 10 for Bm.',9,'R')
box(394,261,178,16,'F9F6EF')
txt(399,273,'Hall  /  decay 44%  /  mix 9%',9.2)
for i,(a,b) in enumerate([('ARP','Excl  /  1 octave  /  1/8  /  ON'),('LIVE LAYER','D major  /  Basic  /  +1  /  REC off')]):
    txt(326,311+19*i,a,8,'B','5D6A79');txt(399,311+19*i,b,9.2)
box(41,393,529,28,'F9F6EF')
for i,(name,key,gate) in enumerate([('D2',5,32),('A1',2,31),('B1',3,31),('G2',8,16),('A1',2,16)]):
    x=43+105*i
    box(x,395,101,23,'F1E2A6')
    txt(x+5,410,name,10)
    box(x+26,399,70,15,'F9CD56')
    txt(x+30,410,'K%d   %d steps'%(key,gate),9)
txt(43,436,'Octave 0. Hold each lower key. Lift one step early before Bm and G to tap upper 10, then upper 9.',9.5,'R')
txt(43,501,'Live keys    9 A4     10 B4     11 C#5     12 D5     13 E5     14 F#5     15 G5     16 A5',9.7)
box(136,520,427,106,'F9F6EF')
rows=[('17, 23',[(14,4),(16,4),(15,2),(14,2),(13,2),(12,2)]),
 ('18',[(9,4),(9,2),(9,2),(10,4),(12,4)]),
 ('19',[(13,8),(16,4),(11,4)]),
 ('20',[(0,4),(9,2),(9,2),(10,4),(12,4)]),
 ('21',[(13,4),(0,2),(10,8),(0,2)]),
 ('22',[(10,4),(12,4),(0,6),(14,2)]),
 ('24',[('tie 12',2),(0,2),(9,2),(9,2),(10,2),(12,6)])]
for i,(name,events) in enumerate(rows):
    y=527+15*i
    txt(43,y+3,('BARS ' if i==0 else 'BAR ')+name,9)
    for j in range(16):box(138+26.5*j,y-7,25,14,'DCE0DF')
    x=138
    for k,n in events:
        w=26.5*n
        if k:box(x,y-7,w-2,14,{9:'83C8F2',10:'B8B5F1',11:'F9CD56',13:'F477AD',14:'F9CD56',15:'83C8F2',16:'F477AD'}.get(k,'68D8CC'))
        txt(x+w/2-1,y+3,str(k) if k else 'REST',9,center=True)
        for tick in range(1,n):box(x+26.5*tick-1,y+4,1,3,'F9F6EF')
        x+=w
    assert x==562
txt(155,643,'Reach from 14 to 16. Walk left on 3 & 4 &. In bar 20 rest on beat 1.',9.6)
txt(155,659,'21: hold 13 for beat 1. Tie the last 12 of bar 23 into 24. Lift on 1 &.',9.6,'R')
txt(43,726,'Bar 22: leave three plucks silent after 12. Tap 14 on 4 & and strike it again on beat 1 of bar 23.',9.7)
txt(43,741,'In 24, tap 9 on 2 and 2 &. Move to 10 on 3, then hold 12 from 3 &. Grey = rest. One block = one press.',9.5,'R')
txt(306,785,'Bars 17–24   /   Grace notes omitted   •   8va pairs in 19 and 22 down one octave   •   ARP, root bass and Pop drums',8,'R','5D6A79',True)
c.save()
p.merge_page(PdfReader(buf).pages[0])
writer=PdfWriter()
writer.add_page(p)
writer.add_metadata({'/Title':'On Melancholy Hill | 03 | ARP + live melody'})
writer.write('On-Melancholy-Hill-ARP.pdf')
