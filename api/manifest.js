// Ana ekran bildirimi (Web App Manifest) — admin › Ayarlar › Ana ekran ikonu'ndan HER istekte üretilir.
// iOS 26 "Web Uygulaması Olarak Aç" adı ve ikonu sayfa açılırken bu dosyadan okur; sayfadaki JS değişikliğini dikkate almaz.
// Anahtar: tarayıcıda zaten kullanılan herkese açık (anon) Supabase anahtarı; settings tablosu herkese okunur.
const SB_URL='https://lxbdaboqnanhvxqoydsa.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx4YmRhYm9xbmFuaHZ4cW95ZHNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMDU4NzQsImV4cCI6MjExMTc4MTg3NH0.Ez2Wt_1M9nwKdu38Z751jHk8Dg-8U81FoeoQjp9y6KM';
const DEF={name:'ASAY Global Connect',short:'AGC',bg:'#0f6cbd',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]};
function build(a){
  const has=a&&a.u192&&a.u512;const nm=(a&&typeof a.name==='string'&&a.name.trim())||'';
  return{name:nm||DEF.name,short_name:nm||DEF.short,start_url:'/',scope:'/',display:'standalone',id:'/',
    background_color:(has&&a.bgc)||DEF.bg,theme_color:'#0f6cbd',
    icons:has?[{src:a.u180||a.u192,sizes:'180x180',type:'image/png',purpose:'any'},{src:a.u192,sizes:'192x192',type:'image/png',purpose:'any'},{src:a.u512,sizes:'512x512',type:'image/png',purpose:'any'}]:DEF.icons};
}
async function load(){
  const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),2500);
  try{const r=await fetch(SB_URL+'/rest/v1/settings?id=eq.1&select=app_icon',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},signal:ctl.signal});
    if(!r.ok)return null;const j=await r.json();return(j&&j[0]&&j[0].app_icon)||null}
  catch(_){return null}finally{clearTimeout(tm)}
}
module.exports=async(req,res)=>{
  const a=await load();
  res.setHeader('Content-Type','application/manifest+json; charset=utf-8');
  // tarayıcı her seferinde sorar; Vercel önbelleği 30 sn (ayar değişince en geç ~30 sn'de yansır)
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=30, stale-while-revalidate=60');
  res.statusCode=200;res.end(JSON.stringify(build(a)));
};
module.exports.build=build;
