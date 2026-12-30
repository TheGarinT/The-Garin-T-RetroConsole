// node test/core.js cpc|zx fichier sortie.png [frames] [scenario "frame:joy:mask" ...]
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
(async()=>{
 const [,,sys,file,out,n='600',...ev]=process.argv;
 const M=await require(path.resolve('www/'+sys+'.js'))({wasmBinary:fs.readFileSync('www/'+sys+'.wasm')});
 const c=(f,r,t=[],a=[])=>M.ccall(f,r,t,a);
 const opt=(k,v)=>c('fe_opt',null,['string','string'],[k,v]);
 M.FS.mkdir('/sys');
 if(process.env.V)c('fe_verbose',null,['number'],[1]);
 if(sys=='cpc'){for(const [k,v] of Object.entries({cap32_model:'6128',cap32_ram:'128',cap32_gfx_colors:'16bit',cap32_retrojoy0:'auto',cap32_retrojoy1:'joystick_port2',cap32_db_mapkeys:'disabled',cap32_scr_tube:'color',cap32_scr_crop:'disabled',cap32_scr_intensity:'10',cap32_lang_layout:'english',cap32_keyboard_transparency:'disabled',cap32_lightgun_input:'disabled',cap32_lightgun_show:'disabled'}))opt(k,v);opt('cap32_combokey','disabled');opt('cap32_autorun','enabled');opt('cap32_statusbar','disabled');opt('cap32_floppy_sound','disabled');opt('cap32_tape_fastload','maximum');}
 else {opt('fuse_auto_machine','enabled');opt('fuse_size_border','small');opt('fuse_machine',process.env.MACHINE||'Spectrum 48K');}
 for(const o of (process.env.OPTS||'').split(',').filter(Boolean))opt(...o.split('='));
 c('fe_init');
 if(sys=='cpc'){c('fe_device',null,['number','number'],[0,1])}else{c('fe_device',null,['number','number'],[0,0x201]);c('fe_device',null,['number','number'],[1,0])}
 let p=''; if(file!='-'){p='/'+path.basename(file);M.FS.writeFile(p,fs.readFileSync(file));}
 console.log('load',c('fe_load','number',['string'],[p]),'rate',c('fe_rate','number'),'fps',c('fe_fps','number'));
 if(sys=='zx'){c('fe_device',null,['number','number'],[0,0x201])}
 const E=ev.map(e=>e.split(':'));let aud=0,peak=0,ff=0,t=process.hrtime.bigint();
 for(let i=0;i<+n;i++){for(const e of E)if(+e[0]==i){
   if(e[1]=='joy')c('fe_joy',null,['number','number'],[0,+e[2]]);
   if(e[1]=='key')c('fe_key',null,['number','number'],[+e[2],+e[3]]);
   if(e[1]=='save'){global.st=c('fe_save','number');const q=c('fe_state','number',['number'],[global.st]);global.sb=M.HEAPU8.slice(q,q+global.st);console.log('save',global.st)}
   if(e[1]=='restore'){const q=c('fe_state','number',['number'],[global.st]);M.HEAPU8.set(global.sb,q);console.log('restore',c('fe_restore','number',['number'],[global.st]))}
   if(e[1]=='shot')shot(out.replace('.png','-'+i+'.png'));
  }
  c('fe_frame');const an=c('fe_audn','number');aud+=an;ff+=c('fe_fast','number');const ap=c('fe_aud','number')>>1;for(let k=0;k<an*2;k++)peak=Math.max(peak,Math.abs(M.HEAP16[ap+k]));}
 console.log('ms/frame',Number(process.hrtime.bigint()-t)/1e6/n,'audio/frame',aud/n,'peak',peak,'fast',ff);
 function shot(o){const w=c('fe_w','number'),h=c('fe_h','number'),q=c('fe_pix','number');
 execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-i','-',o],{input:Buffer.from(M.HEAPU8.slice(q,q+w*h*4))});console.log(o,w,h)}
 shot(out);
})().catch(e=>{console.error(e);process.exit(1)});
