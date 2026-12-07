// E-posta gönderimi. Servis: Resend (https://resend.com). Ortam değişkenleri: RESEND_API_KEY, MAIL_FROM ("ASAY <teklif@alanadiniz.com>").
// Değişkenler yoksa {code:'not_configured'} döner; uygulama o durumda PDF indir + e-posta uygulamasında aç seçeneğini gösterir.
// POST /api/mail {to:[..], cc:[..], subject, text, html, replyTo, attachments:[{filename, content(base64)}]}  (oturum gerekir)
const {authUser,send,body}=require('./_lib');
const EMAIL=/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;
module.exports=async(req,res)=>{
 if(req.method==='GET')return send(res,200,{ok:true,configured:!!(process.env.RESEND_API_KEY&&process.env.MAIL_FROM)});
 const u=await authUser(req);if(!u)return send(res,401,{ok:false,code:'auth'});
 const key=process.env.RESEND_API_KEY,from=process.env.MAIL_FROM;if(!key||!from)return send(res,501,{ok:false,code:'not_configured'});
 let b;try{b=await body(req)}catch(_){return send(res,413,{ok:false,code:'too_large'})}
 const list=v=>(Array.isArray(v)?v:String(v||'').split(/[;,]/)).map(s=>String(s).trim()).filter(Boolean);
 const to=list(b.to),cc=list(b.cc);if(!to.length||to.length+cc.length>10||[...to,...cc].some(e=>!EMAIL.test(e)))return send(res,400,{ok:false,code:'bad_recipients'});
 const subject=String(b.subject||'').slice(0,200);if(!subject)return send(res,400,{ok:false,code:'no_subject'});
 const att=(Array.isArray(b.attachments)?b.attachments:[]).slice(0,5).map(a=>({filename:String(a.filename||'belge.pdf').slice(0,120),content:String(a.content||'')}));
 if(att.reduce((s,a)=>s+a.content.length,0)>7*1024*1024)return send(res,413,{ok:false,code:'too_large'});
 const payload={from,to,cc:cc.length?cc:undefined,subject,text:b.text?String(b.text).slice(0,20000):undefined,html:b.html?String(b.html).slice(0,200000):undefined,reply_to:b.replyTo&&EMAIL.test(b.replyTo)?b.replyTo:(u.email||undefined),attachments:att.length?att:undefined,
  headers:{'X-Sent-By':'ASAY Global Connect · '+(u.email||u.id)}};
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload)});const j=await r.json().catch(()=>({}));
  if(!r.ok)return send(res,502,{ok:false,code:'provider',status:r.status,err:j.message||j.name||''});return send(res,200,{ok:true,id:j.id||''})}
 catch(e){return send(res,502,{ok:false,code:'provider',err:String(e.message||e)})}};
