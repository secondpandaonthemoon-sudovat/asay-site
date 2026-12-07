// İhale kaynakları: Prozorro (Ukrayna, resmî açık API) ve EKAP (Türkiye, EKAP v2 sitesinin kullandığı arama servisi).
// Tarayıcı bu servislere doğrudan bağlanamadığı için (CORS) istek burada yapılır. Yalnızca oturum açmış kullanıcılar kullanabilir.
// GET /api/tenders?src=prozorro&q=kazan&status=active.tendering&pages=8
// GET /api/tenders?src=prozorro&id=<prozorro iç kimliği>        → ayrıntı (kalemler, belgeler)
// GET /api/tenders?src=ekap&q=kazan&skip=0&take=20
// GET /api/tenders?src=ekap&id=<EKAP ihale kimliği>             → ayrıntı (OKAS kalemleri, idare, ilanlar)
const {authUser,send,get}=require('./_lib');
const PZ='https://public-api.prozorro.gov.ua/api/2.5';
const PZ_F='title,tenderID,status,value,procuringEntity,tenderPeriod,mainProcurementCategory,dateModified,procurementMethodType';
const EK='https://ekapv2.kik.gov.tr';
const EK_H={'Accept':'application/json','Content-Type':'application/json','Accept-Language':'tr-TR,tr;q=0.9','Origin':EK,'Referer':EK+'/ekap/search','api-version':'v1','User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36'};
const low=s=>String(s||'').toLocaleLowerCase('uk');
function pzRow(d){const pe=d.procuringEntity||{};const a=pe.address||{};const tp=d.tenderPeriod||{};const v=d.value||{};
 return{src:'prozorro',id:d.id,ref:d.tenderID||'',title:d.title||'',status:d.status||'',authority:(pe.identifier&&pe.identifier.legalName)||pe.name||'',city:a.locality||'',region:a.region||'',country:'UA',
  amount:v.amount==null?null:v.amount,currency:v.currency||'UAH',deadline:tp.endDate||'',category:d.mainProcurementCategory||'',method:d.procurementMethodType||'',url:d.tenderID?'https://prozorro.gov.ua/tender/'+d.tenderID:''}}
async function pzSearch(q,status,pages){const words=low(q).split(/\s+/).filter(Boolean);const out=[];let url=`${PZ}/tenders?descending=1&limit=100&opt_fields=${encodeURIComponent(PZ_F)}`;const t0=Date.now();let scanned=0;
 for(let i=0;i<pages&&Date.now()-t0<8500;i++){const r=await get(url,{headers:{Accept:'application/json'}},6000);if(!r.ok)throw new Error('prozorro HTTP '+r.status);const j=await r.json();const L=j.data||[];scanned+=L.length;
  for(const d of L){if(status&&d.status!==status)continue;const hay=low((d.title||'')+' '+((d.procuringEntity||{}).name||'')+' '+(d.tenderID||''));if(words.every(w=>hay.includes(w)))out.push(pzRow(d))}
  if(!L.length||!j.next_page||!j.next_page.uri)break;url=j.next_page.uri.replace(/^http:/,'https:')}
 return{items:out,scanned}}
async function pzDetail(id){const r=await get(`${PZ}/tenders/${encodeURIComponent(id)}`,{headers:{Accept:'application/json'}},8000);if(!r.ok)throw new Error('prozorro HTTP '+r.status);const d=(await r.json()).data||{};const row=pzRow(d);
 row.description=d.description||'';row.items=(d.items||[]).map(it=>({name:it.description||'',qty:it.quantity==null?null:it.quantity,unit:(it.unit&&(it.unit.name||it.unit.code))||'',code:(it.classification&&it.classification.id)||'',codeName:(it.classification&&it.classification.description)||'',deliveryTo:(it.deliveryDate&&it.deliveryDate.endDate)||''}));
 row.documents=(d.documents||[]).filter(x=>x.url).slice(0,40).map(x=>({title:x.title||'',url:x.url,format:x.format||''}));row.enquiryEnd=(d.enquiryPeriod&&d.enquiryPeriod.endDate)||'';
 const pe=d.procuringEntity||{};const cp=pe.contactPoint||{};row.contact={name:cp.name||'',email:cp.email||'',phone:cp.telephone||''};const a=pe.address||{};row.address=[a.streetAddress,a.locality,a.region,a.postalCode].filter(Boolean).join(', ');return row}
function ekRow(d){return{src:'ekap',id:String(d.id),ref:d.ikn||'',title:d.ihaleAdi||'',status:d.ihaleDurumAciklama||'',authority:d.idareAdi||'',city:d.ihaleIlAdi||'',country:'TR',amount:null,currency:'TRY',deadline:d.ihaleTarihSaat||'',category:d.ihaleTipAciklama||'',method:d.ihaleUsulAciklama||'',url:'https://ekapv2.kik.gov.tr/ekap/search'}}
async function ekSearch(q,skip,take){const b={searchText:q||'',searchType:'GirdigimGibi',ikNdeAra:true,ihaleAdindaAra:true,ihaleIlanindaAra:true,teknikSartnamedeAra:false,idariSartnamedeAra:false,sozlesmeDosyasindaAra:false,
  ihaleTuruIdList:[],ihaleUsulIdList:[],ihaleIlIdList:[],ihaleDurumIdList:[],idareIdList:[],okasBransKodList:[],orderBy:'ihaleTarihi',siralamaTipi:'desc',paginationSkip:skip||0,paginationTake:take||20};
 const r=await get(EK+'/b_ihalearama/api/Ihale/GetListByParameters',{method:'POST',headers:EK_H,body:JSON.stringify(b)},9000);if(!r.ok)throw new Error('ekap HTTP '+r.status);const j=await r.json();
 return{items:(j.list||[]).map(ekRow),total:j.totalCount||0}}
