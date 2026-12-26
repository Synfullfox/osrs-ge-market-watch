(()=>{'use strict';
const API='https://prices.runescape.wiki/api/v2/osrs';
const TAX=.02,TAX_CAP=5000000;
const preferredInvestItems=['Bucket of sand','Grimy ranarr weed','Grimy snapdragon','Grimy torstol','Crushed nest','Snape grass',"Zulrah's scales",'Celastrus sapling','Grimy lantadyme','Grimy toadflax','Dragon bones','Coal','Magic logs','Mahogany plank','Ultracompost','Giant seaweed','Grimy harralander','Grimy avantoe','Grimy irit','Grimy cadantine','Grimy kwuarm','Pure essence' ];
let investItems=[...preferredInvestItems];
const flipItems=['Saradomin brew(4)','Blighted super restore(4)','Super attack(4)','Super restore(4)','Grimy harralander','Grimy toadflax','Grimy avantoe','Grimy irit','Grimy cadantine','Grimy kwuarm','Grimy lantadyme','Grimy torstol','Grimy ranarr weed','Grimy snapdragon','Blood rune','Death rune','Nature rune','Chaos rune',"Zulrah's scales",'Snape grass'];
const blocked=/\b(feather|bow|sword|staff|armou?r|platebody|platelegs|helm|helmet|shield|whip|dagger|scimitar|spear|halberd|crossbow|warhammer|maul|axe|pickaxe|cape|boots|gloves|vambraces|ring|amulet|necklace|robe|tunic|chaps|coif|hood|mask|godsword|banner|ornament kit)\b/i;
const commodity=/\b(grimy|seed|sapling|rune|potion|brew|restore|grass|compost|log|plank|ore|bar|bone|sand|seaweed|scale|nest|hide|leather|essence|cloth|cannonball|bolt|arrow|dart|fish|shark|karambwan|wine|dust|ashes|flax|bark|brick|tar|oil|resin|shard|splinter|uncut|herb|root|sap|coal)\b/i;
let market={mapping:[],byId:{},byName:{},latest:{},h1:{},m5:{},statsCache:{},lastUpdated:null,error:null};let timer=null,busy=false;
const FAVORITES_KEY='osrsGeMarketWatchFavoritesV1';
let favorites={flip:[],invest:[]};
function restoreFavorites(){try{const saved=JSON.parse(localStorage.getItem(FAVORITES_KEY)||'{}');favorites={flip:Array.isArray(saved.flip)?saved.flip.map(String):[],invest:Array.isArray(saved.invest)?saved.invest.map(String):[]}}catch(e){favorites={flip:[],invest:[]}}}
function saveFavorites(){try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(favorites))}catch(e){}}
function isFavorite(type,id){return favorites[type].includes(String(id))}
function toggleFavorite(type,id){if(!favorites[type])return;const key=String(id);favorites[type]=isFavorite(type,key)?favorites[type].filter(x=>x!==key):[...favorites[type],key];saveFavorites()}
const MARKET_CACHE_KEY='osrsGeMarketWatchSnapshotV1';
function rebuildMarketIndexes(){market.byId={};market.byName={};for(const it of market.mapping){market.byId[String(it.id)]=it;market.byName[norm(it.name)]=it}}
function restoreMarketCache(){
 try{
  const raw=localStorage.getItem(MARKET_CACHE_KEY);if(!raw)return false;
  const saved=JSON.parse(raw);
  if(!saved||!Array.isArray(saved.mapping)||!saved.latest||!saved.h1||!saved.m5||!Number.isFinite(Number(saved.savedAt)))return false;
  market.mapping=saved.mapping;market.latest=saved.latest;market.h1=saved.h1;market.m5=saved.m5;market.lastUpdated=Number(saved.savedAt);market.stale=true;rebuildMarketIndexes();return true;
 }catch(e){return false}
}
function saveMarketCache(){
 try{localStorage.setItem(MARKET_CACHE_KEY,JSON.stringify({savedAt:market.lastUpdated,mapping:market.mapping,latest:market.latest,h1:market.h1,m5:market.m5}));return true}
 catch(e){return false}
}
const $=id=>document.getElementById(id);const norm=s=>String(s||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]/g,'');
const fmt=n=>n===null||n===undefined||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('en-US');
const gp=n=>n===null||n===undefined||!Number.isFinite(Number(n))?'—':Math.abs(n)>=1e9?(n/1e9).toFixed(2)+'B':Math.abs(n)>=1e6?(n/1e6).toFixed(2)+'M':Math.abs(n)>=1e3?(n/1e3).toFixed(1)+'K':fmt(n)+' GP';
const pct=(n,d=1)=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(d)+'%':'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const taxExemptNames=new Set([
 'Old school bond','Energy potion(1)','Energy potion(2)','Energy potion(3)','Energy potion(4)',
 'Bronze arrow','Bronze dart','Iron arrow','Iron dart','Mind rune','Steel arrow','Steel dart',
 'Bass','Bread','Cake','Cooked chicken','Cooked meat','Herring','Lobster','Mackerel','Meat pie','Pike','Salmon','Shrimps','Tuna',
 'Ardougne teleport','Ardougne teleport (tablet)','Camelot teleport','Camelot teleport (tablet)','Civitas illa fortis teleport','Civitas illa fortis teleport (tablet)','Falador teleport','Falador teleport (tablet)','Games necklace(8)','Kourend castle teleport','Kourend castle teleport (tablet)','Lumbridge teleport','Lumbridge teleport (tablet)','Ring of dueling(8)','Teleport to house','Teleport to house (tablet)','Varrock teleport','Varrock teleport (tablet)',
 'Chisel','Gardening trowel','Glassblowing pipe','Hammer','Needle','Pestle and mortar','Rake','Saw','Secateurs','Seed dibber','Shears','Spade','Watering can','Watering can(0)'
].map(norm));
const tax=(p,item)=>{const name=typeof item==='string'?item:item?.name;if(name&&taxExemptNames.has(norm(name)))return 0;return Math.min(TAX_CAP,Math.floor(Math.max(0,Number(p)||0)*TAX))};
const ageMin=t=>t?Math.max(0,(Date.now()-Number(t)*1000)/60000):Infinity;
const ageLabel=m=>!Number.isFinite(m)?'No data':m<1?'<1m':m<60?Math.floor(m)+'m':m<1440?Math.floor(m/60)+'h':Math.floor(m/1440)+'d';
const ageClass=m=>m<=15?'good':m<=60?'warn':'bad';
function byName(name){return market.byName[norm(name)]||null}
function stats(it){const id=String(it.id);if(market.statsCache[id])return market.statsCache[id];const q=market.latest[id]||{},h=market.h1[id]||{},m=market.m5[id]||{};const low=Number(q.low)||null,high=Number(q.high)||null;const hv=Number(h.highPriceVolume)||0,lv=Number(h.lowPriceVolume)||0,minVol=Math.min(hv,lv),maxVol=Math.max(hv,lv);const depth=minVol*(low||0);const net=low&&high?high-tax(high,it)-low:null;const roi=net!==null&&low>0?net/low*100:null;const age=Math.max(ageMin(q.lowTime),ageMin(q.highTime));const midH=Number(h.avgHighPrice)>0&&Number(h.avgLowPrice)>0?(Number(h.avgHighPrice)+Number(h.avgLowPrice))/2:null;const mid5=Number(m.avgHighPrice)>0&&Number(m.avgLowPrice)>0?(Number(m.avgHighPrice)+Number(m.avgLowPrice))/2:null;const deviation=midH&&mid5?(mid5/midH-1)*100:null;const limit=Number(it.limit)||0;const limitGP=limit*(low||0);const limitNet=net!==null?net*limit:null;const balance=maxVol?minVol/maxVol:0;const vol5=(Number(m.highPriceVolume)||0)+(Number(m.lowPriceVolume)||0);const vol1=hv+lv;const volRatio=vol1>0?vol5/(vol1/12):0;const suggestedInvest=minVol>0&&limit>0?Math.min(limit,Math.max(1,Math.floor(minVol*.25))):0;const suggestedFlip=minVol>0&&limit>0?Math.min(limit,Math.max(1,Math.floor(minVol))):0;return market.statsCache[id]={item:it,low,high,hv,lv,minVol,maxVol,depth,net,roi,age,midH,mid5,deviation,limit,limitGP,limitNet,balance,vol5,vol1,volRatio,suggestedInvest,suggestedFlip,lowTime:q.lowTime,highTime:q.highTime}}
function parseGp(value){
 const raw=String(value||'').trim().toLowerCase().replace(/,/g,'').replace(/\s+/g,'');
 if(!raw)return 0;
 const m=raw.match(/^([0-9]*\.?[0-9]+)([kmb])?$/);
 if(!m)return 0;
 return Math.max(0,Number(m[1])*({k:1e3,m:1e6,b:1e9}[m[2]||'']||1));
}
function cashStackValue(){return parseGp($('cashStack')?.value||$('flipCashStack')?.value||'')}
function flipPotential(s,planner=false){
 const cash=cashStackValue(),reservePct=Math.min(95,Math.max(0,Number($('cashReserve')?.value)||0)),itemPct=Math.min(100,Math.max(5,Number($('cashMaxPerItem')?.value)||25));
 const budget=planner?cash*(1-reservePct/100):cash,cap=planner?Math.min(budget*itemPct/100,budget):budget;
 const qty=Math.max(0,Math.min(s.suggestedFlip||0,s.limit||0,s.low>0&&Number.isFinite(cap)?Math.floor(cap/s.low):(s.suggestedFlip||0)));
 const cost=qty*(s.low||0),profit=qty*(s.net||0);
 return{qty,cost,profit,returnPct:cash>0?profit/cash*100:null};
}
const MIN_STACK_RETURN=.0005;
function executionConfidence(s){
 let score=0;
 if(s.age<=15)score+=20;else if(s.age<=60)score+=14;else if(s.age<=180)score+=6;
 if(s.minVol>=1000)score+=25;else if(s.minVol>=250)score+=20;else if(s.minVol>=50)score+=12;else if(s.minVol>=20)score+=5;
 if(s.balance>=.5)score+=20;else if(s.balance>=.25)score+=14;else if(s.balance>=.1)score+=7;
 if(s.roi!==null){if(s.roi<=3)score+=20;else if(s.roi<=8)score+=14;else if(s.roi<=15)score+=7}
 if(s.depth>=1000000)score+=15;else if(s.depth>=250000)score+=10;else if(s.depth>=100000)score+=5;
 return Math.min(100,score);
}
function executionConfidenceLabel(s){const score=executionConfidence(s);return{score,label:score>=75?'High':score>=50?'Medium':'Low',className:score>=75?'good':score>=50?'warn':'bad'}}
function flipScore(s){
 if(!s.low||!s.high||s.net===null||s.net<=0||s.age>180||s.limit<=0||s.minVol<1)return 0;
 const p=flipPotential(s),cash=cashStackValue(),clamp01=x=>Math.max(0,Math.min(1,x));
 if(cash>0&&p.profit<Math.max(1,cash*MIN_STACK_RETURN))return 0;
 const profitScore=clamp01(Math.log1p(Math.max(0,p.profit))/Math.log1p(100000000))*100;
 const impactScore=cash>0?clamp01(Math.log1p(Math.max(0,p.returnPct))/Math.log1p(10))*100:0;
 const liquidity=clamp01(Math.log1p(s.minVol)/Math.log1p(5000))*100;
 const freshness=clamp01(1-s.age/180)*100;
 return Math.round(profitScore*.35+impactScore*.50+liquidity*.10+freshness*.05);
}
function investScore(s){
 if(!s.low||!s.high||s.age>360||!s.limit)return 0;
 if(s.vol1<20||s.minVol<5||s.depth<30000||s.limitGP<100000)return 0;
 const trend=investmentTrends[String(s.item.id)]||{};
 const d24=trend['24h'],d7=trend['7d'],d30=trend['30d'];
 let score=30+Math.min(18,Math.log10(Math.max(1,s.depth))*2)+Math.min(12,s.limitGP/5000000);
 if(s.age>60)score-=10;if(s.age>180)score-=15;
 if(d30===undefined)score-=8;
 else if(d30!==null){if(d30>=2&&d30<=15)score+=10;else if(d30>15&&d30<=30)score+=3;else if(d30>30)score-=12;else if(d30< -10)score-=12;else if(d30<0)score-=5}
 if(d7!==undefined&&d7!==null){if(d7>=1&&d7<=8)score+=7;else if(d7>15)score-=8;else if(d7< -8)score-=10}
 if(d24!==undefined&&d24!==null){if(d30>2&&d30<18&&d24<=-1&&d24>=-5)score+=5;else if(d24>8)score-=6;else if(d24< -10)score-=10}
 if(s.balance<.15)score-=8;
 return Math.max(0,Math.min(95,Math.round(score)));
}
async function json(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('Market API returned HTTP '+r.status);return r.json()}
async function refresh(){if(busy)return;busy=true;$('refreshBtn').disabled=true;$('statusText').textContent='Refreshing market feed…';$('statusDot').className='dot';try{const [latest,h1,m5]=await Promise.all([json(API+'/latest'),json(API+'/1h'),json(API+'/5m')]);if(!market.mapping.length){market.mapping=await json(API+'/mapping');market.byId={};market.byName={};for(const it of market.mapping){market.byId[String(it.id)]=it;market.byName[norm(it.name)]=it}}market.latest=latest.data||latest;market.h1=h1.data||h1;market.m5=m5.data||m5;market.statsCache={};updateInvestmentUniverse();market.lastUpdated=Date.now();updateAlertSignals();market.stale=false;market.error=null;saveMarketCache();$('statusDot').className='dot ok';$('statusText').textContent='Live market feed connected';$('lastRefresh').textContent=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});$('dataHint').textContent='Latest trades + 1h / 5m aggregates';$('footStatus').textContent='Last successful market refresh: '+new Date().toLocaleString();renderAll()}catch(e){market.error=e.message;if(market.lastUpdated){market.stale=true;$('statusDot').className='dot bad';$('statusText').textContent='Showing cached data · refresh failed';$('dataHint').textContent='Cached snapshot · last updated '+new Date(market.lastUpdated).toLocaleString();$('footStatus').textContent='Refresh failed: '+e.message+' · Displaying last successful snapshot.'}else{$('statusDot').className='dot bad';$('statusText').textContent='Market feed unavailable';$('dataHint').textContent=e.message;$('footStatus').textContent='Unable to refresh: '+e.message}renderAll()}finally{busy=false;$('refreshBtn').disabled=false}}
function getItems(names){return names.map(byName).filter(Boolean)}
function row(s,mode){
 const score=mode==='flip'?flipScore(s):investScore(s),potential=flipPotential(s),cash=cashStackValue();
 const favoriteButton='<button class="ghost" data-favorite="'+mode+'" data-id="'+s.item.id+'">'+(isFavorite(mode,s.item.id)?'★ Saved':'☆ Add')+'</button>';
 if(mode==='invest'){
  const qty=s.suggestedInvest,trend=investmentTrends[String(s.item.id)]||{};
  return '<tr><td><span class="itemname item-link" data-item-detail="'+s.item.id+'">'+esc(s.item.name)+'</span><span class="small">'+(s.item.members?'Members':'F2P')+' · score '+(score||'—')+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td>'+['24h','7d','30d'].map(k=>'<td class="'+(trend[k]>0?'good':trend[k]<0?'bad':'')+'">'+(trend[k]===undefined?'<span class="small">Loading…</span>':trend[k]===null?'—':pct(trend[k],1))+'</td>').join('')+'<td>'+fmt(qty)+'</td><td>'+gp(qty*s.low)+'</td><td>'+favoriteButton+'</td></tr>';
 }
 const confidence=executionConfidenceLabel(s);
 return '<tr><td><span class="itemname item-link" data-item-detail="'+s.item.id+'">'+esc(s.item.name)+'</span><span class="small">'+(s.item.members?'Members':'F2P')+' · score '+(score||'—')+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td><td class="'+(s.net>0?'good':'bad')+'">'+(s.net===null?'—':(s.net>0?'+':'')+fmt(s.net)+' GP')+'</td><td>'+fmt(cash>0?potential.qty:s.suggestedFlip)+'</td><td class="'+(potential.profit>0?'good':'')+'">'+(cash>0?(potential.profit>0?'+':'')+gp(potential.profit):'Enter cash stack')+'</td><td class="'+(potential.returnPct>0?'good':'bad')+'">'+(cash>0?pct(potential.returnPct,3):'Enter cash stack')+'</td><td><span class="pill '+confidence.className+'">'+confidence.label+' · '+confidence.score+'</span></td><td>'+favoriteButton+'</td></tr>';
}
function renderInvest(){const q=$('investSearch').value.toLowerCase();const rows=getItems(investItems).map(stats).filter(s=>s.item.name.toLowerCase().includes(q)).sort((a,b)=>investScore(b)-investScore(a));$('investRows').innerHTML=rows.length?rows.map(s=>row(s,'invest')).join(''):'<tr><td colspan="9" class="empty">No matching item data is available yet.</td></tr>'}
function isCommodity(it){return !blocked.test(it.name)&&commodity.test(it.name)&&!/^feather$/i.test(it.name)&&Number(it.limit)>0}
let alertSignals={};let alertScanCount=0;
const ALERT_STATE_KEY='osrsGeConfirmedAlertsV1';
function restoreAlertSignals(){try{const saved=JSON.parse(localStorage.getItem(ALERT_STATE_KEY)||'{}');const now=Date.now();alertSignals=Object.fromEntries(Object.entries(saved.signals||{}).filter(([,v])=>now-Number(v.lastSeen||0)<=180000));alertScanCount=Number(saved.scanCount)||0}catch(e){alertSignals={};alertScanCount=0}}
function saveAlertSignals(){try{localStorage.setItem(ALERT_STATE_KEY,JSON.stringify({signals:alertSignals,scanCount:alertScanCount}))}catch(e){}}
function updateAlertSignals(){
 const now=Date.now(),next={};let scanned=0;
 for(const it of market.mapping){
  if(!isCommodity(it))continue;
  const s=stats(it);if(!s.low||!s.high||s.age>60||s.minVol<20)continue;scanned++;
  const found=[];
  if(s.deviation!==null&&Math.abs(s.deviation)>=5&&s.vol5>=80)found.push({type:'price divergence',title:it.name+' · sustained short-term price divergence',body:'The 5-minute midpoint differs from the 1-hour midpoint by '+pct(s.deviation)+', with '+fmt(s.vol5)+' trades recorded in the latest five minutes.',value:Math.abs(s.deviation),level:Math.abs(s.deviation)>=10?'high':'medium'});
  if(s.volRatio>=4&&s.vol5>=100&&s.vol1>=200)found.push({type:'volume spike',title:it.name+' · sustained unusual trading activity',body:'Recent 5-minute volume is '+s.volRatio.toFixed(1)+'× its 1-hour per-five-minute average ('+fmt(s.vol5)+' units).',value:s.volRatio,level:s.volRatio>=8?'high':'medium'});
  if(s.net>0&&s.roi>=12&&(s.balance<.25||s.depth<100000))found.push({type:'liquidity warning',title:it.name+' · wide spread with weak liquidity',body:'The quoted net spread is '+pct(s.roi,1)+' but two-sided volume is imbalanced or the hourly depth proxy is shallow. Do not assume the margin is executable.',value:s.roi,level:s.roi>=20?'high':'medium'});
  if(found.length){
   found.sort((a,b)=>(b.level==='high'?1:0)-(a.level==='high'?1:0)||b.value-a.value);
   const key=String(it.id),prior=alertSignals[key],highest=found[0];
   next[key]={type:'combined',title:it.name+' · '+found.map(x=>x.type).join(' + '),body:found.map(x=>x.body).join(' '),value:Math.max(...found.map(x=>x.value)),level:found.some(x=>x.level==='high')?'high':'medium',itemId:key,count:prior&&now-Number(prior.lastSeen)<=180000?Math.min(99,prior.count+1):1,lastSeen:now};
  }
 }
 alertSignals=next;alertScanCount=scanned;saveAlertSignals();
}
function renderAlerts(){
 const now=Date.now(),alerts=Object.values(alertSignals).filter(a=>a.count>=2&&now-Number(a.lastSeen)<=180000).sort((a,b)=>(b.level==='high'?1:0)-(a.level==='high'?1:0)||b.value-a.value);
 $('alertCount').textContent=String(alerts.length);$('alertTabCount').textContent=alerts.length?'('+alerts.length+')':'';
 $('alertRows').innerHTML=alerts.length?'<div class="small" style="grid-column:1/-1;margin-bottom:4px">Scanned '+fmt(alertScanCount)+' eligible commodities. Signals must persist across at least two successful market refreshes; only the strongest 30 are shown.</div>'+alerts.slice(0,30).map(a=>'<div class="alert '+a.level+'"><strong>'+esc(a.title)+' <span class="pill '+(a.level==='high'?'bad':'warn')+'">'+a.level.toUpperCase()+'</span></strong><span class="small">'+esc(a.body)+'</span><span class="small">Confirmed across '+a.count+' refreshes.</span></div>').join(''):'<div class="alert info"><strong>No confirmed market alerts</strong><span class="small">Signals must persist across two successful refreshes and meet minimum freshness and liquidity requirements. This does not mean every market is safe or profitable.</span></div>';
}
function renderMetrics(){const inv=getItems(investItems);$('investCount').textContent=inv.length+' items';if(!$('flipCount').textContent||$('flipCount').textContent==='—')$('flipCount').textContent='—'}
function renderFavorites(){
 const flipFavs=favorites.flip.map(id=>market.byId[String(id)]).filter(Boolean).map(stats);
 const investFavs=favorites.invest.map(id=>market.byId[String(id)]).filter(Boolean).map(stats);
 $('favoriteFlipRows').innerHTML=flipFavs.length?flipFavs.map(s=>{const p=flipPotential(s),c=executionConfidenceLabel(s);return '<tr><td><span class="itemname item-link" data-item-detail="'+s.item.id+'">'+esc(s.item.name)+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td><td>'+gp(s.net)+'</td><td>'+fmt(p.qty)+'</td><td>'+gp(p.profit)+'</td><td>'+pct(p.returnPct,3)+'</td><td><span class="pill '+c.className+'">'+c.label+'</span></td><td><button class="ghost" data-favorite="flip" data-id="'+s.item.id+'">Remove</button></td></tr>'}).join(''):'<tr><td colspan="9" class="empty">No active flipping favorites yet. Add items from the Active Flipping tab.</td></tr>';
 $('favoriteInvestRows').innerHTML=investFavs.length?investFavs.map(s=>{const t=investmentTrends[String(s.item.id)]||{};return '<tr><td><span class="itemname item-link" data-item-detail="'+s.item.id+'">'+esc(s.item.name)+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td>'+['24h','7d','30d'].map(k=>'<td>'+(t[k]===undefined?'Loading…':t[k]===null?'—':pct(t[k],1))+'</td>').join('')+'<td>'+fmt(s.suggestedInvest)+'</td><td>'+gp(s.suggestedInvest*s.low)+'</td><td><button class="ghost" data-favorite="invest" data-id="'+s.item.id+'">Remove</button></td></tr>'}).join(''):'<tr><td colspan="9" class="empty">No investment favorites yet. Add items from the Investment Watchlist.</td></tr>';
}
function renderAll(){renderInvest();renderFlips();renderScanner();renderAlerts();renderMetrics();renderPlanner();renderPotions();renderFavorites();loadInvestmentTrends()}
function setTab(tab){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('.tabpage').forEach(p=>p.classList.toggle('hide',p.id!=='tab-'+tab))}
async function showHistory(id){const item=market.byId[String(id)];if(!item)return;const box=$('historyBox');box.classList.add('show');box.textContent='Loading seven-day trend for '+item.name+'…';try{const data=await json(API+'/timeseries?id='+id+'&lookback=7d');const pts=(data.data||[]).map(p=>({p:Number(p.avgHighPrice)>0&&Number(p.avgLowPrice)>0?(Number(p.avgHighPrice)+Number(p.avgLowPrice))/2:null})).filter(x=>x.p);if(pts.length<2)throw new Error('Not enough observations.');const change=(pts.at(-1).p/pts[0].p-1)*100;box.innerHTML='<strong>'+esc(item.name)+'</strong> · 7-day averaged-price change: <b class="'+(change>=0?'good':'bad')+'">'+pct(change,2)+'</b> · '+pts.length+' observations. <span class="small">Averages are historical summaries, not executable quotes.</span>'}catch(e){box.textContent='Could not load seven-day trend: '+e.message}}
function wire(){document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));$('refreshBtn').addEventListener('click',refresh);$('refreshRate').addEventListener('change',()=>{if(timer)clearInterval(timer);const seconds=Number($('refreshRate').value);if(seconds>0)timer=setInterval(refresh,seconds*1000)});$('investSearch').addEventListener('input',renderInvest);$('flipSearch').addEventListener('input',()=>{flipPage=1;renderFlips()});$('scanSearch').addEventListener('input',renderScanner);$('scanMode').addEventListener('change',renderScanner);$('scanBtn').addEventListener('click',renderScanner);$('alertsRefresh').addEventListener('click',refresh);['cashStack','cashReserve','cashMaxPerItem'].forEach(id=>$(id).addEventListener('input',()=>{if(id==='cashStack')$('flipCashStack').value=$('cashStack').value;renderPlanner();renderFlips();renderScanner()}));$('flipCashStack').addEventListener('input',()=>{$('cashStack').value=$('flipCashStack').value;renderPlanner();renderFlips();renderScanner()});$('potionSearch').addEventListener('input',renderPotions);$('potionSort').addEventListener('change',renderPotions);document.body.addEventListener('click',e=>{const fav=e.target.closest('[data-favorite]');if(fav){toggleFavorite(fav.dataset.favorite,fav.dataset.id);renderAll();return}const item=e.target.closest('[data-item-detail]');if(item){toggleItemDetails(item.dataset.itemDetail,item);return}const b=e.target.closest('[data-history]');if(b)toggleItemDetails(b.dataset.history,b)})}

let flipPage=1,flipSort={index:6,direction:'desc'};
const flipPageSize=10;
const investmentTrends={};let investmentTrendLoading=false;
const INVEST_TREND_CACHE_KEY='osrsGeInvestmentTrendsV1';
function restoreInvestmentTrendCache(){
 try{const saved=JSON.parse(localStorage.getItem(INVEST_TREND_CACHE_KEY)||'{}');for(const [id,value] of Object.entries(saved)){if(value&&Number.isFinite(Number(value.savedAt)))investmentTrends[id]=value}}catch(e){}
}
function saveInvestmentTrendCache(){try{localStorage.setItem(INVEST_TREND_CACHE_KEY,JSON.stringify(investmentTrends))}catch(e){}}
async function loadInvestmentTrends(){
 if(investmentTrendLoading||!market.mapping.length)return;
 investmentTrendLoading=true;const items=getItems(investItems);let cursor=0;
 async function worker(){
  while(cursor<items.length){
   const it=items[cursor++],id=String(it.id),cached=investmentTrends[id];
   if(cached&&Date.now()-Number(cached.savedAt||0)<6*60*60*1000)continue;
   try{
    const d=await json(API+'/timeseries?id='+id+'&lookback=30d'),pts=(d.data||[]).filter(p=>Number(p.avgHighPrice)>0||Number(p.avgLowPrice)>0).map(p=>({t:Number(p.timestamp),v:((Number(p.avgHighPrice)||Number(p.avgLowPrice))+(Number(p.avgLowPrice)||Number(p.avgHighPrice)))/2})).filter(p=>p.t&&p.v>0);
    const now=Date.now()/1000,current=pts.at(-1)?.v||null;
    const change=days=>{if(!current)return null;const target=now-days*86400;let old=null;for(const p of pts){if(p.t<=target)old=p;else break}return old?((current/old.v)-1)*100:null};
    investmentTrends[id]={'24h':change(1),'7d':change(7),'30d':change(30),savedAt:Date.now()};
    saveInvestmentTrendCache();
   }catch(e){if(!cached)investmentTrends[id]={'24h':null,'7d':null,'30d':null,savedAt:0}}
  }
  renderInvest();
 }
 await Promise.all([worker(),worker(),worker()]);
 investmentTrendLoading=false;
}
function flipSortValue(s,index){
 const p=flipPotential(s);
 return [s.item.name,s.low,s.high,s.net,p.qty,p.profit,p.returnPct,executionConfidence(s),isFavorite('flip',s.item.id)?1:0][index];
}
function renderFlips(){
 const q=$('flipSearch').value.trim().toLowerCase();
 const passing=market.mapping.map(stats).filter(s=>s.item.name.toLowerCase().includes(q)&&s.low&&s.high&&flipScore(s)>0);
 passing.sort((a,b)=>{
  const x=flipSortValue(a,flipSort.index),y=flipSortValue(b,flipSort.index);
  const cmp=typeof x==='number'&&typeof y==='number'?x-y:String(x??'').localeCompare(String(y??''),undefined,{numeric:true,sensitivity:'base'});
  return flipSort.direction==='asc'?cmp:-cmp;
 });
 const pageCount=Math.max(1,Math.ceil(passing.length/flipPageSize));
 flipPage=Math.min(Math.max(1,flipPage),pageCount);
 const start=(flipPage-1)*flipPageSize,visible=passing.slice(start,start+flipPageSize);
 $('flipRows').innerHTML=visible.length?visible.map(s=>row(s,'flip')).join(''):'<tr><td colspan="9" class="empty">No items currently meet the flip filters. Try the Market scanner to inspect any GE item.</td></tr>';
 $('flipCount').textContent=passing.length.toLocaleString()+' qualifying';
 $('flipPageInfo').textContent=passing.length?('Page '+flipPage+' of '+pageCount+' · '+(start+1)+'–'+Math.min(start+flipPageSize,passing.length)+' of '+passing.length):'Page 1 of 1 · 0 items';
 document.querySelectorAll('#flipPagination [data-flip-page]').forEach(b=>{b.disabled=passing.length===0||(b.dataset.flipPage==='first'||b.dataset.flipPage==='prev'?flipPage===1:b.dataset.flipPage==='last'||b.dataset.flipPage==='next'?flipPage===pageCount:false)});
 const headers=$('flipTable').querySelectorAll('thead th');
 headers.forEach((h,i)=>{h.classList.toggle('sort-asc',i===flipSort.index&&flipSort.direction==='asc');h.classList.toggle('sort-desc',i===flipSort.index&&flipSort.direction==='desc');h.dataset.sortDirection=i===flipSort.index?flipSort.direction:'none'});
}
function updateInvestmentUniverse(){
 const eligible=market.mapping.filter(isCommodity).map(stats).filter(s=>s.low&&s.high&&s.age<=360&&s.vol1>=20&&s.minVol>=5&&s.depth>=30000&&s.limitGP>=100000);
 eligible.sort((a,b)=>(Math.log1p(b.depth)+Math.log1p(b.limitGP)*.35)-(Math.log1p(a.depth)+Math.log1p(a.limitGP)*.35));
 const dynamic=eligible.slice(0,40).map(s=>s.item.name);
 const seen=new Set();investItems=[...preferredInvestItems,...dynamic].filter(name=>{const key=norm(name);if(seen.has(key))return false;seen.add(key);return true});
}
function renderScanner(){
 if(!market.mapping.length)return;
 const mode=$('scanMode').value,q=$('scanSearch').value.trim().toLowerCase();
 let rows=market.mapping.map(stats).filter(s=>!q||s.item.name.toLowerCase().includes(q)||String(s.item.id)===q);
 if(mode==='flip')rows=rows.filter(s=>flipScore(s)>0).sort((a,b)=>flipScore(b)-flipScore(a));
 else if(mode==='invest')rows=rows.filter(s=>investScore(s)>0).sort((a,b)=>investScore(b)-investScore(a));
 else rows=rows.sort((a,b)=>Math.max(flipScore(b),investScore(b))-Math.max(flipScore(a),investScore(a)));
 const total=rows.length;rows=rows.slice(0,250);
 $('scanRows').innerHTML=rows.length?rows.map(s=>'<tr><td><span class="itemname">'+esc(s.item.name)+'</span><span class="small">ID '+s.item.id+' · '+(s.item.members?'Members':'F2P')+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td><td class="'+(s.net>0?'good':'bad')+'">'+(s.net===null?'—':(s.net>0?'+':'')+fmt(s.net)+' GP')+'</td><td class="'+(s.limitNet>0?'good':s.limitNet!==null&&s.limitNet<0?'bad':'')+'">'+(s.limitNet===null?'—':(s.limitNet>0?'+':'')+gp(s.limitNet))+' <span class="small">· '+fmt(s.limit)+' units</span></td><td>'+(s.roi===null?'—':pct(s.roi,2))+'</td><td>'+fmt(s.hv)+' / '+fmt(s.lv)+'</td><td>'+gp(s.depth)+'</td><td>'+fmt(s.limit)+'</td><td>'+(s.deviation===null?'—':pct(s.deviation))+'</td><td>'+(flipScore(s)||'—')+'</td><td><div class="actions"><button class="ghost" data-history="'+s.item.id+'">Chart</button></div></td></tr>').join(''):'<tr><td colspan="12" class="empty">'+(q?'No catalogue item matches this search.':'No items available.')+'</td></tr>';
 if(total>250)$('footStatus').textContent='Showing top 250 of '+total.toLocaleString()+' matches. Search by item name or ID to narrow results.';
}
async function renderInlineHistory(container,id,lookback){
 lookback=lookback||'7d';const item=market.byId[String(id)];if(!item)return;
 container.innerHTML='<div class="chart-head"><div><strong>'+esc(item.name)+'</strong> <span class="small">· Historical GE prices</span></div><div class="actions"><select data-chart-period><option value="24h">24 hours</option><option value="7d" selected>7 days</option><option value="30d">30 days</option><option value="6m">6 months</option><option value="1y">1 year</option></select><button data-detail-close>Close details</button></div></div><div data-chart-body class="small">Loading historical prices…</div>';
 const period=container.querySelector('[data-chart-period]');period.value=lookback;period.addEventListener('change',()=>renderInlineHistory(container,id,period.value));
 container.querySelector('[data-detail-close]').addEventListener('click',()=>container.closest('.detail-row')?.remove());
 try{
  const data=await json(API+'/timeseries?id='+id+'&lookback='+lookback),pts=(data.data||[]).filter(p=>Number(p.avgHighPrice)>0||Number(p.avgLowPrice)>0);
  if(pts.length<2)throw new Error('Not enough historical observations for this item.');
  const vals=pts.flatMap(p=>[Number(p.avgHighPrice)||null,Number(p.avgLowPrice)||null]).filter(v=>v!==null),min=Math.min(...vals),max=Math.max(...vals),pad=Math.max((max-min)*.12,max*.015,1),lo=min-pad,hi=max+pad,W=920,H=300,L=82,R=18,T=18,B=38;
  const X=i=>L+i*(W-L-R)/(pts.length-1),Y=v=>T+(hi-v)*(H-T-B)/(hi-lo);
  const path=key=>pts.map((p,i)=>{const v=Number(p[key]);return v>0?(i?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1):''}).filter(Boolean).join(' ');
  let grid='';for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,yy=Y(v);grid+='<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#2c4033"/><text x="'+(L-10)+'" y="'+(yy+4)+'" fill="#9bad9f" font-size="11" text-anchor="end">'+gp(v)+'</text>';}
  const start=new Date(pts[0].timestamp*1000).toLocaleDateString(),end=new Date(pts.at(-1).timestamp*1000).toLocaleDateString(),first=Number(pts[0].avgHighPrice)||Number(pts[0].avgLowPrice),last=Number(pts.at(-1).avgHighPrice)||Number(pts.at(-1).avgLowPrice),change=first?(last/first-1)*100:null;
  const body=container.querySelector('[data-chart-body]');
  body.innerHTML='<div class="chart-wrap" style="position:relative"><svg class="price-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(item.name)+' historical average prices">'+grid+'<path d="'+path('avgHighPrice')+'" fill="none" stroke="#d8ad62" stroke-width="2.7"/><path d="'+path('avgLowPrice')+'" fill="none" stroke="#82b8d6" stroke-width="2.7"/><line data-hover-line x1="0" y1="'+T+'" x2="0" y2="'+(H-B)+'" stroke="#e8e2d4" stroke-dasharray="4 4" opacity="0"/><circle data-hover-high r="5" fill="#d8ad62" stroke="#111824" stroke-width="2" opacity="0"/><circle data-hover-low r="5" fill="#82b8d6" stroke="#111824" stroke-width="2" opacity="0"/><rect data-chart-hit x="'+L+'" y="'+T+'" width="'+(W-L-R)+'" height="'+(H-T-B)+'" fill="transparent" style="cursor:crosshair"/><text x="'+L+'" y="'+(H-8)+'" fill="#a7a092" font-size="11">'+start+'</text><text x="'+(W-R)+'" y="'+(H-8)+'" fill="#a7a092" font-size="11" text-anchor="end">'+end+'</text></svg><div class="chart-tooltip" data-chart-tooltip></div></div><div class="chart-legend"><span class="legend-high">Average instant-buy (high)</span><span class="legend-low">Average instant-sell (low)</span><span class="small">Hover or tap chart to inspect exact observations.</span></div><p class="fineprint">'+pts.length+' observations · Approximate change: <b class="'+(change>=0?'good':'bad')+'">'+(change===null?'—':pct(change,2))+'</b>. Historical averages are not executable quotes; periods may contain gaps.</p>';
  const svg=body.querySelector('svg'),hit=body.querySelector('[data-chart-hit]'),tip=body.querySelector('[data-chart-tooltip]'),vline=body.querySelector('[data-hover-line]'),dotHigh=body.querySelector('[data-hover-high]'),dotLow=body.querySelector('[data-hover-low]'),wrap=body.querySelector('.chart-wrap');
  const observations=pts.map((p,i)=>({p,i,high:Number(p.avgHighPrice)||null,low:Number(p.avgLowPrice)||null,x:X(i)}));
  function inspect(ev){const rect=svg.getBoundingClientRect(),x=(ev.clientX-rect.left)/rect.width*W,idx=Math.max(0,Math.min(pts.length-1,Math.round((x-L)*(pts.length-1)/(W-L-R)))),o=observations[idx],yh=o.high?Y(o.high):null,yl=o.low?Y(o.low):null;vline.setAttribute('x1',o.x);vline.setAttribute('x2',o.x);vline.setAttribute('opacity','0.75');dotHigh.setAttribute('cx',o.x);dotHigh.setAttribute('cy',yh||T);dotHigh.setAttribute('opacity',yh?'1':'0');dotLow.setAttribute('cx',o.x);dotLow.setAttribute('cy',yl||T);dotLow.setAttribute('opacity',yl?'1':'0');tip.innerHTML='<b>'+new Date(o.p.timestamp*1000).toLocaleString()+'</b>'+(o.high?'<div style="color:#d8ad62">High / instant-buy: '+fmt(o.high)+' GP</div>':'')+(o.low?'<div style="color:#82b8d6">Low / instant-sell: '+fmt(o.low)+' GP</div>':'');tip.style.display='block';tip.style.left=Math.max(4,Math.min(wrap.clientWidth-180,(o.x/W)*wrap.clientWidth+10))+'px';tip.style.top='8px'}
  hit.addEventListener('mousemove',inspect);hit.addEventListener('touchstart',e=>{if(e.touches[0])inspect(e.touches[0])},{passive:true});hit.addEventListener('touchmove',e=>{if(e.touches[0])inspect(e.touches[0])},{passive:true});hit.addEventListener('mouseleave',()=>{tip.style.display='none';vline.setAttribute('opacity','0');dotHigh.setAttribute('opacity','0');dotLow.setAttribute('opacity','0')});
 }catch(e){const body=container.querySelector('[data-chart-body]');if(body)body.textContent='Could not load price history: '+e.message;}
}
function toggleItemDetails(id,anchor){
 const row=anchor.closest('tr');if(!row)return;const next=row.nextElementSibling;
 if(next&&next.classList.contains('detail-row')){next.remove();return;}
 row.closest('table').querySelectorAll('.detail-row').forEach(el=>el.remove());
 const item=market.byId[String(id)],s=item?stats(item):null;if(!s)return;const isFlip=row.closest('table').id==='flipTable';
 const detail=document.createElement('tr');detail.className='detail-row';
 const cells=isFlip?'<div><span>Net profit / item</span><b>'+gp(s.net)+'</b></div><div><span>Full GE-limit net (theoretical)</span><b>'+gp(s.limitNet)+'</b></div><div><span>1h buy / sell volume</span><b>'+fmt(s.hv)+' / '+fmt(s.lv)+'</b></div><div><span>Two-way GP proxy</span><b>'+gp(s.depth)+'</b></div><div><span>GE buy limit / 4h</span><b>'+fmt(s.limit)+'</b></div><div><span>Cash-stack gain at suggested qty.</span><b>'+pct(flipPotential(s).returnPct,3)+'</b></div><div><span>Quote age</span><b>'+ageLabel(s.age)+'</b></div><div><span>Flip score</span><b>'+flipScore(s)+'</b></div>':'<div><span>1h buy / sell volume</span><b>'+fmt(s.hv)+' / '+fmt(s.lv)+'</b></div><div><span>GE buy limit / 4h</span><b>'+fmt(s.limit)+'</b></div><div><span>Suggested quantity</span><b>'+fmt(s.suggestedInvest)+'</b></div><div><span>Estimated capital</span><b>'+gp(s.suggestedInvest*s.low)+'</b></div><div><span>5m vs 1h midpoint</span><b>'+pct(s.deviation)+'</b></div><div><span>Quote age</span><b>'+ageLabel(s.age)+'</b></div><div><span>Investment score</span><b>'+investScore(s)+'</b></div>';
 detail.innerHTML='<td colspan="'+row.children.length+'"><div class="inline-detail"><div class="detail-stats">'+cells+'</div><div class="history-slot"></div></div></td>';row.after(detail);renderInlineHistory(detail.querySelector('.history-slot'),id,'7d');
}

document.body.addEventListener('click',e=>{const b=e.target.closest('[data-potion-toggle]');if(b){const el=$(b.dataset.potionToggle);if(el)el.classList.toggle('hide');b.textContent=el&&!el.classList.contains('hide')?'Hide dose options':'Show dose options';}});

function potionGroups(){
 const groups={};
 for(const it of market.mapping){
  const m=String(it.name).match(/^(.*?)\s*\(([1-4])\)$/);
  if(!m||!/(potion|brew)/i.test(m[1]))continue;
  const base=m[1].trim(),key=norm(base);
  if(!groups[key])groups[key]={name:base,variants:{}};
  groups[key].variants[Number(m[2])]=it;
 }
 return Object.values(groups).sort((a,b)=>a.name.localeCompare(b.name));
}
function potionRoute(g){
 let best=null;
 for(const [a,src] of Object.entries(g.variants)){
  const da=Number(a),s=stats(src);if(!s.low||s.age>60)continue;
  for(const [b,dst] of Object.entries(g.variants)){
   const db=Number(b),t=stats(dst);if(!t.high||t.age>60)continue;
   const gcd=(x,y)=>y?gcd(y,x%y):x,lcm=da*db/gcd(da,db);
   const buyCount=lcm/da,sellCount=lcm/db,cost=buyCount*s.low,revenue=sellCount*(t.high-tax(t.high,t.item)),profit=revenue-cost;
   const rawSuggested=s.minVol>0&&t.minVol>0?Math.max(0,Math.min(s.limit,Math.floor(s.minVol*.10),Math.floor(Math.floor(t.minVol*.10)*db/da))):0;const suggestedBuy=Math.floor(rawSuggested/buyCount)*buyCount;const batches=suggestedBuy/buyCount;const attainableProfit=batches*profit;const r={source:src,target:dst,ss:s,ts:t,buyCount,sellCount,doses:lcm,cost,revenue,profit,roi:cost?profit/cost*100:null,suggestedBuy,batches,attainableProfit,attainableCost:batches*cost};
   if(!best||r.attainableProfit>best.attainableProfit)best=r;
  }
 }
 return best;
}
function renderPotions(){
 const q=$('potionSearch').value.trim().toLowerCase(),sort=$('potionSort').value;
 const ranked=potionGroups().filter(g=>!q||g.name.toLowerCase().includes(q)).map(g=>({g,route:potionRoute(g)}));
 ranked.sort((a,b)=>sort==='name'?a.g.name.localeCompare(b.g.name):sort==='roi'?(b.route?.roi||0)-(a.route?.roi||0):(b.route?.attainableProfit||0)-(a.route?.attainableProfit||0)||a.g.name.localeCompare(b.g.name));
 $('potionRows').innerHTML=ranked.length?ranked.map(({g,route},i)=>{
  const id='potion-'+i,profit=route?.attainableProfit||0;
  const summary=profit>0?'<span class="pill good">Est. net +'+fmt(profit)+' GP · '+fmt(route.suggestedBuy)+' buy</span>':'<span class="pill warn">No profitable executable batch at current volume</span>';
  const rows=Object.entries(g.variants).sort((a,b)=>Number(a[0])-Number(b[0])).map(([dose,it])=>{
   const s=stats(it),unit=s.low?s.low/Number(dose):null;
   return '<tr><td><span class="itemname item-link" data-item-detail="'+it.id+'">'+esc(it.name)+'</span></td><td>'+fmt(s.low)+'</td><td>'+fmt(s.high)+'</td><td>'+(unit===null?'—':gp(unit)+'/dose')+'</td><td>'+fmt(s.hv)+' / '+fmt(s.lv)+'</td><td>'+fmt(s.suggestedFlip)+'</td><td>'+ageLabel(s.age)+'</td><td><span class="small">Click item name for chart</span></td></tr>';
  }).join('');
  const rec=route?'<div class="alert info"><strong>'+(profit>0?'Best estimated decant route':'Best available route (no full batch fits current volume)')+'</strong><span class="small">Suggested buy: '+fmt(route.suggestedBuy)+' × '+esc(route.source.name)+'. Decant and sell '+fmt(route.batches*route.sellCount)+' × '+esc(route.target.name)+'. Estimated cost: '+fmt(route.attainableCost)+' GP · after-tax proceeds: '+fmt(route.batches*route.revenue)+' GP · estimated net: <b class="'+(profit>0?'good':'bad')+'">'+(profit>0?'+':'')+fmt(profit)+' GP</b> ('+pct(route.roi,2)+' ROI). One route batch requires '+route.buyCount+' source potions and yields '+route.sellCount+' target potions.</span></div>':'<p class="small">Insufficient fresh prices to calculate a route.</p>';
  return '<div class="panel" style="margin:9px 0;padding:12px"><div class="panel-head"><div><h3 style="margin:0 0 5px;font-size:14px">'+esc(g.name)+'</h3>'+summary+'</div><button data-potion-toggle="'+id+'">Show dose options</button></div><div id="'+id+'" class="hide">'+rec+'<div class="table-wrap"><table style="min-width:650px"><thead><tr><th>Dose option</th><th>Buy low</th><th>Sell high</th><th>Buy low / dose</th><th>1h volume</th><th>Suggested buy qty.</th><th>Quote age</th><th>History</th></tr></thead><tbody>'+rows+'</tbody></table></div></div></div>';
 }).join(''):'<div class="empty">No potion dose families match this search.</div>';
}

document.addEventListener('click',e=>{
 const pageButton=e.target.closest('[data-flip-page]');
 if(pageButton){const action=pageButton.dataset.flipPage;if(action==='first')flipPage=1;else if(action==='prev')flipPage=Math.max(1,flipPage-1);else if(action==='next')flipPage++;else if(action==='last'){const q=$('flipSearch').value.trim().toLowerCase();const count=Math.max(1,Math.ceil(market.mapping.map(stats).filter(s=>s.low&&s.high&&flipScore(s)>0&&s.item.name.toLowerCase().includes(q)).length/flipPageSize));flipPage=count}renderFlips();return}
 const th=e.target.closest('th');if(!th)return;const table=th.closest('table');if(!table)return;
 if(table.id==='flipTable'){const headers=[...th.parentElement.children],idx=headers.indexOf(th);if(idx<0)return;flipSort={index:idx,direction:flipSort.index===idx&&flipSort.direction==='desc'?'asc':'desc'};flipPage=1;renderFlips();return}
 const headers=[...th.parentElement.children],idx=headers.indexOf(th),body=table.tBodies[0];if(idx<0||!body)return;
 const dir=th.dataset.sortDirection==='asc'?'desc':'asc';
 headers.forEach(h=>{h.classList.remove('sort-asc','sort-desc');h.dataset.sortDirection='none';h.classList.add('sortable')});
 th.dataset.sortDirection=dir;th.classList.add(dir==='asc'?'sort-asc':'sort-desc');
 const value=row=>{const raw=(row.cells[idx]?.innerText||'').trim().replace(/,/g,'').replace(/\s*GP$/i,'').replace(/[+%]/g,'');const m=raw.match(/^(-?\d+(?:\.\d+)?)([KMB])?$/i);if(m)return Number(m[1])*({K:1e3,M:1e6,B:1e9}[(m[2]||'').toUpperCase()]||1);return raw.toLowerCase()};
 const rows=[...body.rows].filter(r=>!r.classList.contains('detail-row'));
 rows.sort((a,b)=>{const x=value(a),y=value(b),cmp=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});return dir==='asc'?cmp:-cmp});
 rows.forEach(r=>body.appendChild(r));
});
document.querySelectorAll('table thead th').forEach(th=>th.classList.add('sortable'));

wire();restoreFavorites();restoreInvestmentTrendCache();restoreAlertSignals();if(restoreMarketCache()){renderAll();$('statusDot').className='dot';$('statusText').textContent='Showing saved market snapshot · refreshing';$('lastRefresh').textContent=new Date(market.lastUpdated).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});$('dataHint').textContent='Cached snapshot · refresh in progress';$('footStatus').textContent='Cached market snapshot from '+new Date(market.lastUpdated).toLocaleString()+' · verifying live data…'}else renderAll();timer=setInterval(refresh,60000);refresh();
})();
