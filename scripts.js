/* Inline script */

'use strict';
const SaveEngine = (() => {
  const epoch = Date.UTC(2000,0,1), dayMs=86400000, capacity=0xffffff, minimumLength=0xB77, armyOffsets=[0x28,0x34,0x40];
  const countryCounter=0xB90, countryOffsets=Array.from({length:20},(_,i)=>0xC6C+12*i);
  const fields=Object.freeze([
    {key:'army',label:'Allied soldiers',offsets:armyOffsets,max:9999999},
    {key:'battles',label:'Battles fought',offsets:[0xB28],max:99999},
    {key:'wins',label:'Victories won',offsets:[0xB2C],max:99999},
    {key:'challenged',label:'Monarchs from afar challenged',offsets:[0xB30],max:capacity},
    {key:'defeated',label:'Monarchs from afar defeated',offsets:[0xB34],max:capacity},
    {key:'record',label:'Record army size',offsets:[0xB3C],max:0x7fffffff,word32:true},
    {key:'date',label:'Kingdom constructed on',offsets:[0xB40],max:capacity,date:true},
    {key:'visitors',label:'Visitors welcomed',offsets:[0xB74],max:capacity},
    {key:'castle',label:'Castle rank',offsets:[0x48],min:1,max:20,progress:true},
    {key:'countries',label:'Countries conquered',offsets:[countryCounter,...countryOffsets],min:0,max:20,progress:true}
  ]);
  function read24(bytes,n){return bytes[n]+bytes[n+1]*256+bytes[n+2]*65536;}
  function write24(bytes,n,v){bytes[n]=v&255;bytes[n+1]=(v>>>8)&255;bytes[n+2]=(v>>>16)&255;}
  function read32(bytes,n){return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(n,true);}
  function write32(bytes,n,v){new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).setUint32(n,v,true);}
  function knownLayout(bytes){return bytes instanceof Uint8Array&&bytes.length===0xE38&&read32(bytes,0)===0x44545845&&read32(bytes,4)===0x10001&&read32(bytes,8)===0xE18&&read32(bytes,0xE10)===0xE18;}
  function recordLimit(bytes){return knownLayout(bytes)?0x7fffffff:9999999;}
  function supportsProgress(bytes){
    if(!knownLayout(bytes)||read32(bytes,0x48)>19||read32(bytes,countryCounter)<1||read32(bytes,countryCounter)>21)return false;
    return read32(bytes,0xD54)===20&&countryOffsets.every((n,i)=>read32(bytes,n-8)===i&&read32(bytes,n-4)===1&&read32(bytes,n)<=1);
  }
  function slotOf(name){const match=/^mgBtl([01])(?: ?\(\d+\))?\.dat$/i.exec(name);if(!match)throw Error('Choose an original file named mgBtl0.dat or mgBtl1.dat.');return Number(match[1]);}
  function validate(bytes,name){if(!(bytes instanceof Uint8Array)||bytes.length<minimumLength||bytes.length>16*1024*1024)throw Error('Save is too short or unusually large. Export the individual Warrior’s Way file, not its container.');if(name)slotOf(name);}
  function read(bytes){
    validate(bytes);const supported=supportsProgress(bytes),values={};
    for(const f of fields){if(f.progress&&!supported)continue;values[f.key]=f.key==='castle'?read32(bytes,0x48)+1:f.key==='countries'?read32(bytes,countryCounter)-1:f.key==='record'&&knownLayout(bytes)?(read32(bytes,0xB3C)|0):f.offsets.reduce((a,n)=>a+read24(bytes,n),0);}
    return values;
  }
  function flagCount(bytes){return supportsProgress(bytes)?countryOffsets.reduce((a,n)=>a+read32(bytes,n),0):undefined;}
  function countriesMatch(bytes,n){return supportsProgress(bytes)&&read32(bytes,countryCounter)===n+1&&countryOffsets.every((o,i)=>read32(bytes,o)===(i<n?1:0));}
  function dateText(days){const d=new Date(epoch+days*dayMs);return Number.isFinite(d.getTime())&&d.getUTCFullYear()<=9999?d.toISOString().slice(0,10):'';}
  function dateDays(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Enter a complete date.');const t=Date.parse(value+'T00:00:00Z');if(!Number.isFinite(t)||t<epoch||new Date(t).toISOString().slice(0,10)!==value)throw Error('Date must be on or after 2000-01-01.');return (t-epoch)/dayMs;}
  function patch(bytes,edits){
    validate(bytes);const out=bytes.slice();
    for(const [key,val] of Object.entries(edits)){
      const f=fields.find(x=>x.key===key);
      if(!f||!Number.isInteger(val)||val<(f.min??0)||val>f.max||(f.date&&dateText(val)===''))throw Error('Invalid '+key+' value.');
      if(f.progress&&!supportsProgress(bytes))throw Error('This save layout is not supported for kingdom progress.');
      if(key==='record'){if(val>recordLimit(bytes))throw Error('Record values above 9,999,999 require the recognized EXTD layout.');if(knownLayout(bytes))write32(out,0xB3C,val);else write24(out,0xB3C,val);}
      else if(key==='castle')write32(out,0x48,val-1);
      else if(key==='countries'){write32(out,countryCounter,val+1);countryOffsets.forEach((n,i)=>write32(out,n,i<val?1:0));}
      else if(key==='army'){write24(out,armyOffsets[0],0);write24(out,armyOffsets[1],val);write24(out,armyOffsets[2],0);}
      else write24(out,f.offsets[0],val);
    }
    const after=read(out);
    for(const [key,val] of Object.entries(edits))if(after[key]!==val||(key==='countries'&&!countriesMatch(out,val)))throw Error('Round-trip verification failed.');
    return out;
  }
  function overwriteTarget(original,last,destination,name,slot,mode){
    validate(destination,name);
    if(slotOf(name)!==slot)throw Error('Choose the correct save slot: mgBtl'+slot+'.dat.');
    if(destination.length!==original.length)throw Error('The destination has a different size than the loaded save.');
    const matching=sameBytes(destination,original)||(last&&sameBytes(destination,last));
    if(mode==='original'&&!matching)throw Error('The original file has changed or a different file was selected. Reload it before overwriting, or explicitly choose a different destination.');
    if(mode==='different'&&!matching&&(!knownLayout(original)||!knownLayout(destination)))throw Error('A different destination must use the recognized EXTD layout.');
    return {matching:!!matching};
  }
  function sameBytes(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
  async function readSizedFile(handle,size){
    const file=await handle.getFile();if(file.size!==size)throw Error('Selected file has a different size than the loaded save.');
    return new Uint8Array(await file.arrayBuffer());
  }
  async function writeVerified(handle,expected,out){
    let stream,committed=false;
    try{
      // Acquire a writable stream immediately in the user's confirmation click.
      stream=await handle.createWritable({keepExistingData:false});
      const current=await readSizedFile(handle,expected.length);
      if(!sameBytes(current,expected))throw Error('The file changed since it was selected. No bytes were written. Cancel and reload the current file.');
      await stream.write(out);await stream.close();committed=true;
      const finished=await readSizedFile(handle,out.length);
      if(!sameBytes(finished,out))throw Error('The saved bytes differ from the edited bytes.');
    }catch(e){
      if(stream&&!committed)try{await stream.abort();}catch{}
      if(committed)throw Error('The file was written but verification failed. Restore your backup if needed. '+e.message);
      throw e;
    }
  }
  function diff(a,b){let count=0;const ranges=[];for(let i=0;i<a.length;i++){if(a[i]!==b[i]){count++;if(ranges.length&&ranges[ranges.length-1][1]===i-1)ranges[ranges.length-1][1]=i;else ranges.push([i,i]);}}return {count,ranges};}
  return {fields,read,patch,validate,diff,dateText,dateDays,read24,write24,read32,write32,minimumLength,slotOf,supportsProgress,flagCount,countriesMatch,knownLayout,recordLimit,sameBytes,writeVerified,overwriteTarget};
})();


/* Inline script */

'use strict';
if(location.protocol==='file:')document.querySelector('.offline').hidden=true;
const $=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString('en-US'),hex=n=>'0x'+n.toString(16).toUpperCase().padStart(4,'0');
const records=new Map(),lastWritten=new Map(),openingHandles=new Map();let selected=null,baseline={},edits={},demo=false,loadToken=0,overwriteJob=null,overwriteSlot=null,writing=false,picking=false;const invalid=new Set();
const canOverwrite=typeof window.showOpenFilePicker==='function'&&typeof HTMLDialogElement!=='undefined';
const pickerOptions=multiple=>({multiple,types:[{description:'Warrior’s Way save',accept:{'application/octet-stream':['.dat']}}],excludeAcceptAllOption:false});
$('readOnlyOpen').hidden=!canOverwrite;
$('readOnlyOpen').onclick=()=>$('file').click();
const sameBytes=SaveEngine.sameBytes;
const inputMap=new Map([['army',$('army')]]);
for(const f of SaveEngine.fields.filter(f=>f.key!=='army')){
  const wrap=document.createElement('div');wrap.className='field';
  const label=document.createElement('label');label.className='field-name';label.htmlFor='field-'+f.key;label.textContent=f.label;
  const input=document.createElement('input');input.id=label.htmlFor;input.type=f.date?'date':'number';input.disabled=true;
  if(f.date){input.min='2000-01-01';input.max='9999-12-31'}else{input.min=String(f.min??0);input.max=String(f.max);input.step='1';input.placeholder='—';}
  const hint=document.createElement('small');hint.textContent=f.date?'Date (YYYY-MM-DD)':f.max===0xffffff?'24-bit storage limit: 16,777,215':'Maximum: '+fmt(f.max);
  if(f.key==='record'){hint.id='recordHint';hint.textContent='Up to 2,147,483,647 on the recognized layout.';}
  if(f.progress){
    hint.textContent=f.key==='castle'?'Ranks 1–20':'Updates the displayed count and country flags.';
    const button=document.createElement('button');button.id=f.key==='castle'?'maxCastle':'maxCountries';button.textContent=f.key==='castle'?'Max castle':'Conquer all 20';button.disabled=true;button.onclick=()=>{input.value=String(f.max);validateField(f)};
    wrap.append(label,input,hint,button);$('progressFields').append(wrap);
  }else{wrap.append(label,input,hint);$('fields').append(wrap);}
  inputMap.set(f.key,input);
}
function status(text,warn=false){const el=$('importStatus');el.textContent=text;el.hidden=!text;el.classList.toggle('warn',warn);}
function overwriteStatus(text,warn=false){const el=$('overwriteStatus');el.textContent=text;el.hidden=!text;el.classList.toggle('warn',warn);}
function filename(slot){return 'mgBtl'+slot+'.dat';}
function slotKeys(){return [...records.keys()].sort();}
function display(f,n){return n===undefined?'Unavailable':f.date?(SaveEngine.dateText(n)||'Unrecognized date'):fmt(n);}
function select(slot){selected=slot;baseline=records.has(slot)?SaveEngine.read(records.get(slot)):{};edits={};invalid.clear();updateInputs();render();}
function updateInputs(){
  for(const f of SaveEngine.fields){const e=inputMap.get(f.key),n=baseline[f.key];e.disabled=selected===null||f.progress;e.value=n===undefined?'':f.date?SaveEngine.dateText(n):String(n);e.classList.remove('invalid','changed');e.removeAttribute('aria-invalid');}
}
function targetSlots(){return selected===null?[]:$('applyBoth').checked&&records.size===2?slotKeys():[selected];}
function progressAvailable(){const targets=targetSlots();return targets.length>0&&targets.every(s=>SaveEngine.supportsProgress(records.get(s)));}
function currentRecordLimit(){const slots=targetSlots();return slots.length?Math.min(...slots.map(s=>SaveEngine.recordLimit(records.get(s)))):0x7fffffff;}
function validateField(f){
  const el=inputMap.get(f.key);if(el.disabled)return;let v;try{
    if(f.date)v=SaveEngine.dateDays(el.value);else{if(!/^\d+$/.test(el.value))throw Error();v=Number(el.value);if(!Number.isInteger(v)||v<(f.min??0)||v>(f.key==='record'?currentRecordLimit():f.max))throw Error();}
    invalid.delete(f.key);el.classList.remove('invalid');el.removeAttribute('aria-invalid');if(v===baseline[f.key]&&!(f.key==='countries'&&targetSlots().some(s=>!SaveEngine.countriesMatch(records.get(s),v))))delete edits[f.key];else edits[f.key]=v;el.classList.toggle('changed',Object.hasOwn(edits,f.key));
  }catch{invalid.add(f.key);delete edits[f.key];el.classList.add('invalid');el.setAttribute('aria-invalid','true');el.classList.remove('changed');}
  render();
}
for(const f of SaveEngine.fields)inputMap.get(f.key).addEventListener('input',()=>validateField(f));
$('maxArmy').onclick=()=>{if(selected!==null){$('army').value='9999999';validateField(SaveEngine.fields[0]);}};
$('reset').onclick=()=>select(selected);
$('applyBoth').onchange=render;
$('maxKingdom').onclick=()=>{
 if(!progressAvailable())return;
 for(const key of ['army','castle','countries']){const f=SaveEngine.fields.find(x=>x.key===key);inputMap.get(key).value=String(f.max);validateField(f);}
};
function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function render(){
  const recordMax=currentRecordLimit();$('field-record').max=String(recordMax);$('recordHint').textContent=recordMax===0x7fffffff?'Signed 32-bit maximum: 2,147,483,647.':'Normal limit: 9,999,999 (unrecognized layout).';
  $('recordWarning').hidden=!(Number($('field-record').value)>9999999||Number($('field-record').value)<0);
  const has=selected!==null,available=progressAvailable(),allowed=available;
  $('progressStatus').textContent=!has?'Load your save to check whether kingdom progress is supported.':available?'Recognized kingdom layout. Review your current values below.':'Progress editing is unavailable for at least one selected save copy.';
  if(available){const discrepancies=targetSlots().filter(s=>!SaveEngine.countriesMatch(records.get(s),SaveEngine.read(records.get(s)).countries));if(discrepancies.length)$('progressStatus').textContent='Country counter and conquest flags differ in '+discrepancies.map(s=>filename(s)).join(', ')+'. The displayed count is read from the in-game counter. Edit the country count to synchronize both.';}
  for(const f of SaveEngine.fields.filter(f=>f.progress)){
    const e=inputMap.get(f.key);e.disabled=!allowed;
    if(!allowed){delete edits[f.key];invalid.delete(f.key);e.value=baseline[f.key]===undefined?'':String(baseline[f.key]);e.classList.remove('invalid','changed');e.removeAttribute('aria-invalid');}
  }
  $('maxCastle').disabled=!allowed;$('maxCountries').disabled=!allowed;$('maxKingdom').disabled=!allowed;
  const dirty=Object.keys(edits),targets=targetSlots(),canExport=has&&!demo&&dirty.length>0&&invalid.size===0;
  $('fileCount').textContent=records.size?records.size+' of 2 files':'No files';
  $('clear').disabled=!has;$('maxArmy').disabled=!has;$('reset').disabled=!has||(!dirty.length&&!invalid.size);
  $('sampleNote').hidden=!demo;$('modeLabel').textContent=demo?'Sample mode':has?'Editing '+filename(selected):'Waiting for save';$('modeLabel').classList.toggle('ready',has&&!demo);
  $('armyValue').textContent=!has?'—':invalid.has('army')?'Invalid':fmt(edits.army??baseline.army);
  $('applyBothRow').hidden=records.size!==2;$('compare').hidden=true;
  if(records.size===2){const a=SaveEngine.read(records.get(0)),b=SaveEngine.read(records.get(1)),d=SaveEngine.fields.filter(f=>a[f.key]!==b[f.key]);if(d.length){$('compare').hidden=false;$('compare').textContent='Copies differ in '+d.length+' field(s). Only the changed fields are applied to each selected file; other data remains intact.';}}
  $('fileList').replaceChildren();
  for(const s of slotKeys()){
    const row=document.createElement('div');row.className='file-item'+(s===selected?' active':'');
    const radio=document.createElement('input');radio.type='radio';radio.name='slot';radio.checked=s===selected;radio.id='slot-'+s;radio.setAttribute('aria-label','Edit '+filename(s));radio.onchange=()=>{if((dirty.length||invalid.size)&&!confirm('Discard pending edits and switch to the other save copy?')){render();return;}select(s);};
    const label=document.createElement('label');label.className='grow';label.htmlFor=radio.id;
    const title=document.createElement('strong');title.textContent=filename(s);const info=document.createElement('small');info.textContent=(demo?'Simulated · ':'')+fmt(records.get(s).length)+' bytes'+(openingHandles.has(s)?' · direct access':'');label.append(title,info);
    const backup=document.createElement('button');backup.textContent='Backup';backup.disabled=demo;backup.title='Download original '+filename(s);backup.onclick=()=>download(records.get(s),filename(s));row.append(radio,label,backup);$('fileList').append(row);
  }
  $('validity').hidden=!invalid.size;$('validity').textContent=invalid.size?'Correct the highlighted value(s) before exporting.':'';
  const summary=$('changes');summary.hidden=!has||!dirty.length||invalid.size>0;summary.replaceChildren();
  const exportButtons=$('exports');exportButtons.replaceChildren();
  if(!has||demo){const b=document.createElement('button');b.className='primary';b.disabled=true;b.textContent=demo?'Sample cannot export':'Download edited save';exportButtons.append(b)}
  else for(const s of targets){const b=document.createElement('button');b.className='primary';b.textContent='Download '+filename(s);b.disabled=!canExport;b.onclick=()=>{try{const out=SaveEngine.patch(records.get(s),edits);download(out,filename(s));status('Downloaded edited '+filename(s)+'. Keep the original backup.');}catch(e){status(e.message,true)}};exportButtons.append(b);if(canOverwrite){const o=document.createElement('button');o.className='overwrite-btn';o.textContent='Overwrite '+filename(s)+'…';o.disabled=!canExport||writing||picking;o.onclick=()=>chooseOverwrite(s);exportButtons.append(o);}}
  $('overwriteHelp').hidden=!has||demo;$('overwriteHelp').textContent=canOverwrite?'Overwrite the original file or choose another destination. If you dragged in a file, reselect it once for direct access.':'Direct overwrite is unavailable in this browser. Use Chrome or Edge, or download and replace the files manually.';
  $('exportHint').textContent=!has?'Load your original save to begin.':demo?'Load your real save file to export.':!dirty.length?'Change at least one field to enable download.':invalid.size?'Fix invalid fields first.':'Download edited copies or explicitly choose overwrite.';
  if(!summary.hidden){
    const title=document.createElement('h3');title.textContent='Pending changes';summary.append(title);
    const list=document.createElement('ul');for(const f of SaveEngine.fields.filter(f=>Object.hasOwn(edits,f.key))){const li=document.createElement('li');li.textContent=f.label+': '+display(f,baseline[f.key])+' → '+display(f,edits[f.key]);list.append(li)}summary.append(list);
    const details=document.createElement('p');details.className='fineprint';
    try{details.textContent=targets.map(s=>{const before=records.get(s),after=SaveEngine.patch(before,edits),diff=SaveEngine.diff(before,after);return filename(s)+': '+diff.count+' byte(s) changed.'}).join('  ')+(Object.hasOwn(edits,'army')?' Army distribution is updated across three fields.':'');summary.append(details)}catch(e){$('validity').hidden=false;$('validity').textContent=e.message;exportButtons.querySelectorAll('button').forEach(x=>x.disabled=true)}
  }
}
function showOverwriteChoices(){
  overwriteJob=null;$('overwriteTitle').textContent='Where do you want to overwrite?';
  $('overwriteChoice').hidden=false;$('overwriteConfirm').hidden=true;
  $('overwriteError').hidden=true;$('backupConfirmed').checked=false;$('confirmOverwrite').disabled=true;
  $('targetSlotLabel').textContent='Save changes to '+filename(overwriteSlot)+'.';
  $('originalAccessHint').textContent=openingHandles.has(overwriteSlot)?'The originally opened file is already available.':'The browser needs you to reselect the original file because it was loaded without direct access.';
}
function chooseOverwrite(slot){
  if(!canOverwrite||picking||writing||demo||invalid.size||!Object.keys(edits).length||!targetSlots().includes(slot))return;
  overwriteSlot=slot;overwriteStatus('');showOverwriteChoices();$('overwriteDialog').showModal();
}
async function selectOverwriteTarget(mode){
  if(overwriteSlot===null||picking||writing)return;
  picking=true;$('overwriteOriginal').disabled=true;$('overwriteDifferent').disabled=true;$('cancelOverwrite').disabled=true;$('overwriteError').hidden=true;
  try{
    const slot=overwriteSlot,original=records.get(slot),out=SaveEngine.patch(original,edits);
    let handle=mode==='original'?openingHandles.get(slot):null;
    if(!handle){const chosen=await window.showOpenFilePicker(pickerOptions(false));if(chosen.length!==1)return;handle=chosen[0];}
    // If the supposedly different file is actually the original, keep the stale-file guard.
    const originalHandle=openingHandles.get(slot);
    if(mode==='different'&&originalHandle&&typeof handle.isSameEntry==='function'&&await handle.isSameEntry(originalHandle))mode='original';
    const file=await handle.getFile();if(file.size!==original.length)throw Error('Selected file has a different size than the loaded save.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const {matching}=SaveEngine.overwriteTarget(original,lastWritten.get(slot),bytes,file.name,slot,mode);
    overwriteJob={slot,handle,name:file.name,expected:bytes,out,original,mode};
    $('overwriteTitle').textContent='Are you sure?';$('overwriteChoice').hidden=true;$('overwriteConfirm').hidden=false;
    $('overwriteDetails').textContent='Replace '+file.name+' with the edited save? '+SaveEngine.diff(bytes,out).count+' byte(s) will change.'+(mode==='different'&&!matching?' This replaces the destination’s entire save with the edited loaded file, not just the edited fields.':'');
    $('backupConfirmed').checked=false;$('confirmOverwrite').disabled=true;
  }catch(e){if(e.name!=='AbortError'){$('overwriteError').textContent=e.message;$('overwriteError').hidden=false;}}
  finally{picking=false;$('overwriteOriginal').disabled=false;$('overwriteDifferent').disabled=false;$('cancelOverwrite').disabled=false;}
}
$('overwriteOriginal').onclick=()=>selectOverwriteTarget('original');
$('overwriteDifferent').onclick=()=>selectOverwriteTarget('different');
$('backOverwrite').onclick=()=>{if(!writing)showOverwriteChoices();};
$('backupConfirmed').onchange=()=>{$('confirmOverwrite').disabled=!$('backupConfirmed').checked||writing;};
$('dialogBackup').onclick=()=>{if(overwriteJob&&!writing)download(overwriteJob.expected,'original-'+overwriteJob.name);};
$('cancelOverwrite').onclick=()=>{if(!writing&&!picking)$('overwriteDialog').close();};
$('overwriteDialog').addEventListener('cancel',e=>{if(writing||picking)e.preventDefault();});
$('overwriteDialog').addEventListener('close',()=>{overwriteJob=null;overwriteSlot=null;});
$('confirmOverwrite').onclick=async()=>{
  if(!overwriteJob||!$('backupConfirmed').checked||writing)return;
  const job=overwriteJob;
  writing=true;$('confirmOverwrite').disabled=true;$('cancelOverwrite').disabled=true;$('backOverwrite').disabled=true;$('dialogBackup').disabled=true;$('backupConfirmed').disabled=true;$('overwriteError').hidden=true;
  try{
    await SaveEngine.writeVerified(job.handle,job.expected,job.out);
    if(job.mode==='original'){lastWritten.set(job.slot,job.out.slice());openingHandles.set(job.slot,job.handle);}
    $('overwriteDialog').close();overwriteStatus('Overwrote and verified '+job.name+'. Your original loaded save is still available via Backup.');
  }catch(e){
    $('overwriteError').textContent=e.message;$('overwriteError').hidden=false;
  }finally{writing=false;$('cancelOverwrite').disabled=false;$('backOverwrite').disabled=false;$('dialogBackup').disabled=false;$('backupConfirmed').disabled=false;$('confirmOverwrite').disabled=!$('backupConfirmed').checked;render();}
};
async function openWithHandles(){
  if(!canOverwrite||picking||writing)return;
  picking=true;
  try{
    const handles=await window.showOpenFilePicker(pickerOptions(true));
    const files=await Promise.all(handles.map(h=>h.getFile()));
    if(files.length)await loadFiles(files,handles);
  }catch(e){if(e.name!=='AbortError')status('Direct file access unavailable: '+e.message+' Use Open without direct file access.',true);}
  finally{picking=false;render();}
}
$('drop').addEventListener('click',e=>{if(canOverwrite&&e.target!==$('file')){e.preventDefault();openWithHandles();}});
async function loadFiles(files,handles=[]){
 if((Object.keys(edits).length||invalid.size)&&!confirm('Discard pending edits and load the selected files?'))return;
 const token=++loadToken;const loaded=new Map(),problems=[],loadedHandles=new Map();
 for(const [i,file] of files.entries()){
   try{if(file.size>16*1024*1024)throw Error('File too large.');const b=new Uint8Array(await file.arrayBuffer());SaveEngine.validate(b,file.name);const s=SaveEngine.slotOf(file.name);if(loaded.has(s))throw Error('More than one copy for this slot was selected. Choose a single backup generation.');loaded.set(s,b);if(handles[i])loadedHandles.set(s,handles[i]);}catch(e){problems.push(file.name+': '+e.message)}
 }
 if(token!==loadToken)return;
 if(!loaded.size){status(problems.join(' ')||'No files selected.',true);return}
 overwriteStatus('');if(demo){records.clear();openingHandles.clear();}demo=false;
 for(const [s,b] of loaded){records.set(s,b);lastWritten.delete(s);openingHandles.delete(s);if(loadedHandles.has(s))openingHandles.set(s,loadedHandles.get(s));}
 $('applyBoth').checked=true;select(slotKeys()[0]);status('Loaded '+loaded.size+' save file(s). Verify the displayed values against your game.'+(problems.length?' '+problems.join(' '):''),problems.length>0);
}
$('file').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)loadFiles(files);};
for(const name of ['dragenter','dragover'])$('drop').addEventListener(name,e=>{e.preventDefault();$('drop').classList.add('drag')});
for(const name of ['dragleave','drop'])$('drop').addEventListener(name,e=>{e.preventDefault();$('drop').classList.remove('drag');if(name==='drop'&&e.dataTransfer.files.length)loadFiles(Array.from(e.dataTransfer.files))});
$('demo').onclick=()=>{
 if(records.size&&!confirm('Replace the current files with a simulated sample? Your originals will not be touched.'))return;
 ++loadToken;overwriteStatus('');records.clear();lastWritten.clear();openingHandles.clear();demo=true;const b=new Uint8Array(0xE38);SaveEngine.write32(b,0,0x44545845);SaveEngine.write32(b,4,0x10001);SaveEngine.write32(b,8,0xE18);SaveEngine.write32(b,0xE10,0xE18);SaveEngine.write32(b,0xB90,1);
 for(let i=0;i<=20;i++){const n=0xC64+i*12;SaveEngine.write32(b,n,i);SaveEngine.write32(b,n+4,i<20?1:0);} SaveEngine.write24(b,0x28,1200);SaveEngine.write24(b,0x34,2300);SaveEngine.write24(b,0x40,1500);
 const sample=SaveEngine.patch(b,{battles:37,wins:29,challenged:12,defeated:9,record:6500,date:SaveEngine.dateDays('2023-05-01'),visitors:18,castle:5,countries:7});
 records.set(0,sample);records.set(1,sample.slice());$('applyBoth').checked=true;select(0);status('Try editing the army, castle or countries; no real save is modified.');
};
$('clear').onclick=()=>{if((Object.keys(edits).length||invalid.size)&&!confirm('Clear loaded files and pending changes?'))return;++loadToken;overwriteStatus('');records.clear();lastWritten.clear();openingHandles.clear();demo=false;select(null);status('')};
updateInputs();render();


/* Inline script */
import("https://warriors-way-save-editor-18tykc.mystictoad4096.chatgpt.site/_sites/dispatch-assets/sites-widget.js").then((widget)=>{widget.mountAutoSiteWidget({"kind":"auto","shareAction":{"kind":"inline","origin":"https://oai-toolbar.mystictoad4096.chatgpt.site"},"viewerRemixEnabled":false,"invitationBanner":true,"mobileEnabled":false,"environment":"production","chatgptOrigin":"https://chatgpt.com","locale":"en-US","accountId":"personal","projectId":"appgprj_6b2852a8f1208191b63f87e95f275650","projectTitle":"Warrior's Way Save Editor"},"ebf4cce9fe1851bebe6ee1eab28c0e0e");}).catch(()=>{});