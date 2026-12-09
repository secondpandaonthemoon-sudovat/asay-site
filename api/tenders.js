// İhale kaynakları: Prozorro (Ukrayna, resmî açık API) ve EKAP (Türkiye, EKAP v2 sitesinin kullandığı arama servisi).
// Tarayıcı bu servislere doğrudan bağlanamadığı için (CORS) istek burada yapılır. Yalnızca oturum açmış kullanıcılar kullanabilir.
// GET /api/tenders?src=prozorro&q=котел&status=active.tendering&page=1   (Prozorro'nun kendi arama servisi)
// GET /api/tenders?src=prozorro&id=UA-2026-...-a                         → ayrıntı (kalemler, belgeler)
// GET /api/tenders?src=ekap&q=kazan&skip=0&take=20
// GET /api/tenders?src=ekap&id=<EKAP ihale kimliği>             → ayrıntı (OKAS kalemleri, idare, ilanlar)
const {authUser,send,get}=require('./_lib');
const PZ='https://public-api.prozorro.gov.ua/api/2.5';
const EK='https://ekapv2.kik.gov.tr';
const EK_H={'Accept':'application/json','Content-Type':'application/json','Accept-Language':'tr-TR,tr;q=0.9','Origin':EK,'Referer':EK+'/ekap/search','api-version':'v1','User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36'};
const low=s=>String(s||'').toLocaleLowerCase('uk');
function pzRow(d){/* ayrıntı (public API) */const pe=d.procuringEntity||{};const a=pe.address||{};const tp=d.tenderPeriod||{};const v=d.value||{};
 return{src:'prozorro',id:d.id,ref:d.tenderID||'',title:d.title||'',status:d.status||'',authority:(pe.identifier&&pe.identifier.legalName)||pe.name||'',city:a.locality||'',region:a.region||'',country:'UA',
  amount:v.amount==null?null:v.amount,currency:v.currency||'UAH',deadline:tp.endDate||'',category:d.mainProcurementCategory||'',method:d.procurementMethodType||'',url:d.tenderID?'https://prozorro.gov.ua/uk/tender/'+d.tenderID:''}}
// Prozorro'nun kendi arama servisi (prozorro.gov.ua sitesinin kullandığı): tam metin, Ukraynaca kök eşleşmesi ("котел" → "котли", "котла")
const PZS='https://prozorro.gov.ua/api/search/tenders';
const PZS_H={'Accept':'application/json','Content-Type':'application/json','User-Agent':'Mozilla/5.0 (AGC ihale arama)','Origin':'https://prozorro.gov.ua','Referer':'https://prozorro.gov.ua/uk/search/tender'};
function pzsRow(d){const pe=d.procuringEntity||{};const a=pe.address||{};const tp=d.tenderPeriod||{};const v=d.value||{};
 return{src:'prozorro',id:d.tenderID||'',ref:d.tenderID||'',title:d.title||'',status:d.status||'',authority:(pe.identifier&&pe.identifier.legalName)||pe.name||'',city:a.locality||'',region:a.region||'',country:'UA',
  amount:v.amount==null?null:v.amount,currency:v.currency||'UAH',vat:v.valueAddedTaxIncluded,deadline:tp.endDate||'',published:d.noticePublicationDate||'',enquiryEnd:(d.enquiryPeriod&&d.enquiryPeriod.endDate)||'',url:d.tenderID?'https://prozorro.gov.ua/uk/tender/'+d.tenderID:''}}
async function pzSearch(q,status,page){const body={text:q||'',page:page||1};if(status)body.status=String(status).split(',').filter(Boolean);
 const r=await get(PZS,{method:'POST',headers:PZS_H,body:JSON.stringify(body)},9000);if(!r.ok)throw new Error('prozorro HTTP '+r.status);const j=await r.json();
 return{items:(j.data||[]).map(pzsRow),total:j.total||0,page:j.page||page||1,perPage:j.per_page||20}}
// ayrıntı için Prozorro iç kimliği gerekir: son değişiklik akışında ihale numarasıyla aranır (aktif ihaleler genellikle yakın tarihte değişmiştir)
const PZ_IDS=new Map();
async function pzResolve(tenderID){if(/^[0-9a-f]{32}$/.test(tenderID))return tenderID;if(PZ_IDS.has(tenderID))return PZ_IDS.get(tenderID);
 let url=`${PZ}/tenders?descending=1&limit=100&opt_fields=tenderID`;const t0=Date.now();
 for(let i=0;i<40&&Date.now()-t0<6000;i++){const r=await get(url,{headers:{Accept:'application/json'}},6000);if(!r.ok)break;const j=await r.json();for(const d of j.data||[]){if(d.tenderID)PZ_IDS.set(d.tenderID,d.id)}
  if(PZ_IDS.has(tenderID))return PZ_IDS.get(tenderID);if(!j.next_page||!j.next_page.uri||!(j.data||[]).length)break;url=j.next_page.uri.replace(/^http:/,'https:')}
 return null}
