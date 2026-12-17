// PROTOTİP için ana ekran bildirimi: canlı bildirimi (manifest.js) üretir, yalnız prototipe göre uyarlar.
// Canlı uygulamanın /api/manifest dosyasına dokunulmaz. Fark: başlangıç /prototip/, tek dokunuşla yükleme için "standalone".
const live=require('./manifest.js');
module.exports=async(req,res)=>{
  let body='{}';const fake={setHeader(){},statusCode:200,end(b){body=b||'{}'}};
  try{await live(req,fake)}catch(_){}
  let m={};try{m=JSON.parse(body)}catch(_){m=live.build(null)}
  m.id='/prototip/';m.start_url='/prototip/';m.scope='/prototip/';m.display='standalone';
  m.name=(m.name||'ASAY')+' · Prototip';
  res.setHeader('Content-Type','application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=30, stale-while-revalidate=60');
  res.statusCode=200;res.end(JSON.stringify(m));
};
