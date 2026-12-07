// Ortak yardımcılar (alt çizgiyle başlayan dosya Vercel'de ayrı bir adres olmaz).
// Kullanıcı doğrulama: tarayıcının gönderdiği Supabase oturum anahtarı Supabase'e sorulur; geçersizse istek reddedilir.
const SB_URL='https://lxbdaboqnanhvxqoydsa.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx4YmRhYm9xbmFuaHZ4cW95ZHNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMDU4NzQsImV4cCI6MjExMTc4MTg3NH0.Ez2Wt_1M9nwKdu38Z751jHk8Dg-8U81FoeoQjp9y6KM';
async function authUser(req){const h=req.headers['authorization']||'';const tok=h.startsWith('Bearer ')?h.slice(7):'';if(!tok)return null;
 try{const r=await fetch(SB_URL+'/auth/v1/user',{headers:{apikey:SB_KEY,Authorization:'Bearer '+tok}});if(!r.ok)return null;const u=await r.json();return u&&u.id?u:null}catch(_){return null}}
function send(res,code,obj){res.statusCode=code;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(obj))}
async function body(req){if(req.body&&typeof req.body==='object')return req.body;if(typeof req.body==='string'){try{return JSON.parse(req.body)}catch(_){return{}}}
 const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>8*1024*1024)throw new Error('too_large');chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}catch(_){return{}}}
async function get(url,opt,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms||8000);try{return await fetch(url,{...(opt||{}),signal:c.signal})}finally{clearTimeout(t)}}
module.exports={SB_URL,SB_KEY,authUser,send,body,get};
