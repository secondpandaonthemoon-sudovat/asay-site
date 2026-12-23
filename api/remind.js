// Günlük hatırlatma: her sabah veritabanındaki zamanlanmış görev çağırır (Supabase pg_cron → pg_net → POST {nonce}).
// Gizli anahtar taşımaz: tek kullanımlık numara Supabase'e geri sorulur; yalnız veritabanının o an ürettiği iş gönderilir.
// Alıcıları ve metni istek değil, veritabanı belirler.
const {SB_URL,SB_KEY,send,body,get}=require('./_lib');
const {_push:push,_cfg:cfg}=require('./push');
async function rpc(fn,args){const r=await get(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(args)},8000);
 if(!r.ok)throw new Error(fn+' '+r.status);const s=await r.text();return s?JSON.parse(s):null}
module.exports=async(req,res)=>{
 if(req.method!=='POST')return send(res,405,{ok:false,code:'method'});
 let b;try{b=await body(req)}catch(_){return send(res,413,{ok:false,code:'too_large'})}
 const nonce=String((b&&b.nonce)||'');if(!/^[0-9a-f]{64}$/.test(nonce))return send(res,403,{ok:false,code:'denied'});
 const c=cfg();if(!c)return send(res,501,{ok:false,code:'not_configured'});
 let job;try{job=await rpc('digest_take',{p_nonce:nonce})}catch(_){return send(res,502,{ok:false,code:'db'})}
 if(!Array.isArray(job))return send(res,403,{ok:false,code:'denied'});
 const all=[];for(const m of job){for(const s of m.subs||[])all.push({s,msg:{title:m.title,body:m.body,url:m.url,tag:m.tag}})}
 const out=await Promise.all(all.map(async({s,msg})=>{let host='';try{host=new URL(s.endpoint).hostname}catch(_){}
  try{const r=await push(s,msg,c,'high');return{id:s.id,host,ok:r.ok,status:r.status}}catch(e){return{id:s.id,host,ok:false,status:0,err:String(e.message||e).slice(0,120)}}}));
 try{await rpc('digest_done',{p_nonce:nonce,p_result:out})}catch(_){}
 return send(res,200,{ok:true,sent:out.filter(o=>o.ok).length,total:out.length})};