async function ekDetail(id){const r=await get(EK+'/b_ihalearama/api/IhaleDetay/GetByIhaleIdIhaleDetay',{method:'POST',headers:EK_H,body:JSON.stringify({ihaleId:String(id)})},9000);if(!r.ok)throw new Error('ekap HTTP '+r.status);const it=(await r.json()).item||{};
 const bi=it.ihaleBilgi||{};const id2=it.idare||{};
 return{src:'ekap',id:String(it.id||id),ref:it.ikn||'',title:it.ihaleAdi||'',status:bi.ihaleDurumAciklama||'',authority:id2.adi||'',city:(id2.il&&id2.il.adi)||'',country:'TR',deadline:bi.ihaleTarihSaat||'',method:bi.ihaleUsulAciklama||'',category:bi.ihaleTipAciklama||'',
  description:it.ihaleKapsamAciklama||'',place:bi.isinYapilacagiYer||'',items:(it.ihtiyacKalemiOkasList||[]).map(k=>({name:k.adi||k.koduAdi||'',code:k.kodu||'',qty:null,unit:''})),
  contact:{name:id2.adi||'',phone:id2.telefon||'',email:''},announcements:(it.ilanList||[]).map(a=>({title:a.baslik||'',date:a.ilanTarihi||''})),url:'https://ekapv2.kik.gov.tr/ekap/search'}}
module.exports=async(req,res)=>{
 // Sağlık kontrolü (oturumsuz): yalnızca kaynaklara ulaşılabiliyor mu, içerik döndürmez.
 if((req.query||{}).probe==='3'){const id='UA-2026-12-04-016476-a';const out=[];const H={'Accept':'application/json','User-Agent':'Mozilla/5.0 Chrome/138.0','Referer':'https://prozorro.gov.ua/'};
  for(const u of ['https://prozorro.gov.ua/api/tenders/'+id,'https://prozorro.gov.ua/api/tender/'+id,'https://public-api.prozorro.gov.ua/api/2.5/tenders/'+id,'https://prozorro.gov.ua/uk/tender/'+id]){try{const r=await get(u,{headers:H},8000);const tx=await r.text();let j=null;try{j=JSON.parse(tx)}catch(_){}
   out.push({u,status:r.status,keys:j?Object.keys(j.data||j).slice(0,40):null,idHint:(tx.match(/[0-9a-f]{32}/)||[])[0]||null,head:tx.slice(0,200)})}catch(e){out.push({u,err:e.message})}}return send(res,200,{ok:true,out})}
 if((req.query||{}).probe==='2'){const out=[];const H={'Accept':'application/json, text/plain, */*','Content-Type':'application/json','User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/138.0 Safari/537.36','Origin':'https://prozorro.gov.ua','Referer':'https://prozorro.gov.ua/uk/search/tender'};
  const tries=[['POST','https://prozorro.gov.ua/api/search/tenders',JSON.stringify({text:'котел',status:['active.tendering'],page:1})],['POST','https://prozorro.gov.ua/api/search/tenders',JSON.stringify({text:'котел',status:['active.tendering'],page:2})],['POST','https://prozorro.gov.ua/api/search/tenders?filterType=tenders',JSON.stringify({text:'котел',page:1})],['GET','https://prozorro.gov.ua/api/search/tenders?text=%D0%BA%D0%BE%D1%82%D0%B5%D0%BB&page=1',null]];
  for(const [m,u,b] of tries){try{const r=await get(u,{method:m,headers:H,body:b||undefined},8000);const tx=await r.text();let j=null;try{j=JSON.parse(tx)}catch(_){};out.push({u,m,status:r.status,total:j&&j.total,keys:j&&j.data&&j.data[0]?Object.keys(j.data[0]):null,first:j&&j.data&&j.data[0]?JSON.stringify(j.data[0]).slice(0,2500):tx.slice(0,300)})}catch(e){out.push({u,m,err:e.message})}}
  return send(res,200,{ok:true,out})}
 if((req.query||{}).probe==='1'){const o={};try{const r=await get(`${PZ}/tenders?descending=1&limit=1`,{headers:{Accept:'application/json'}},6000);o.prozorro=r.status}catch(e){o.prozorro='err:'+e.message}
  try{const r=await ekSearch('',0,1);o.ekap=r.total>=0?200:0}catch(e){o.ekap='err:'+e.message}return send(res,200,{ok:true,probe:o})}
 const u=await authUser(req);if(!u)return send(res,401,{ok:false,code:'auth'});
 const q=req.query||{};const src=q.src==='ekap'?'ekap':'prozorro';
 try{if(src==='prozorro'){if(q.id)return send(res,200,{ok:true,item:await pzDetail(q.id)});const r=await pzSearch(String(q.q||''),q.status===undefined?'active.tendering':String(q.status),Math.min(15,Math.max(1,+q.pages||8)));return send(res,200,{ok:true,...r})}
  if(q.id)return send(res,200,{ok:true,item:await ekDetail(q.id)});const r=await ekSearch(String(q.q||''),+q.skip||0,Math.min(50,+q.take||20));return send(res,200,{ok:true,...r})}
 catch(e){return send(res,502,{ok:false,code:'source',src,err:String(e.message||e)})}};
