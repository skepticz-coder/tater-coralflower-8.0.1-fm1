# SPDX-License-Identifier: GPL-3.0-only
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from math import sin
c=Canvas('After-Dark.pdf',pagesize=(612,792))
c.setTitle('After Dark | Original live-key study • CoralFlower 02')
ink='#241E40'; violet='#5644AB'; mint='#87E9C9'; peach='#FFB18E'; pink='#F9A2CD'; pale='#F1EEFB'
def box(x,y,w,h,col,r=10):
 c.setFillColor(HexColor(col));c.roundRect(x,792-y-h,w,h,r,fill=1,stroke=0)
def t(x,y,s,size=11,col=ink,b=True,mid=False):
 c.setFillColor(HexColor(col));c.setFont('Helvetica-Bold' if b else 'Helvetica',size)
 (c.drawCentredString if mid else c.drawString)(x,792-y,s)
box(24,24,564,127,ink,18)
t(43,49,'CORALFLOWER    /    FM-1                                     LIVE KEYS     02',11,mint)
t(42,94,'After Dark',43,'#FFFFFF')
t(264,93,'Mr.Kitty',17,pink)
t(44,130,'ORIGINAL DARKWAVE EXERCISE    /    E MINOR     •     4/4     •     100 BPM',11,'#FFFFFF')
c.setFillColor(HexColor(peach));c.circle(504,710,39,stroke=0,fill=1)
c.setFillColor(HexColor(ink));c.circle(519,724,36,stroke=0,fill=1)
for j in range(23):
 h=5+abs(sin(j*.57))*16
 box(441+j*5,111-h,3,h,mint,1)
t(32,177,'01    Dial in the sounds',16)
for i,(a,b,d) in enumerate([('CHORDS','FM Strings','HOME    PRESETS +6'),('BASS','VA Punch Bass','HOME    SELECT +1'),('LIVE LEAD','VA Soft Lead','A / Layer    PRESETS +1')]):
 x=30+i*186;box(x,189,180,65,pale);t(x+12,206,a,9,violet);t(x+12,225,b,14);t(x+12,243,d,10,ink,False)
t(32,273,'FX    /    SELECT +5 to Hall     •     Knob 3 decay 48%     •     Knob 4 mix 12%',11)
t(32,292,'Use fresh defaults. SEQ twice opens Pattern A. ALGORITHM +2 selects Layer from Chords.',10.5,ink,False)
t(32,323,'02    Record the backing',16)
t(392,322,'POP DRUMS   /   1 BAR EACH',10,violet)
for i,(ch,fn,typ,k,col) in enumerate([('Em','i','D#5','E4',mint),('C','VI','C#5','C4',peach),('Am','iv','D#5','A4',pink),('Bm','v','keep minor','B4','#C5B8FD')]):
 x=30+i*140;box(x,335,134,63,col);t(x+11,361,ch,22);t(x+103,359,fn,13);t(x+11,385,typ+'   /   '+k,11)
t(32,418,'Upper key locks the type. Hold the lower root. Bass follows automatically. Stop REC in bar 4.',10.5,ink,False)
t(32,436,'In the overview turn knob 3 left once to fix the key. HOME, tap D#5 to clear minor lock.',10.5,ink,False)
t(32,467,'03    Play over the loop',16)
t(391,466,'LAYER ROW    /    REC OFF',10,violet)
t(32,488,'HOME knob 1 left once for Quantize Off. Press OCT+ twice. Return to Layer without EDIT.',10.5,ink,False)
t(32,506,'Count lower keys from the left. Each box lasts half a beat. A dash holds the note. A dot is a rest.',10.5,ink,False)
for j,ch in enumerate(['1','&','2','&','3','&','4','&']):t(113+62*j,530,ch,11,violet,True,True)
for i,row in enumerate(['. 9 - 12 4 - - .','5 - . 9 7 - 5 -','14 - - 12 . 9 - 5','4 7 11 - 7 - - .']):
 y=537+29*i;t(41,y+18,['Em','C','Am','Bm'][i],13)
 for j,v in enumerate(row.split()):
  box(84+62*j,y,58,25,pale if v in ['.','-'] else [mint,peach,pink,'#C5B8FD'][i],5)
  t(113+62*j,y+18,{'-':'–','.':'•'}.get(v,v),14,ink,True,True)
t(32,672,'SOUNDING PITCH     4 B4     /     5 C5     /     7 D5     /     9 E5     /     11 F#5     /     12 G5     /     14 A5',10,violet)
box(28,690,556,76,ink)
t(43,711,'60 BPM solo     >     listen for four bars     >     100 BPM with backing',13,mint)
t(43,732,'Count four beats, rest on 1 and play key 9 on the “&”. Repeat the four bars four times.',11,'#FFFFFF',False)
t(43,752,'Key, tempo and notes belong to this practice exercise. This is not a song transcription.',10,pink,False)
c.showPage();c.save()
