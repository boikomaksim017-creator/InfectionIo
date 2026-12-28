const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
module.exports=async function iso(browser,base){
  const p=await browser.newPage({viewport:{width:1400,height:840}}),errors=[];
  p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.goto(base+'/?atlas');
    await p.waitForSelector('#art canvas');
    assert.equal(await p.locator('nav button').count(),42);
    await p.screenshot({path:'diagnostics/atlas.png'});
    const result=p.waitForEvent('download',{timeout:45000});
    await p.click('#allPng');
    const file=await (await result).path();
    execFileSync('unzip',['-t',file]);
    const data=JSON.parse(execFileSync('unzip',['-p',file,'atlas.json']).toString());
    assert.equal(data.sheets.flatMap(s=>s.frames).length,512);
    assert.equal(data.sheets.length,42);
    await p.evaluate(()=>{window.framesSeen=new Set()});
    for(const {file:asset,frames} of data.sheets){
      const png=execFileSync('unzip',['-p',file,asset],{maxBuffer:8000000}).toString('base64');
      await p.evaluate(async ({png,frames,asset})=>{
        const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
        const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
        for(const {index,x,y,width,height,anchor} of frames){
          if(x+width>img.width||y+height>img.height||anchor[0]>=width||anchor[1]>=height)throw Error(asset+' invalid bounds');
          canvas.width=width;canvas.height=height;
          c.drawImage(img,x,y,width,height,0,0,width,height);
          const pixels=c.getImageData(0,0,width,height).data;
          if(asset==='beacon.png'&&index===0){
            for(const [r,g,b] of [[255,246,216],[56,84,90],[170,85,58]]){
              if(!pixels.some((v,i)=>i%4===0&&v===r&&pixels[i+1]===g&&pixels[i+2]===b&&pixels[i+3]===255))
                throw Error('Missing palette colour '+[r,g,b].join(','));
            }
          }
          if(!pixels.some(b=>b))throw Error(asset+' empty '+index);
          const encoded=canvas.toDataURL();
          if(window.framesSeen.has(encoded))throw Error(asset+' duplicate '+index);
          window.framesSeen.add(encoded);
        }
      },{png,frames,asset});
    }
    assert.equal(await p.evaluate(()=>window.framesSeen.size),512);
    console.log('ISO atlas '+data.count+' frames ZIP bytes='+fs.statSync(file).size);
    await p.click('#back');
    await p.waitForSelector('#launch:enabled');
    assert(await p.isChecked('#iso'));
    await p.click('#launch');
    await p.waitForTimeout(300);
    await p.screenshot({path:'diagnostics/quarantine.png'});
    await p.keyboard.press('Escape');
    await p.click('#touchSettings summary');
    await p.uncheck('#iso');await p.reload();
    await p.waitForSelector('#launch:enabled');
    assert(!await p.isChecked('#iso'));
    assert.deepEqual(errors,[]);
  }finally{await p.close()}
};
