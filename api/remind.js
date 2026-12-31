// Günlük hatırlatma: her sabah veritabanındaki zamanlanmış görev çağırır (Supabase pg_cron → pg_net → POST {nonce}).
// Gizli anahtar taşımaz: tek kullanımlık numara Supabase'e geri sorulur; yalnız veritabanının o an ürettiği iş gönderilir.
// Alıcıları ve metni istek değil, veritabanı belirler.
const {SB_URL,SB_KEY,send,body,get}=require('./_lib');
const {_push:push,_cfg:cfg}=require('./push');
async function rpc(fn,args){const r=await get(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(args)},8000);
 if(!r.ok)throw new Error(fn+' '+r.status);const s=await r.text();return s?JSON.parse(s):null}
// E-posta özeti: yalnız Ayarlar'da açıksa veritabanı m.mail alanını doldurur; RESEND_API_KEY + MAIL_FROM yoksa atlanır.
const H=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function mail(m){const key=process.env.RESEND_API_KEY,from=process.env.MAIL_FROM;if(!key||!from)return{mail:true,ok:false,status:0,err:'not_configured'};
 const L=String(m.body||'').split(' · '),url='https://asay-deploy-probe.vercel.app/';
 const html=`<div style="font:15px/1.6 Arial,sans-serif;color:#1b1b1b;max-width:560px"><h2 style="font-size:18px;margin:0 0 12px">${H(m.title)}</h2><ul style="padding-left:18px;margin:0 0 16px">${L.map(x=>`<li>${H(x)}</li>`).join('')}</ul><a href="${url}" style="color:#c2410c">${url}</a></div>`;
 const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:c.signal,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[m.mail],subject:m.title,text:L.map(x=>'- '+x).join('\n')+'\n\n'+url,html})});return{mail:true,ok:r.ok,status:r.status}}
 catch(e){return{mail:true,ok:false,status:0,err:String(e.message||e).slice(0,120)}}finally{clearTimeout(t)}}
module.exports=async(req,res)=>{
 if(req.method!=='POST')return send(res,405,{ok:false,code:'method'});
 let b;try{b=await body(req)}catch(_){return send(res,413,{ok:false,code:'too_large'})}
 const nonce=String((b&&b.nonce)||'');if(!/^[0-9a-f]{64}$/.test(nonce))return send(res,403,{ok:false,code:'denied'});
 const c=cfg();if(!c&&!process.env.RESEND_API_KEY)return send(res,501,{ok:false,code:'not_configured'});
 let job;try{job=await rpc('digest_take',{p_nonce:nonce})}catch(_){return send(res,502,{ok:false,code:'db'})}
 if(!Array.isArray(job))return send(res,403,{ok:false,code:'denied'});
 const all=[];for(const m of job){for(const s of c&&m.subs||[])all.push({s,msg:{title:m.title,body:m.body,url:m.url,tag:m.tag}})}
 const out=await Promise.all(all.map(async({s,msg})=>{let host='';try{host=new URL(s.endpoint).hostname}catch(_){}
  try{const r=await push(s,msg,c,'high');return{id:s.id,host,ok:r.ok,status:r.status}}catch(e){return{id:s.id,host,ok:false,status:0,err:String(e.message||e).slice(0,120)}}}));
 out.push(...await Promise.all(job.filter(m=>m.mail).map(mail)));
 try{await rpc('digest_done',{p_nonce:nonce,p_result:out})}catch(_){}
 return send(res,200,{ok:true,sent:out.filter(o=>o.ok).length,total:out.length})};
