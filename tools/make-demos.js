// Génère les deux mini-jeux de démonstration (créés pour ce projet, libres de droits).
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../www/demo');

// ---------- Amstrad CPC : image disque DATA (40 pistes, 9 secteurs) + DISC.BAS en ASCII
const cpc = `10 ' DOCK RAID - mini-jeu de demonstration
20 MODE 1:BORDER 0:INK 0,0:INK 1,24:INK 2,15:INK 3,20
30 SYMBOL AFTER 240
40 SYMBOL 240,192,240,124,255,255,124,240,192
50 SYMBOL 241,3,30,62,255,255,62,30,3
60 SYMBOL 242,0,0,0,255,255,0,0,0
70 DEFINT a-z:RANDOMIZE TIME
80 hs=0
90 CLS:PEN 1:LOCATE 15,6:PRINT"DOCK  RAID"
100 PEN 3:LOCATE 9,11:PRINT"Croix  : bouger le vaisseau"
110 LOCATE 9,13:PRINT"Bouton : tirer"
120 PEN 2:LOCATE 9,18:PRINT"APPUYEZ SUR TIR POUR JOUER"
130 PEN 1:LOCATE 14,22:PRINT"RECORD";hs
140 IF (JOY(0) AND 48)<>0 THEN 140
150 IF (JOY(0) AND 48)=0 THEN 150
160 CLS:x=4:y=12:bx=0:s=0:v=3:ex=39:ey=INT(RND*18)+4
170 PEN 3:LOCATE 1,2:PRINT STRING$(40,154);
180 GOSUB 500
190 PEN 1:LOCATE x,y:PRINT CHR$(240);
200 WHILE v>0
210 FRAME:j=JOY(0):nx=x:ny=y
220 IF (j AND 1) AND y>3 THEN ny=y-1
230 IF (j AND 2) AND y<24 THEN ny=y+1
240 IF (j AND 4) AND x>1 THEN nx=x-1
250 IF (j AND 8) AND x<30 THEN nx=x+1
260 IF nx<>x OR ny<>y THEN LOCATE x,y:PRINT" ";:x=nx:y=ny:PEN 1:LOCATE x,y:PRINT CHR$(240);
270 IF bx=0 THEN IF (j AND 48) THEN bx=x+1:by=y:SOUND 1,60,4,12
280 IF bx=0 THEN 330
290 IF bx>x+1 THEN LOCATE bx-2,by:PRINT" ";
300 IF by=ey AND bx>=ex-1 THEN GOSUB 400:GOTO 330
310 IF bx>38 THEN LOCATE bx,by:PRINT" ";:bx=0:GOTO 330
320 PEN 3:LOCATE bx,by:PRINT CHR$(242);:bx=bx+2:IF bx>39 THEN LOCATE bx-2,by:PRINT" ";:bx=0
330 LOCATE ex,ey:PRINT" ";:ex=ex-1
340 IF ex<1 THEN v=v-1:SOUND 2,900,20,14:GOSUB 450:GOSUB 500
350 IF ex=x AND ey=y THEN v=v-1:SOUND 2,900,20,14:GOSUB 450:GOSUB 500
360 PEN 2:LOCATE ex,ey:PRINT CHR$(241);
370 WEND
380 IF s>hs THEN hs=s
390 PEN 2:LOCATE 16,12:PRINT"GAME OVER":FOR i=1 TO 1500:NEXT:GOTO 90
400 s=s+10:SOUND 1,200,10,14,0,0,8:LOCATE ex,ey:PRINT" ";:LOCATE MAX(1,bx-2),by:PRINT"   ";:bx=0
410 GOSUB 450:GOSUB 500:RETURN
450 LOCATE MAX(1,ex),ey:PRINT" ";:ex=39:ey=INT(RND*18)+4:PEN 1:LOCATE x,y:PRINT CHR$(240);:RETURN
500 PEN 1:LOCATE 1,1:PRINT"SCORE";s;TAB(17);"RECORD";hs;TAB(34);"VIES";v;:RETURN
`;
function dsk(files) {
  const T = 40, S = 9, disk = Buffer.alloc(T * S * 512, 0xe5);
  let block = 2, dir = 0;
  for (const [name, data] of files) {
    const [n, e] = name.split('.'), recs = Math.ceil(data.length / 128);
    if (recs > 128) throw Error('fichier trop long');
    const d = dir++ * 32; disk[d] = 0; disk.write(n.padEnd(8) + e.padEnd(3), d + 1, 'latin1');
    disk[d + 12] = disk[d + 13] = disk[d + 14] = 0; disk[d + 15] = recs; disk.fill(0, d + 16, d + 32);
    for (let o = 0, i = 0; o < data.length; o += 1024, i++) {
      disk[d + 16 + i] = block; data.copy(disk, block * 1024, o, o + 1024); block++;
    }
  }
  const h = Buffer.alloc(256); h.write('MV - CPCEMU Disk-File\r\nDisk-Info\r\nDOCK8BIT', 'latin1');
  h[0x30] = T; h[0x31] = 1; h.writeUInt16LE(256 + S * 512, 0x32);
  const parts = [h], ids = [0xc1, 0xc6, 0xc2, 0xc7, 0xc3, 0xc8, 0xc4, 0xc9, 0xc5];
  for (let t = 0; t < T; t++) {
    const th = Buffer.alloc(256); th.write('Track-Info\r\n', 'latin1');
    th[16] = t; th[20] = 2; th[21] = S; th[22] = 0x4e; th[23] = 0xe5;
    ids.forEach((id, i) => { const p = 24 + i * 8; th[p] = t; th[p + 2] = id; th[p + 3] = 2; th.writeUInt16LE(512, p + 6); });
    parts.push(th, ...ids.map(id => { const o = (t * S + (id - 0xc1)) * 512; return disk.subarray(o, o + 512); }));
  }
  return Buffer.concat(parts);
}
fs.writeFileSync(path.join(out, 'raid-cpc.dsk'),
  dsk([['DISC.BAS', Buffer.from(cpc.replace(/\n/g, '\r\n') + '\x1a', 'latin1')]]));

