const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
module.exports=async function iso(browser,base){
  const p=await browser.newPage({viewport:{width:1400,height:840}}),errors=[];
  p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.goto(base+'/?atlas');
    await p.waitForSelector('#art canvas');
    assert.equal(await p.locator('nav button').count(),23);
    await p.screenshot({path:'diagnostics/atlas.png'});
    const result=p.waitForEvent('download',{timeout:45000});
    await p.click('#allPng');
    const file=await (await result).path();
    execFileSync('unzip',['-t',file]);
    const data=JSON.parse(execFileSync('unzip',['-p',file,'atlas.json']).toString());
    assert.equal(data.sheets.flatMap(s=>s.frames).length,344);
    assert.equal(data.sheets.length,23);
    console.log('ISO atlas '+data.count+' frames ZIP bytes='+fs.statSync(file).size);
    await p.click('#back');
    await p.waitForSelector('#launch:enabled');
    assert(await p.isChecked('#iso'));
    await p.click('#launch');
    await p.waitForTimeout(300);
    await p.screenshot({path:'diagnostics/quarantine.png'});
    const jpg=await p.evaluate(()=>{
      const out=document.createElement('canvas');out.width=800;out.height=480;
      out.getContext('2d').drawImage(document.querySelector('main > canvas'),0,0,800,480);
      return out.toDataURL('image/jpeg',.65).split(',')[1];
    });
    for(let i=0;i<jpg.length;i+=3200)console.log('ISOJPEG '+jpg.slice(i,i+3200));
    await p.keyboard.press('Escape');
    await p.click('#touchSettings summary');
    await p.uncheck('#iso');await p.reload();
    await p.waitForSelector('#launch:enabled');
    assert(!await p.isChecked('#iso'));
    assert.deepEqual(errors,[]);
  }finally{await p.close()}
};
