const $=id=>document.getElementById(id);
const state={mode:'driving',user:null,start:null,end:null,routeLayer:null,markers:[],routes:[],activeRoute:0,filters:new Set(),destWeather:null,navigating:false,navWatch:null,userMarker:null,nextStep:0,arrivalRadiusM:35,arrived:false};
const map=L.map('map',{zoomControl:false}).setView([53.0793,8.8017],13);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
L.control.zoom({position:'bottomright'}).addTo(map);
const startMarker=L.marker([53.0793,8.8017]).addTo(map).bindPopup('Start');
const endMarker=L.marker([53.083,8.813]).addTo(map).bindPopup('Ziel');
const routeStyle={weight:8,opacity:.92,color:'#3478f6'};
const modeMap={driving:'driving',cycling:'bike',walking:'foot'};
const poiQueries={fuel:'amenity=fuel',charging:'amenity=charging_station',parking:'amenity=parking',pharmacy:'amenity=pharmacy',restaurant:'amenity=restaurant'};

function init(){
  $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>activateTab(b.dataset.tab));
  $('modeTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#modeTabs button').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.mode=b.dataset.mode});
  $('filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{b.classList.toggle('active');state.filters.has(b.dataset.filter)?state.filters.delete(b.dataset.filter):state.filters.add(b.dataset.filter)});
  document.querySelectorAll('[data-poi]').forEach(b=>b.onclick=()=>loadPOI(b.dataset.poi));
  $('locateBtn').onclick=locate;$('routeBtn').onclick=buildRoute;$('startNavBtn').onclick=startNavigation;$('stopNavBtn').onclick=stopNavigation;
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  loadWeather(53.0793,8.8017);
}
function activateTab(id){document.querySelectorAll('.tabs button,.pane').forEach(x=>x.classList.remove('active'));document.querySelector(`[data-tab="${id}"]`).classList.add('active');$(id).classList.add('active')}
function locate(){
  if(!navigator.geolocation)return alert('Standort wird von diesem Gerät nicht unterstützt.');
  navigator.geolocation.getCurrentPosition(p=>{state.user=[p.coords.latitude,p.coords.longitude];state.start=state.user;startMarker.setLatLng(state.user).bindPopup('Mein Standort');map.setView(state.user,16);loadWeather(...state.user)},()=>alert('Standortfreigabe wurde abgelehnt. Du kannst trotzdem eine Startadresse eingeben.'),{enableHighAccuracy:true,timeout:10000});
}
async function geocode(q){
  q=(q||'').trim(); if(!q)throw new Error('Bitte Adresse eingeben.');
  if(q.toLowerCase().includes('mein standort')){ if(state.user)return state.user; return [53.0793,8.8017]; }
  const nom=`https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(q)}`;
  const res=await fetch(nom,{headers:{'Accept':'application/json'}}); const data=await res.json();
  if(!data.length)throw new Error('Adresse nicht gefunden. Bitte genauer eingeben.');
  return [parseFloat(data[0].lat),parseFloat(data[0].lon)];
}
function profile(){return modeMap[state.mode]||'driving'}
async function buildRoute(){
  try{
    $('routeBtn').textContent='Lädt…';
    state.start=await geocode($('startInput').value); state.end=await geocode($('endInput').value);
    startMarker.setLatLng(state.start); endMarker.setLatLng(state.end);
    const url=`https://router.project-osrm.org/route/v1/${profile()}/${state.start[1]},${state.start[0]};${state.end[1]},${state.end[0]}?overview=full&geometries=geojson&steps=true&alternatives=true`;
    const data=await fetch(url).then(r=>r.json());
    if(data.code!=='Ok'||!data.routes?.length)throw new Error('Keine Route gefunden.');
    state.routes=data.routes.map((r,i)=>scoreRoute(r,i)); state.activeRoute=0; state.nextStep=0; state.arrived=false; renderRoute(); renderOptions(); $('startNavBtn').disabled=false; $('navStatus').textContent='Route bereit. Tippe auf „Navigation starten“, um die Live-Führung zu beginnen.'; await loadWeather(...state.end); loadPOI('parking'); activateTab('overview');
  }catch(e){alert(e.message)}finally{$('routeBtn').textContent='Route'}
}
function scoreRoute(route,i){
  const km=route.distance/1000,min=route.duration/60;
  let score=96-Math.max(0,min-30)*.08-Math.max(0,km-20)*.05;
  if(state.filters.has('eco'))score-=km*.03; if(state.filters.has('avoidHighways'))score-=2;
  return {...route,label:i===0?'Beste Route':`Alternative ${i+1}`,comfort:Math.max(62,Math.round(score)),cost:km*0.19};
}
function renderRoute(){
  const r=state.routes[state.activeRoute]; if(!r)return;
  if(state.routeLayer)state.routeLayer.remove();
  state.routeLayer=L.geoJSON(r.geometry,routeStyle).addTo(map); map.fitBounds(state.routeLayer.getBounds(),{padding:[48,48]});
  const km=r.distance/1000,min=Math.round(r.duration/60),eta=new Date(Date.now()+r.duration*1000);
  $('distance').textContent=`${km.toFixed(1)} km`; $('duration').textContent=`${min} min`; $('eta').textContent=eta.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  $('fuelCost').textContent=`ca. ${r.cost.toFixed(2)} €`; $('comfortScore').textContent=`${r.comfort}/100`;
  $('smartBrief').textContent=brief(r); $('assistantText').textContent=assistantBrief(r);
  const steps=r.legs?.[0]?.steps||[];
  $('steps').innerHTML=steps.slice(0,18).map((s,i)=>`<li>${i===state.nextStep&&state.navigating?'▶ ':''}${s.maneuver?.instruction||maneuverText(s)} · ${s.distance<1000?Math.round(s.distance)+' m':(s.distance/1000).toFixed(1)+' km'}</li>`).join('');
  if(state.navigating) updateNavStatus();
}
function renderOptions(){
  $('routeOptions').innerHTML=state.routes.map((r,i)=>`<button class="option ${i===state.activeRoute?'active':''}" data-i="${i}"><b>${r.label}</b><span>${(r.distance/1000).toFixed(1)} km · ${Math.round(r.duration/60)} min · Score ${r.comfort}</span></button>`).join('');
  document.querySelectorAll('.option').forEach(b=>b.onclick=()=>{state.activeRoute=+b.dataset.i;renderRoute();renderOptions()});
}
function maneuverText(s){const t=s.maneuver?.type||'continue';return ({depart:'Starten',arrive:'Ankommen',turn:'Abbiegen',new_name:'Weiterfahren',roundabout:'Kreisverkehr',merge:'Einfädeln',on_ramp:'Auffahrt',off_ramp:'Ausfahrt',fork:'Gabelung'})[t]||'Weiterfahren'}
function brief(r){
  const km=r.distance/1000,min=r.duration/60; const parts=[];
  parts.push(`Route bereit: ${km.toFixed(1)} km in etwa ${Math.round(min)} Minuten.`);
  if(state.destWeather){parts.push(`Am Ziel: ${Math.round(state.destWeather.temp)}°C, ${state.destWeather.rain>0?'Regen möglich':'trocken'}, Wind ${Math.round(state.destWeather.wind)} km/h.`)}
  if(min>90)parts.push('Lange Fahrt: Pausen und Ladestand/Tank prüfen.'); else if(km<3)parts.push('Kurze Strecke: Fahrrad oder Fußweg kann sinnvoll sein.');
  return parts.join(' ');
}
function assistantBrief(r){
  const tips=[`Komfortscore ${r.comfort}/100.`];
  if(state.filters.has('eco'))tips.push('Eco-Modus aktiv: ruhiger fahren, früher bremsen, gleichmäßiges Tempo.');
  if(r.duration>5400)tips.push('Plane nach 60–90 Minuten eine Pause ein.');
  if(state.destWeather?.rain>0)tips.push('Regenschirm oder Jacke einplanen.');
  if(state.destWeather?.temp>=25)tips.push('Leichte Kleidung und Wasser empfohlen.');
  return tips.join(' ');
}
async function loadWeather(lat,lon){
  try{
    const w=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m,uv_index&hourly=precipitation_probability&forecast_days=1`).then(r=>r.json());
    const c=w.current||{}; state.destWeather={temp:c.temperature_2m??0,rain:c.precipitation??0,wind:c.wind_speed_10m??0,uv:c.uv_index??0};
    $('weather').textContent=`${Math.round(state.destWeather.temp)}°C`; $('liveWeather').textContent=`${Math.round(state.destWeather.temp)}°C am Ziel`; $('rainRisk').textContent=`${state.destWeather.rain} mm`; $('wind').textContent=`${Math.round(state.destWeather.wind)} km/h`; $('uv').textContent=state.destWeather.uv?String(Math.round(state.destWeather.uv)):'—';
    const a=await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5`).then(r=>r.json());
    $('aqi').textContent=a.current?.pm2_5!=null?`PM2.5 ${Math.round(a.current.pm2_5)}`:'—';
    if(state.routes.length){$('smartBrief').textContent=brief(state.routes[state.activeRoute]);$('assistantText').textContent=assistantBrief(state.routes[state.activeRoute]);}
  }catch{ $('weather').textContent='—'; $('aqi').textContent='—'; }
}
async function loadPOI(type){
  if(!state.end){$('poiList').textContent='Starte zuerst eine Route.';return}
  $('poiList').textContent='Lade Orte…'; clearPoiMarkers();
  const [lat,lon]=state.end, tag=poiQueries[type]||'amenity=parking';
  const q=`[out:json][timeout:12];(node[${tag}](around:1800,${lat},${lon});way[${tag}](around:1800,${lat},${lon}););out center 12;`;
  try{
    const res=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:q}); const data=await res.json();
    const els=(data.elements||[]).slice(0,10); if(!els.length){$('poiList').textContent='Keine passenden Orte im Umkreis gefunden.';return}
    $('poiList').innerHTML=els.map((e,i)=>{const p=[e.lat||e.center?.lat,e.lon||e.center?.lon]; const name=e.tags?.name||labelPoi(type); const dist=distance(lat,lon,p[0],p[1]); state.markers.push(L.marker(p).addTo(map).bindPopup(name)); return `<div class="poi-item"><b>${i+1}. ${name}</b><span>${Math.round(dist)} m entfernt · ${labelPoi(type)}</span></div>`}).join('');
  }catch{$('poiList').textContent='POI-Dienst aktuell nicht erreichbar. Für Produktion eigenen Overpass-/Places-Dienst nutzen.'}
}
function labelPoi(type){return ({fuel:'Tankstelle',charging:'Ladesäule',parking:'Parken',pharmacy:'Apotheke',restaurant:'Restaurant'})[type]||'Ort'}
function clearPoiMarkers(){state.markers.forEach(m=>m.remove());state.markers=[]}
function distance(a,b,c,d){const R=6371000,toRad=x=>x*Math.PI/180;const x=toRad(d-b)*Math.cos(toRad((a+c)/2)),y=toRad(c-a);return Math.sqrt(x*x+y*y)*R}
init();


