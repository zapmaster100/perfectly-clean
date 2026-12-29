const fs=require('node:fs');
const read=name=>fs.readFileSync(name,'utf8');
const url=(name,type)=>'data:'+type+';base64,'+fs.readFileSync(name).toString('base64');
const css=read('style.css').replace(/url\(["']?(assets\/[\w.-]+)["']?\)/g,(_,name)=>'url('+url(name,name.endsWith('.woff')?'font/woff':'image/webp')+')');
const html=read('index.html')
  .replace(/<link rel="stylesheet" href="style\.css(?:\?v=\d+)?">/,()=>'<style>\n'+css+'\n</style>')
  .replace(/<script src="([^"?]+)(?:\?v=\d+)?"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'\n</script>');
// Include the font copyright notices and license in the portable build.
const licenses=fs.readdirSync('assets').filter(n=>n.endsWith('-OFL.txt')).map(n=>read('assets/'+n)).join('\n');
fs.mkdirSync('dist' ,{recursive:true});
fs.writeFileSync('dist/Perfectly-Clean.html',html+'\n<!--\n'+licenses+'\n-->');
