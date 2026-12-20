import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync('index.html','utf8'),blocks=[...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)];
assert.equal(blocks.length,2);for(const b of blocks)new vm.Script(b[1]);
const E=vm.runInThisContext(blocks[0][1]+'\nSaveEngine');
const sample=new Uint8Array(0xC20).fill(0xAC);
E.write24(sample,0x28,1200);E.write24(sample,0x34,2300);E.write24(sample,0x40,1500);
assert.equal(E.read(sample).army,5000);
const original=sample.slice(),values={army:9999999,battles:99999,wins:120,challenged:12,defeated:9,record:9999999,date:E.dateDays('2024-02-29'),visitors:100};
const result=E.patch(sample,values);
assert.deepEqual(E.read(result),values);
assert.deepEqual(sample,original);
assert.equal(E.read24(result,0x28),0);assert.equal(E.read24(result,0x40),0);
assert.equal(E.read24(result,0x34),9999999);
const allowed=new Set(E.fields.flatMap(f=>f.offsets.flatMap(n=>[n,n+1,n+2])));
for(let i=0;i<sample.length;i++)if(!allowed.has(i))assert.equal(sample[i],result[i]);
assert.equal(E.dateText(values.date),'2024-02-29');assert.equal(E.dateDays('2000-01-01'),0);assert.throws(()=>E.dateDays('2023-02-29'));assert.throws(()=>E.dateDays('1999-12-31'));assert.throws(()=>E.patch(sample,{army:10000000}));assert.throws(()=>E.patch(sample,{battles:100000}));
assert.throws(()=>E.validate(new Uint8Array(16),'mgBtl0.dat'));assert.throws(()=>E.validate(sample,'meet.dat'));assert.doesNotThrow(()=>E.validate(sample,'mgBtl1.dat'));
const other=sample.slice();other[0x100]=17;const modified=E.patch(other,{army:777});assert.equal(modified[0x100],17);assert.equal(E.read(modified).army,777);
assert.equal(E.diff(sample,E.patch(sample,{})).count,0);
console.log('PASS: syntax, all 8 fields, split army, date, bounds, file checks, original preservation, copy-specific patching.');
const kingdom=new Uint8Array(0xE38);
for(const [offset,value] of [[0,0x44545845],[4,0x10001],[8,0xE18],[0xE10,0xE18],[0xE24,0x3ff],[0x48,4],[0xB90,8]])E.write32(kingdom,offset,value);
for(let i=0;i<=20;i++){const n=0xC64+12*i;E.write32(kingdom,n,i);E.write32(kingdom,n+4,i<20?1:0);E.write32(kingdom,n+8,i<7?1:0);}
assert(E.supportsProgress(kingdom));
assert.equal(E.read(kingdom).castle,5);assert.equal(E.read(kingdom).countries,7);
assert.equal(E.read(sample).castle,undefined);
const progressOffsets=new Set(E.fields.filter(f=>f.progress).flatMap(f=>f.offsets.flatMap(n=>[n,n+1,n+2,n+3])));
function verifyProgress(before,castle,countries){
 const snapshot=before.slice(),after=E.patch(before,{castle,countries});
 assert.equal(E.read(after).castle,castle);assert.equal(E.read(after).countries,countries);assert(E.supportsProgress(after));assert.deepEqual(before,snapshot);
 assert.equal(E.read32(after,0x48),castle-1);assert.equal(E.read32(after,0xB90),countries+1);assert(E.countriesMatch(after,countries));
 for(let i=0;i<20;i++)assert.equal(E.read32(after,0xC6C+12*i),i<countries?1:0);
 for(let i=0;i<before.length;i++)if(!progressOffsets.has(i))assert.equal(after[i],before[i]);
 return after;
}
verifyProgress(kingdom,20,20);verifyProgress(kingdom,6,8);verifyProgress(kingdom,1,0);
for(const bad of [{castle:0},{castle:21},{castle:1.5},{countries:-1},{countries:21}])assert.throws(()=>E.patch(kingdom,bad));
assert.throws(()=>E.patch(sample,{castle:6}));
for(const [offset,value] of [[0,0],[0xC64,99],[0xC68,0],[0xC6C,2],[0x48,20],[0xD54,21],[0xE10,0],[0xB90,0],[0xB90,22]]){
 const malformed=kingdom.slice();E.write32(malformed,offset,value);assert(!E.supportsProgress(malformed));assert.throws(()=>E.patch(malformed,{countries:20}));
}
assert.equal(E.slotOf('mgBtl0(2).dat'),0);assert.equal(E.slotOf('mgBtl1 (2).dat'),1);
assert.throws(()=>E.slotOf('mgBtl2.dat'));
const mismatched=kingdom.slice();for(let i=0;i<20;i++)E.write32(mismatched,0xC6C+12*i,1);
assert.equal(E.read(mismatched).countries,7);assert.equal(E.flagCount(mismatched),20);assert(!E.countriesMatch(mismatched,7));
assert(E.countriesMatch(E.patch(mismatched,{countries:7}),7));assert(E.countriesMatch(E.patch(mismatched,{countries:8}),8));
assert.equal(E.flagCount(E.patch(mismatched,{castle:6})),20);
console.log('PASS: reads actual progression count even if existing flags disagree; country edit synchronizes flags and counter.');
console.log('PASS: kingdom signature, rank 1–20, 20 conquest flags, limits, malformed layout, backup filename support, untouched bytes.');
// Full-width record size is experimental and only enabled on recognized layouts.
assert.equal(E.recordLimit(kingdom),2147483647);
assert.equal(E.recordLimit(sample),9999999);
assert.throws(()=>E.patch(sample,{record:2000000000}));
for(const record of [0,9999999,16777215,2000000000,2147483647]){
 const before=kingdom.slice(),after=E.patch(kingdom,{record});
 assert.equal(E.read32(after,0xB3C),record);assert.equal(E.read(after).record,record);
 assert.deepEqual(kingdom,before);
 for(let i=0;i<before.length;i++)if(i<0xB3C||i>0xB3F)assert.equal(after[i],before[i]);
}
for(const record of [-1,2147483648,4294967295,4294967296,1.5,Infinity])assert.throws(()=>E.patch(kingdom,{record}));
console.log('PASS: 2 billion, signed 32-bit boundary, overflow rejection, other bytes unchanged.');
// Browser file handles are simulated here; exercise write, stale file, denied permission,
// write failure, and readback mismatch without modifying real user files.
function fakeHandle(initial,{deny=false,writeFails=false,corrupt=false}={}){
 let disk=initial.slice(),pending,aborted=false,committed=false;
 return {
  async getFile(){return {size:disk.length,arrayBuffer:async()=>disk.slice().buffer}},
  async createWritable(){if(deny)throw Error('Permission denied');return {
    async write(buf){if(writeFails)throw Error('write failed');pending=buf.slice()},
    async close(){disk=pending;committed=true;if(corrupt)disk[0]^=1},
    async abort(){aborted=true;pending=undefined}
  }},
  state(){return {disk,aborted,committed}}
 };
}
const before=kingdom.slice(),out=E.patch(before,{record:2000000000});
let handle=fakeHandle(before);await E.writeVerified(handle,before,out);
assert.deepEqual(handle.state().disk,out);assert(handle.state().committed);
let stale=before.slice();stale[0x50]^=1;handle=fakeHandle(stale);
await assert.rejects(E.writeVerified(handle,before,out),/changed since/);assert.deepEqual(handle.state().disk,stale);assert(handle.state().aborted);assert(!handle.state().committed);
handle=fakeHandle(before,{deny:true});await assert.rejects(E.writeVerified(handle,before,out),/Permission denied/);assert.deepEqual(handle.state().disk,before);
handle=fakeHandle(before,{writeFails:true});await assert.rejects(E.writeVerified(handle,before,out),/write failed/);assert(handle.state().aborted);assert.deepEqual(handle.state().disk,before);
handle=fakeHandle(before,{corrupt:true});await assert.rejects(E.writeVerified(handle,before,out),/verification failed/);assert(handle.state().committed);
console.log('PASS: overwrite success, stale-file refusal, denied permission, abort on write failure, readback verification.');

const neg=kingdom.slice();E.write32(neg,0xB3C,0xffffffff);assert.equal(E.read(neg).record,-1);assert.equal(E.read(E.patch(neg,{record:2147483647})).record,2147483647);
const alt=kingdom.slice();alt[0x50]=123;
assert(E.overwriteTarget(kingdom,null,kingdom,'mgBtl0.dat',0,'original').matching);
assert.throws(()=>E.overwriteTarget(kingdom,null,alt,'mgBtl0.dat',0,'original'));
assert(E.overwriteTarget(kingdom,alt,alt,'mgBtl0.dat',0,'original').matching);
assert(!E.overwriteTarget(kingdom,null,alt,'mgBtl0(2).dat',0,'different').matching);
assert.throws(()=>E.overwriteTarget(kingdom,null,alt,'mgBtl1.dat',0,'different'));
assert.throws(()=>E.overwriteTarget(kingdom,null,sample,'mgBtl0.dat',0,'different'));
const unknown=kingdom.slice();unknown[0]=0;assert.throws(()=>E.overwriteTarget(kingdom,null,unknown,'mgBtl0.dat',0,'different'));
console.log('PASS: signed negative display, positive limit, original target safety, validated alternate destination.');