function startNavigation(){
  if(!state.routes.length){alert('Bitte zuerst eine Route berechnen.');return}
  if(!navigator.geolocation){alert('Live-Navigation braucht Standortzugriff.');return}
  state.navigating=true; state.nextStep=0; state.arrived=false;
  document.body.classList.add('nav-active');
  $('startNavBtn').hidden=true; $('stopNavBtn').hidden=false;
  $('navStatus').textContent='Navigation startet… Standort wird gesucht.';
  activateTab('overview');
  state.navWatch=navigator.geolocation.watchPosition(onNavPosition,err=>{
    const msg=err.code===1?'Standortfreigabe abgelehnt. Bitte in iOS/Safari Standort erlauben.':'Standort konnte nicht zuverlässig bestimmt werden.';
    $('navStatus').textContent=msg;
  },{enableHighAccuracy:true,maximumAge:1000,timeout:12000});
  renderRoute();
}
function stopNavigation(){
  state.navigating=false;
  if(state.navWatch!=null) navigator.geolocation.clearWatch(state.navWatch);
  state.navWatch=null; state.nextStep=0;
  document.body.classList.remove('nav-active');
  $('startNavBtn').hidden=false; $('stopNavBtn').hidden=true;
  $('navStatus').textContent=state.routes.length?'Navigation beendet. Du kannst sie erneut starten.':'Noch keine aktive Navigation.';
  renderRoute();
}
function finishNavigationOnArrival(){
  state.arrived=true;
  state.navigating=false;
  if(state.navWatch!=null) navigator.geolocation.clearWatch(state.navWatch);
  state.navWatch=null;
  state.nextStep=0;
  document.body.classList.remove('nav-active');
  $('startNavBtn').hidden=false;
  $('stopNavBtn').hidden=true;
  $('navStatus').textContent='Ziel erreicht. Navigation wurde automatisch beendet.';
  if('vibrate' in navigator) navigator.vibrate([200,80,200]);
  alert('Ziel erreicht. Navigation wurde automatisch beendet.');
  renderRoute();
}
function hasArrived(p){
  if(!state.end)return false;
  const meters=distance(p[0],p[1],state.end[0],state.end[1]);
  return meters<=state.arrivalRadiusM;
}
function onNavPosition(pos){
  const p=[pos.coords.latitude,pos.coords.longitude]; state.user=p; state.start=p;
  if(!state.userMarker){
    state.userMarker=L.marker(p,{icon:L.divIcon({className:'user-dot',iconSize:[18,18]})}).addTo(map).bindPopup('Du');
  }else state.userMarker.setLatLng(p);
  if(state.navigating && !state.arrived && hasArrived(p)){
    finishNavigationOnArrival();
    return;
  }
  map.setView(p,17,{animate:true});
  advanceStep(p);
  updateNavStatus(pos.coords.speed);
}
function advanceStep(p){
  const r=state.routes[state.activeRoute]; const steps=r?.legs?.[0]?.steps||[];
  const current=steps[state.nextStep]; if(!current?.maneuver?.location)return;
  const [lon,lat]=current.maneuver.location;
  if(distance(p[0],p[1],lat,lon)<35 && state.nextStep<steps.length-1) state.nextStep++;
}
function updateNavStatus(speed){
  const r=state.routes[state.activeRoute]; const steps=r?.legs?.[0]?.steps||[]; const step=steps[state.nextStep];
  if(!step){$('navStatus').textContent='Du bist fast am Ziel.';return}
  const instruction=step.maneuver?.instruction||maneuverText(step);
  const dist=step.distance<1000?`${Math.round(step.distance)} m`:`${(step.distance/1000).toFixed(1)} km`;
  const kmh=speed!=null&&speed>=0?` · ${Math.round(speed*3.6)} km/h`:'';
  $('navStatus').textContent=`Jetzt: ${instruction}. Danach ca. ${dist}.${kmh}`;
}
