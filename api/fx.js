// Döviz kurları: TCMB (Türkiye Cumhuriyet Merkez Bankası) günlük kurları + UAH için Ukrayna Merkez Bankası (NBU).
// Çıktı: 1 birim dövizin TL karşılığı (alış ve satış). UAH TCMB listesinde yok: UAH = USD/TRY (TCMB) ÷ USD/UAH (NBU resmî kur).
// Tarayıcı bu kaynaklara doğrudan bağlanamaz (CORS); bu yüzden sunucu tarafında alınır ve 30 dk önbelleğe alınır.
const TCMB='https://www.tcmb.gov.tr/kurlar/today.xml';
const NBU='https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&json';
async function get(url,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms||6000);try{const r=await fetch(url,{signal:c.signal,headers:{'User-Agent':'Mozilla/5.0 (AGC kur servisi)','Accept':'*/*'}});if(!r.ok)throw new Error('HTTP '+r.status);return r}finally{clearTimeout(t)}}
function num(s){if(s==null)return null;const n=parseFloat(String(s).trim().replace(',','.'));return isFinite(n)&&n>0?n:null}
function parseTcmb(xml){const out={};const date=(xml.match(/Tarih="([^"]+)"/)||[])[1]||'';const bulten=(xml.match(/Bulten_No="([^"]+)"/)||[])[1]||'';
 const re=/<Currency[^>]*CurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g;let m;
 while((m=re.exec(xml))){const code=m[1],body=m[2];const unit=num((body.match(/<Unit>([^<]*)<\/Unit>/)||[])[1])||1;
  const buy=num((body.match(/<ForexBuying>([^<]*)<\/ForexBuying>/)||[])[1]);const sell=num((body.match(/<ForexSelling>([^<]*)<\/ForexSelling>/)||[])[1]);
  if(buy||sell)out[code]={buy:buy?buy/unit:null,sell:sell?sell/unit:null}}
 return{date,bulten,rates:out}}
module.exports=async(req,res)=>{res.setHeader('Content-Type','application/json; charset=utf-8');
 let tc=null,nbu=null,err=[];
 try{const r=await get(TCMB);const x=await r.text();tc=parseTcmb(x);if(!tc.rates.USD||!tc.rates.EUR){err.push('tcmb_parse');tc=null}}catch(e){err.push('tcmb:'+e.message)}
 try{const r=await get(NBU);const j=await r.json();const u=Array.isArray(j)&&j.find(z=>z.cc==='USD');if(u&&num(u.rate))nbu={usd:num(u.rate),date:u.exchangedate||''}}catch(e){err.push('nbu:'+e.message)}
 if(!tc){res.setHeader('Cache-Control','no-store');res.statusCode=502;return res.end(JSON.stringify({ok:false,err}))}
 const buy={TRY:1,USD:tc.rates.USD.buy,EUR:tc.rates.EUR.buy},sell={TRY:1,USD:tc.rates.USD.sell,EUR:tc.rates.EUR.sell};
 if(nbu){buy.UAH=buy.USD/nbu.usd;sell.UAH=sell.USD/nbu.usd}
 res.setHeader('Cache-Control','public, max-age=0, s-maxage=1800, stale-while-revalidate=86400');res.statusCode=200;
 res.end(JSON.stringify({ok:true,base:'TRY',buy,sell,src:{tcmb:{date:tc.date,bulten:tc.bulten},nbu:nbu?{date:nbu.date,usd_uah:nbu.usd}:null},err:err.length?err:undefined,at:new Date().toISOString()}))};
module.exports.parseTcmb=parseTcmb;
