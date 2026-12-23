// Anlık bildirim (Web Push): VAPID imzası (RFC 8292) + içerik şifreleme aes128gcm (RFC 8291). Harici paket kullanmaz.
// GET  /api/push            → {key}: tarayıcının abone olurken kullandığı açık anahtar
// POST /api/push {subs:[{endpoint,keys:{p256dh,auth}}], title, body, url, tag}  (oturum gerekir)
// Anahtarlar Vercel ortam değişkenlerinde: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
const crypto=require('crypto');
const {authUser,send,body}=require('./_lib');
const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64=s=>Buffer.from(String(s).replace(/-/g,'+').replace(/_/g,'/'),'base64');
const HOSTS=[/(^|\.)fcm\.googleapis\.com$/,/(^|\.)push\.services\.mozilla\.com$/,/(^|\.)push\.apple\.com$/,/(^|\.)notify\.windows\.com$/,/(^|\.)push\.mozilla\.com$/];
function cfg(){const pub=process.env.VAPID_PUBLIC_KEY,priv=process.env.VAPID_PRIVATE_KEY;if(!pub||!priv)return null;return{pub:ub64(pub),priv:ub64(priv),pubS:pub,sub:process.env.VAPID_SUBJECT||'https://asay-deploy-probe.vercel.app'}}
function jwt(aud,c){const key=crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',d:b64u(c.priv),x:b64u(c.pub.subarray(1,33)),y:b64u(c.pub.subarray(33,65))},format:'jwk'});
 const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),p=b64u(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:c.sub}));
 return h+'.'+p+'.'+b64u(crypto.sign('sha256',Buffer.from(h+'.'+p),{key,dsaEncoding:'ieee-p1363'}))}
const hkdf=(salt,ikm,info,len)=>Buffer.from(crypto.hkdfSync('sha256',ikm,salt,info,len));
function encrypt(sub,payload){const ua=ub64(sub.keys.p256dh),auth=ub64(sub.keys.auth);const e=crypto.createECDH('prime256v1');e.generateKeys();const as=e.getPublicKey();const shared=e.computeSecret(ua);const salt=crypto.randomBytes(16);
 const ikm=hkdf(auth,shared,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);const cek=hkdf(salt,ikm,Buffer.from('Content-Encoding: aes128gcm\0'),16);const nonce=hkdf(salt,ikm,Buffer.from('Content-Encoding: nonce\0'),12);
 const c=crypto.createCipheriv('aes-128-gcm',cek,nonce);const ct=Buffer.concat([c.update(Buffer.concat([Buffer.from(payload),Buffer.from([2])])),c.final(),c.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);return Buffer.concat([salt,rs,Buffer.from([as.length]),as,ct])}
async function push(sub,msg,c,urgency){let u;try{u=new URL(sub.endpoint)}catch(_){return{ok:false,status:0,err:'bad_endpoint'}}
 if(u.protocol!=='https:'||!HOSTS.some(r=>r.test(u.hostname)))return{ok:false,status:0,err:'host_not_allowed'};
 const r=await fetch(sub.endpoint,{method:'POST',headers:{TTL:'86400',Urgency:urgency==='high'?'high':'normal','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',Authorization:`vapid t=${jwt(u.origin,c)}, k=${c.pubS}`},body:encrypt(sub,JSON.stringify(msg))});
 return{ok:r.status>=200&&r.status<300,status:r.status,gone:r.status===404||r.status===410}}
module.exports=async(req,res)=>{const c=cfg();
 if(req.method==='GET')return c?send(res,200,{ok:true,key:c.pubS}):send(res,501,{ok:false,code:'not_configured'});
 const u=await authUser(req);if(!u)return send(res,401,{ok:false,code:'auth'});if(!c)return send(res,501,{ok:false,code:'not_configured'});
 let b;try{b=await body(req)}catch(_){return send(res,413,{ok:false,code:'too_large'})}
 const subs=(Array.isArray(b.subs)?b.subs:[]).filter(s=>s&&s.endpoint&&s.keys&&s.keys.p256dh&&s.keys.auth).slice(0,20);if(!subs.length)return send(res,400,{ok:false,code:'no_subs'});
 const msg={title:String(b.title||'ASAY Global Connect').slice(0,120),body:String(b.body||'').slice(0,400),url:String(b.url||'/').slice(0,300),tag:String(b.tag||'').slice(0,60)};
 const out=[];for(const s of subs){try{out.push({endpoint:s.endpoint,...await push(s,msg,c)})}catch(e){out.push({endpoint:s.endpoint,ok:false,err:String(e.message||e)})}}
 return send(res,200,{ok:out.some(o=>o.ok),results:out})};
module.exports._encrypt=encrypt;module.exports._jwt=jwt;
module.exports._push=push;module.exports._cfg=cfg;