// ---------- ZX Spectrum : cassette TAP, BASIC tokenisé
const TOK = { 'RND':165,'INKEY$':166,'AT ':172,'TAB ':173,'INT ':186,'USR ':192,'STR$ ':193,'CHR$ ':194,'IN ':191,
  ' OR ':197,' AND ':198,'<=':199,'>=':200,'<>':201,' THEN ':203,' TO ':204,'BEEP ':215,'INK ':217,'PAPER ':218,
  'BRIGHT ':220,'BORDER ':231,'REM ':234,'FOR ':235,'GO TO ':236,'GO SUB ':237,'NEXT ':243,'POKE ':244,'PRINT ':245,
  'RUN':247,'RANDOMIZE':249,'IF ':250,'CLS':251,'RETURN':254,'LET ':241,'PAUSE ':242,'DATA ':228,'READ ':227,'STOP':226 };
const names = Object.keys(TOK).sort((a, b) => b.length - a.length);
function zxline(no, src) {
  const b = []; let q = false;
  for (let i = 0; i < src.length;) {
    if (src[i] === '"') { q = !q; b.push(34); i++; continue; }
    if (!q) {
      const g = src.slice(i).match(/^\{(\d+)\}/);
      const t = names.find(n => src.startsWith(n, i)); if (t) { b.push(TOK[t]); i += t.length; continue; }
      const m = src.slice(i).match(/^\d+/);
      if (m && !/[a-z]/.test(src[i - 1] || '')) { const v = +m[0]; b.push(...Buffer.from(m[0]), 14, 0, 0, v & 255, v >> 8, 0); i += m[0].length; continue; }
    } else { const g = src.slice(i).match(/^\{(\d+)\}/); if (g) { b.push(+g[1]); i += g[0].length; continue; } }
    b.push(src.charCodeAt(i++));
  }
  b.push(13); return Buffer.from([no >> 8, no & 255, b.length & 255, b.length >> 8, ...b]);
}
// {144}..{146} : caractères graphiques UDG
const zx = `10 BORDER 0:PAPER 0:INK 7:BRIGHT 1:CLS
20 FOR i=0 TO 23:READ a:POKE USR "a"+i,a:NEXT i
30 DATA 192,240,124,255,255,124,240,192
40 DATA 3,30,62,255,255,62,30,3
50 DATA 0,0,0,255,255,0,0,0
60 LET h=0:RANDOMIZE
90 CLS:PRINT AT 4,11;INK 6;"DOCK  RAID"
100 PRINT AT 9,3;INK 5;"Croix  : bouger le vaisseau"
110 PRINT AT 11,3;"Bouton : tirer"
120 PRINT AT 16,3;INK 2;"APPUYEZ SUR TIR POUR JOUER"
130 PRINT AT 20,11;INK 6;"RECORD ";h
150 IF IN 31<16 THEN GO TO 150
160 CLS:LET x=3:LET y=10:LET b=0:LET c=0:LET s=0:LET v=3:LET e=31:LET f=INT (RND*18)+3
180 GO SUB 500
200 LET j=IN 31:PRINT AT y,x;" "
210 LET k=j-32*INT (j/32):LET t=INT (k/16):LET k=k-16*t
220 IF k>=8 THEN LET k=k-8:IF y>2 THEN LET y=y-1
230 IF k>=4 THEN LET k=k-4:IF y<21 THEN LET y=y+1
240 IF k>=2 THEN LET k=k-2:IF x>0 THEN LET x=x-1
250 IF k>=1 THEN IF x<20 THEN LET x=x+1
260 PRINT AT y,x;INK 6;"{144}"
270 IF b=0 THEN IF t=1 THEN LET b=x+1:LET c=y:BEEP 1/99,30
280 IF b=0 THEN GO TO 330
290 PRINT AT c,b;" ":LET b=b+3
300 IF c=f THEN IF b>=e-1 THEN LET s=s+10:PRINT AT f,e;" ":BEEP 1/50,10:LET b=0:LET e=31:LET f=INT (RND*18)+3:GO SUB 500:GO TO 330
310 IF b>31 THEN LET b=0:GO TO 330
320 PRINT AT c,b;INK 5;"{146}"
330 PRINT AT f,e;" ":LET e=e-1
340 IF e<0 THEN LET v=v-1:BEEP 1/9,0:LET e=31:LET f=INT (RND*18)+3:GO SUB 500
350 IF e=x AND f=y THEN LET v=v-1:BEEP 1/9,0:LET e=31:LET f=INT (RND*18)+3:GO SUB 500
360 PRINT AT f,e;INK 2;"{145}"
370 IF v>0 THEN GO TO 200
380 IF s>h THEN LET h=s
390 PRINT AT 11,11;INK 2;"GAME OVER":PAUSE 100:GO TO 90
500 PRINT AT 0,0;INK 7;"SCORE ";s;TAB 11;"RECORD ";h;TAB 25;"VIES ";v:RETURN`;
const prog = Buffer.concat(zx.split('\n').map(l => { const m = l.match(/^(\d+) (.*)$/); return zxline(+m[1], m[2]); }));
const blk = (flag, d) => { let x = flag; for (const c of d) x ^= c; const b = Buffer.from([0, 0, flag, ...d, x]); b.writeUInt16LE(d.length + 2, 0); return b; };
const hd = Buffer.alloc(17); hd.write('DOCK RAID ', 1, 'latin1'); hd.writeUInt16LE(prog.length, 11); hd.writeUInt16LE(10, 13); hd.writeUInt16LE(prog.length, 15);
fs.writeFileSync(path.join(out, 'raid-zx.tap'), Buffer.concat([blk(0, hd), blk(255, prog)]));
console.log(fs.readdirSync(out));