async function pzDetail(tid){const id=await pzResolve(tid);if(!id)throw new Error('notfound');const r=await get(`${PZ}/tenders/${encodeURIComponent(id)}`,{headers:{Accept:'application/json'}},8000);if(!r.ok)throw new Error('prozorro HTTP '+r.status);const d=(await r.json()).data||{};const row=pzRow(d);
 row.description=d.description||'';row.items=(d.items||[]).map(it=>({name:it.description||'',qty:it.quantity==null?null:it.quantity,unit:(it.unit&&(it.unit.name||it.unit.code))||'',code:(it.classification&&it.classification.id)||'',codeName:(it.classification&&it.classification.description)||'',deliveryTo:(it.deliveryDate&&it.deliveryDate.endDate)||''}));
 row.documents=(d.documents||[]).filter(x=>x.url).slice(0,40).map(x=>({title:x.title||'',url:x.url,format:x.format||''}));row.enquiryEnd=(d.enquiryPeriod&&d.enquiryPeriod.endDate)||'';
 const pe=d.procuringEntity||{};const cp=pe.contactPoint||{};row.contact={name:cp.name||'',email:cp.email||'',phone:cp.telephone||''};const a=pe.address||{};row.address=[a.streetAddress,a.locality,a.region,a.postalCode].filter(Boolean).join(', ');
 const tp=d.tenderPeriod||{},g=d.guarantee||{},ms=d.minimalStep||{},v=d.value||{};row.method=d.procurementMethodType||row.method||'';row.category=d.mainProcurementCategory||row.category||'';row.status=d.status||row.status||'';
 row.tenderStart=tp.startDate||'';row.published=d.datePublished||d.date||'';row.vat=v.valueAddedTaxIncluded;row.guarantee=g.amount!=null?{amount:g.amount,currency:g.currency||row.currency}:null;row.minStep=ms.amount!=null?{amount:ms.amount,currency:ms.currency||row.currency}:null;row.awardCriteria=d.awardCriteria||'';
 row.lots=(d.lots||[]).map(l=>({id:l.id,title:l.title||'',description:l.description||'',amount:l.value&&l.value.amount!=null?l.value.amount:null,currency:(l.value&&l.value.currency)||row.currency,status:l.status||''}));
 row.items.forEach((it,i)=>{const src=(d.items||[])[i]||{};it.lot=src.relatedLot||'';const da=src.deliveryAddress||{};it.place=[da.locality,da.region].filter(Boolean).join(', ')});
 row.questions=(d.questions||[]).length;row.complaints=(d.complaints||[]).length;row.bids=Array.isArray(d.bids)?d.bids.length:null;
 row.documents.forEach((x,i)=>{const src=(d.documents||[]).filter(z=>z.url)[i]||{};x.type=src.documentType||'';x.date=src.datePublished||''});
 row.features=(d.features||[]).slice(0,20).map(f=>({title:f.title||'',options:(f.enum||[]).map(e=>({title:e.title||'',value:e.value}))}));return row}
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
 if((req.query||{}).probe==='1'){const o={};try{const r=await get(`${PZ}/tenders?descending=1&limit=1`,{headers:{Accept:'application/json'}},6000);o.prozorro=r.status}catch(e){o.prozorro='err:'+e.message}
  try{const r=await pzSearch('котел','active.enquiries,active.tendering',1);o.search_total=r.total;if((req.query||{}).deep==='1'&&r.items[0]){const id=await pzResolve(r.items[0].ref);o.detail_resolved=!!id;if(id){const d=await pzDetail(r.items[0].ref);o.detail_items=(d.items||[]).length}}}catch(e){o.search='err:'+e.message}
  try{const r=await ekSearch('',0,1);o.ekap=r.total>=0?200:0}catch(e){o.ekap='err:'+e.message}return send(res,200,{ok:true,probe:o})}
 const u=await authUser(req);if(!u)return send(res,401,{ok:false,code:'auth'});
 const q=req.query||{};const src=q.src==='ekap'?'ekap':'prozorro';
 try{if(src==='prozorro'){if(q.id)return send(res,200,{ok:true,item:await pzDetail(q.id)});const r=await pzSearch(String(q.q||''),q.status===undefined?'active.tendering':String(q.status),Math.max(1,+q.page||1));return send(res,200,{ok:true,...r})}
  if(q.id)return send(res,200,{ok:true,item:await ekDetail(q.id)});const r=await ekSearch(String(q.q||''),+q.skip||0,Math.min(50,+q.take||20));return send(res,200,{ok:true,...r})}
 catch(e){const m=String(e.message||e);return send(res,m==='notfound'?404:502,{ok:false,code:m==='notfound'?'notfound':'source',src,err:m})}};
