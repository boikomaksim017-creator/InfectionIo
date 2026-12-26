// node build.cjs — embed the exact same scripts and sprites into an offline HTML.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name));
const asset='data:image/webp;base64,'+read('atlas.webp').toString('base64');
const html=read('index.html').toString().replace(/<script src="([\w.]+)"><\/script>/g,(_,name)=>
  '<script>\n'+read(name).toString().replace("sheet.src='atlas.webp'","sheet.src='"+asset+"'")+'\n</script>');
fs.writeFileSync('InfectionIo-0.1.1.html',html);
