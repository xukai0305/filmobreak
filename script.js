'use strict';
/* ============================================================
   FILMOGRAPHY APP v2 — script.js
   ============================================================ */

// ── CONFIG ────────────────────────────────────────────────
const APP_VER = '2.0';
const STORAGE_KEY = 'filmography_v2';

const OTT_LIST = [
  'Netflix','Disney+','TVING','Wavve','Watcha','Coupang Play',
  'Viki','WeTV','iQIYI','YOUKU','Tencent Video','MangoTV','Bilibili'
];
const RATING_CATS = ['외모','연기','연출','각본','영상미','OST','케미','액션','CG','의상'];
const STATUS = [
  { v:'watching',  l:'보는중',   c:'#2563eb' },
  { v:'completed', l:'완주',     c:'#16a34a' },
  { v:'planned',   l:'예정',     c:'#7c3aed' },
  { v:'dropped',   l:'중도하차', c:'#dc2626' },
];
const MEMO_TABS = [
  {id:'work',l:'작품'},{id:'voice2',l:'성우메모'},{id:'ost',l:'OST'},
  {id:'scenes',l:'명장면'},{id:'quotes',l:'명대사'},{id:'free',l:'자유메모'}
];
const SEARCH_SITES = [
  {name:'MyDramaList', url:'https://mydramalist.com/search?q=', icon:'📺'},
  {name:'나무위키',    url:'https://namu.wiki/Search?q=',       icon:'📖'},
  {name:'더우반',     url:'https://www.douban.com/search?cat=1002&q=', icon:'🎬'},
  {name:'IMDb',       url:'https://www.imdb.com/find/?q=',     icon:'🎭'},
  {name:'위키백과',   url:'https://ko.wikipedia.org/w/index.php?search=', icon:'🌐'},
];

// ── STATE ─────────────────────────────────────────────────
const S = {
  actors:[], view:'home', prevView:'home',
  actorId:null, workFilter:'all', workSort:'latest',
  query:'', expandId:null, memoTab:'work',
};

// ── STORAGE ───────────────────────────────────────────────
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({actors:S.actors})); }
  catch(e) { toast('저장 실패 (용량 부족)','error'); }
}
function load() {
  try {
    const d = localStorage.getItem(STORAGE_KEY);
    if (d) S.actors = JSON.parse(d).actors || [];
  } catch(e) { S.actors = []; }
}

// ── UTILS ─────────────────────────────────────────────────
const esc = s => String(s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const genId = () => Date.now().toString(36)+Math.random().toString(36).slice(2);

function avgRating(work) {
  const rs = [
    ...Object.values(work.ratings||{}),
    ...(work.customRatings||[]).map(r=>r.value)
  ].filter(v=>v>0);
  return rs.length ? rs.reduce((a,b)=>a+b)/rs.length : 0;
}
function actorAvg(actor) {
  const rs = (actor.works||[]).map(avgRating).filter(r=>r>0);
  return rs.length ? rs.reduce((a,b)=>a+b)/rs.length : 0;
}
function findActor(id) { return S.actors.find(a=>a.id===id); }
function findWork(aId,wId) { return findActor(aId)?.works?.find(w=>w.id===wId); }
function statusInfo(v) { return STATUS.find(s=>s.v===v)||STATUS[2]; }

// ── IMAGE ─────────────────────────────────────────────────
function img2b64(file) {
  return new Promise((res,rej) => {
    if (!file?.type.startsWith('image/')) return rej(new Error('이미지 파일만 가능합니다'));
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const MAX=800, ratio=Math.min(MAX/img.width,MAX/img.height,1);
        const w=Math.round(img.width*ratio), h=Math.round(img.height*ratio);
        const c=Object.assign(document.createElement('canvas'),{width:w,height:h});
        c.getContext('2d').drawImage(img,0,0,w,h);
        res(c.toDataURL('image/jpeg',0.82));
      };
      img.onerror=()=>rej(new Error('이미지 로드 실패'));
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// ── TOAST ─────────────────────────────────────────────────
function toast(msg, type='success') {
  const c=document.getElementById('toast-container');
  const el=document.createElement('div');
  el.className=`toast toast-${type}`; el.textContent=msg;
  c.appendChild(el);
  requestAnimationFrame(()=>el.classList.add('show'));
  setTimeout(()=>{el.classList.remove('show');setTimeout(()=>el.remove(),300);},2600);
}

// ── CONFIRM ───────────────────────────────────────────────
function confirm2(msg) {
  return new Promise(res=>{
    const ov=document.getElementById('confirm-overlay');
    document.getElementById('confirm-msg').textContent=msg;
    ov.classList.add('open');
    const ok=()=>{cleanup();res(true);};
    const cancel=()=>{cleanup();res(false);};
    document.getElementById('confirm-ok').addEventListener('click',ok,{once:true});
    document.getElementById('confirm-cancel').addEventListener('click',cancel,{once:true});
    function cleanup(){ov.classList.remove('open');}
  });
}

// ── NAVIGATION ────────────────────────────────────────────
function navigate(view, params={}, back=false) {
  S.prevView = S.view;
  S.view = view;
  if (params.actorId!==undefined) S.actorId=params.actorId;
  if (view!=='actor') S.expandId=null;

  document.querySelectorAll('.nav-btn').forEach(b=>{
    const bv=b.dataset.view;
    const match = bv===view
      || (view==='actor' && bv==='home')
      || (view==='workgrid' && bv==='workgrid');
    b.classList.toggle('active',match);
  });

  const main=document.getElementById('main-content');
  main.style.animation='none'; main.offsetHeight;
  main.style.animation='';
  main.classList.remove('slide-from-right','slide-from-left');
  void main.offsetWidth;
  main.classList.add(back?'slide-from-left':'slide-from-right');

  renderHeader(view);
  renderMain();
}

// ── HEADER ────────────────────────────────────────────────
function renderHeader(view) {
  const h=document.getElementById('app-header');
  if (view==='actor') {
    const actor=findActor(S.actorId);
    h.innerHTML=`
      <button class="header-back" onclick="navigate(S.prevView||'home',{},true)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
      </button>
      <span class="header-title">${esc(actor?.name||'')}</span>
      <div class="header-actions">
        <button class="header-btn" onclick="openActorModal('${S.actorId}')" title="편집">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
      </div>`;
  } else {
    const titles={home:'Filmobreak',workgrid:'Filmo list',stats:'통계',search:'검색'};
    h.innerHTML=`
      <span class="header-title-main">${titles[view]||''}</span>
      <div class="header-actions">
        ${view==='home'?`
          <button class="header-btn" onclick="exportJSON()" title="내보내기">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </button>
          <label class="header-btn" title="불러오기" style="cursor:pointer">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <input type="file" accept=".json" style="display:none" onchange="importJSON(this)">
          </label>
          <button class="header-btn accent" onclick="openActorModal()" title="배우 추가">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
        `:''}
      </div>`;
  }
}

// ── ROUTER ────────────────────────────────────────────────
function renderMain() {
  const c=document.getElementById('main-content');
  switch(S.view) {
    case 'home':     renderHome(c);     break;
    case 'actor':    renderActor(c);    break;
    case 'workgrid': renderWorkgrid(c); break;
    case 'stats':    renderStats(c);    break;
    case 'search':   renderSearch(c);   break;
  }
}

// ── VIEW: HOME ────────────────────────────────────────────
function renderHome(c) {
  let actors=[...S.actors];
  if(S.query) actors=actors.filter(a=>a.name.includes(S.query)||a.nationality?.includes(S.query));

  c.innerHTML=`
    <div class="view-home">
      <div class="search-bar">
        <div class="search-input-wrap">
          <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input type="search" id="home-search" class="search-input" placeholder="배우 검색…" value="${esc(S.query)}">
        </div>
      </div>
      ${actors.length===0?`
        <div class="empty-state">
          <div class="empty-icon">🎭</div>
          <p class="empty-title">등록된 배우가 없습니다</p>
          <p class="empty-sub">상단 + 버튼으로 배우를 추가하세요</p>
        </div>
      `:`<div class="actor-grid">${actors.map(actorCard).join('')}</div>`}
    </div>`;

  // Attach search WITHOUT re-rendering whole page (fix focus bug)
  const inp=document.getElementById('home-search');
  if(inp){
    inp.focus();
    inp.addEventListener('input',e=>{
      S.query=e.target.value;
      // Only update the grid, not the input
      const grid=c.querySelector('.actor-grid,.empty-state');
      let actors2=[...S.actors];
      if(S.query) actors2=actors2.filter(a=>a.name.includes(S.query)||a.nationality?.includes(S.query));
      if(grid){
        grid.outerHTML=actors2.length===0
          ?`<div class="empty-state"><div class="empty-icon">🔍</div><p class="empty-title">검색 결과 없음</p></div>`
          :`<div class="actor-grid">${actors2.map(actorCard).join('')}</div>`;
      }
    });
  }
}

function actorCard(actor) {
  const avg=actorAvg(actor), wc=(actor.works||[]).length;
  return `
    <div class="actor-card" onclick="navigate('actor',{actorId:'${actor.id}'})">
      <div class="actor-card-photo">
        ${actor.photo?`<img src="${actor.photo}" alt="${esc(actor.name)}" loading="lazy">`
          :`<div class="actor-photo-placeholder"><span>${actor.name[0]}</span></div>`}
        <button class="fav-btn ${actor.favorite?'active':''}"
          onclick="event.stopPropagation();toggleActorFav('${actor.id}')">❤</button>
      </div>
      <div class="actor-card-info">
        <div class="actor-card-name">${esc(actor.name)}</div>
        <div class="actor-card-meta">${[actor.nationality,wc?wc+'편':null].filter(Boolean).join(' · ')}</div>
        ${avg>0?`<div class="actor-card-rating">★ ${avg.toFixed(1)}</div>`:''}
      </div>
    </div>`;
}
function toggleActorFav(id) {
  const a=findActor(id); if(!a) return;
  a.favorite=!a.favorite; save();
  const btn=document.querySelector(`[onclick*="toggleActorFav('${id}')"]`);
  if(btn) btn.classList.toggle('active',a.favorite);
  toast(a.favorite?'즐겨찾기 추가':'즐겨찾기 해제');
}

// ── VIEW: ACTOR DETAIL ────────────────────────────────────
function renderActor(c) {
  const actor=findActor(S.actorId);
  if(!actor){navigate('home',{},true);return;}
  const avg=actorAvg(actor), works=actor.works||[];
  let filtered=filterWorks(works), sorted=sortWorks(filtered);

  c.innerHTML=`
    <div class="view-actor">
      <div class="actor-hero">
        <div class="actor-hero-photo">
          ${actor.photo?`<img src="${actor.photo}" alt="${esc(actor.name)}">`
            :`<div class="actor-hero-placeholder">${actor.name[0]}</div>`}
        </div>
        <div class="actor-hero-info">
          <div class="actor-hero-name">${esc(actor.name)}</div>
          <div class="actor-hero-meta">
            ${actor.nationality?`<span>🌍 ${esc(actor.nationality)}</span>`:''}
            ${actor.birthDate?`<span>🎂 ${actor.birthDate}</span>`:''}
          </div>
          <div class="actor-hero-stats">
            <div class="stat-chip"><span>${works.length}</span><small>작품</small></div>
            <div class="stat-chip"><span>${works.filter(w=>w.status==='completed').length}</span><small>완주</small></div>
            ${avg>0?`<div class="stat-chip"><span>★${avg.toFixed(1)}</span><small>평점</small></div>`:''}
          </div>
          ${actor.memo?`<div class="actor-hero-memo">${esc(actor.memo)}</div>`:''}
        </div>
      </div>

      <div style="background:var(--bg)">
        <div class="works-toolbar">
          <div class="works-filters">
            ${[['all','전체'],['watching','보는중'],['completed','완주'],['planned','예정'],['dropped','중도하차'],['favorite','즐겨찾기']]
              .map(([v,l])=>`<button class="filter-pill ${S.workFilter===v?'active':''}" onclick="S.workFilter='${v}';renderMain()">${l}</button>`).join('')}
          </div>
          <div class="works-sort">
            <select onchange="S.workSort=this.value;renderMain()">
              ${[['latest','최신'],['name','가나다'],['rating','평점'],['year','방영년도'],['created','등록순']]
                .map(([v,l])=>`<option value="${v}" ${S.workSort===v?'selected':''}>${l}</option>`).join('')}
            </select>
          </div>
        </div>
        <button class="add-work-btn" onclick="openWorkModal('${actor.id}')">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          작품 추가
        </button>
        <div class="works-list">
          ${sorted.length===0?`<div class="empty-state small"><p>작품이 없습니다</p></div>`
            :sorted.map(w=>workItem(actor.id,w)).join('')}
        </div>
      </div>
    </div>`;

  // Re-expand if needed
  if(S.expandId){
    const el=c.querySelector(`[data-work-id="${S.expandId}"]`);
    if(el) expandWork(el,S.actorId,S.expandId,false);
  }
}

function workItem(actorId, work) {
  const avg=avgRating(work), watched=(work.watchedEpisodes||[]).length;
  const total=work.totalEpisodes||0, pct=total>0?Math.round(watched/total*100):0;
  const st=statusInfo(work.status);
  const isExp=S.expandId===work.id;
  return `
    <div class="work-item ${isExp?'expanded':''}" data-work-id="${work.id}">
      <div class="work-header" onclick="toggleExpand('${actorId}','${work.id}')">
        <div class="work-poster">
          ${work.poster?`<img src="${work.poster}" alt="" loading="lazy">`
            :`<div class="work-poster-placeholder">🎬</div>`}
        </div>
        <div class="work-summary">
          <div class="work-title">${esc(work.title)}</div>
          ${work.originalTitle?`<div class="work-orig-title">${esc(work.originalTitle)}</div>`:''}
          <div class="work-meta-row">
            ${work.year?`<span>${work.year}</span>`:''}
            <span class="status-badge" style="background:${st.c}20;color:${st.c}">${st.l}</span>
            ${avg>0?`<span class="work-rating">★ ${avg.toFixed(1)}</span>`:''}
            ${work.favorite?`<span class="work-fav">❤</span>`:''}
          </div>
          ${total>0?`
            <div class="work-progress">
              <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${st.c}"></div></div>
              <span class="progress-text">${watched}/${total} · ${pct}%</span>
            </div>`:''}
        </div>
        <div class="work-expand-icon ${isExp?'rotated':''}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
      </div>
      <div class="work-detail ${isExp?'open':''}" id="wd-${work.id}">
        ${isExp?buildWorkDetail(actorId,work):''}
      </div>
    </div>`;
}

// ── ACCORDION TOGGLE ──────────────────────────────────────
function toggleExpand(actorId, workId) {
  const isOpen = S.expandId===workId;
  // Close current
  if(S.expandId){
    const prev=document.querySelector(`[data-work-id="${S.expandId}"]`);
    if(prev){
      prev.classList.remove('expanded');
      const det=prev.querySelector('.work-detail');
      if(det){det.style.maxHeight='0';det.classList.remove('open');}
      prev.querySelector('.work-expand-icon')?.classList.remove('rotated');
    }
    S.expandId=null;
  }
  if(!isOpen){
    S.expandId=workId;
    const el=document.querySelector(`[data-work-id="${workId}"]`);
    if(el) expandWork(el,actorId,workId,true);
  }
}

function expandWork(el,actorId,workId,animate) {
  const work=findWork(actorId,workId); if(!work) return;
  el.classList.add('expanded');
  el.querySelector('.work-expand-icon')?.classList.add('rotated');
  const det=el.querySelector('.work-detail');
  if(!det) return;
  det.innerHTML=buildWorkDetail(actorId,work);
  det.classList.add('open');
  det.style.maxHeight=det.scrollHeight+'px';
  setTimeout(()=>{ if(det.classList.contains('open')) det.style.maxHeight='none'; },420);
  if(animate) setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'nearest'}),100);
}

// ── WORK DETAIL (single scroll, no top-level tabs) ────────
function buildWorkDetail(actorId,w) {
  const st=statusInfo(w.status);
  return `
    <div class="work-detail-inner">
      <div class="work-actions">
        <button class="work-action-btn edit" onclick="openWorkModal('${actorId}','${w.id}')">✏️ 편집</button>
        <button class="work-action-btn fav ${w.favorite?'active':''}" onclick="toggleWorkFav('${actorId}','${w.id}')">
          ${w.favorite?'❤️ 즐겨찾기':'🤍 즐겨찾기'}
        </button>
        <button class="work-action-btn share" onclick="captureWork('${actorId}','${w.id}')">📸 이미지 저장</button>
        <button class="work-action-btn delete" onclick="deleteWorkConfirm('${actorId}','${w.id}')">🗑 삭제</button>
      </div>

      <!-- 기본 정보 -->
      <div class="detail-section">
        <div class="detail-section-title">📋 기본 정보</div>
        <div class="detail-section-body">
          ${buildInfoRows(w)}
        </div>
      </div>

      <!-- 화수 -->
      ${(w.totalEpisodes||0)>0?`
      <div class="detail-section">
        <div class="detail-section-title">📺 화수 진행</div>
        <div class="detail-section-body" id="ep-section-${w.id}">
          ${buildEpisodes(actorId,w)}
        </div>
      </div>`:''}

      <!-- 평가 -->
      <div class="detail-section" id="rating-section-${w.id}">
        <div class="detail-section-title">⭐ 평가</div>
        <div class="detail-section-body">
          ${buildRatings(actorId,w)}
        </div>
      </div>

      <!-- 메모 -->
      <div class="detail-section">
        <div class="detail-section-title">📝 메모</div>
        <div class="detail-section-body" id="memo-section-${w.id}">
          ${buildMemos(actorId,w)}
        </div>
      </div>

      <!-- 성우 -->
      <div class="detail-section">
        <div class="detail-section-title">🎙 성우 정보</div>
        <div class="detail-section-body" id="voice-section-${w.id}">
          ${buildVoice(actorId,w)}
        </div>
      </div>
    </div>`;
}

// ── INFO ROWS ─────────────────────────────────────────────
function buildInfoRows(w) {
  const st=statusInfo(w.status);
  const rows=[
    ['원제', w.originalTitle],
    ['방영년도', w.year],
    ['국가', w.country],
    ['장르', (w.genre||[]).join(', ')],
    ['상태', `<span class="status-badge" style="background:${st.c}20;color:${st.c}">${st.l}</span>`],
    ['총 화수', w.totalEpisodes?w.totalEpisodes+'화':null],
    ['회당 시간', w.episodeLength?w.episodeLength+'분':null],
    ['감독', w.director],
    ['작가', w.writer],
    ['방송사', w.broadcaster],
    ['OTT', [...(w.ottPlatforms||[]),...(w.ottCustom||[])].join(', ')],
  ].filter(([,v])=>v);
  if(!rows.length) return '<p class="empty-note">정보가 없습니다</p>';
  return `<div class="info-tab">${rows.map(([l,v])=>`
    <div class="info-row">
      <span class="info-label">${l}</span>
      <span class="info-value">${typeof v==='string'&&!v.startsWith('<')?esc(String(v)):v}</span>
    </div>`).join('')}</div>`;
}

// ── EPISODE GRID ──────────────────────────────────────────
function buildEpisodes(actorId,w) {
  const total=w.totalEpisodes||0, watched=new Set(w.watchedEpisodes||[]);
  const pct=total>0?Math.round(watched.size/total*100):0;
  return `
    <div class="ep-progress">
      <div class="ep-progress-bar"><div class="ep-progress-fill" id="epfill-${w.id}" style="width:${pct}%"></div></div>
      <span class="ep-progress-text" id="eptext-${w.id}">${watched.size}/${total} · ${pct}%</span>
    </div>
    <div class="ep-grid">
      ${Array.from({length:total},(_,i)=>i+1).map(ep=>`
        <button class="ep-btn ${watched.has(ep)?'watched':''}" id="ep-${w.id}-${ep}"
          onclick="toggleEp('${actorId}','${w.id}',${ep})">${ep}</button>`).join('')}
    </div>
    <div class="ep-actions">
      <button class="ep-action-btn" onclick="markAllEp('${actorId}','${w.id}',true)">전체 완료</button>
      <button class="ep-action-btn" onclick="markAllEp('${actorId}','${w.id}',false)">전체 초기화</button>
    </div>`;
}

// Click ep N → fill 1..N (or clear N..total if already watched)
function toggleEp(actorId,workId,ep) {
  const work=findWork(actorId,workId); if(!work) return;
  const watched=new Set(work.watchedEpisodes||[]);
  const total=work.totalEpisodes||0;

  if(watched.has(ep)){
    // Clear from ep to end
    for(let i=ep;i<=total;i++) watched.delete(i);
  } else {
    // Fill from 1 to ep
    for(let i=1;i<=ep;i++) watched.add(i);
  }
  work.watchedEpisodes=[...watched].sort((a,b)=>a-b);

  // Auto status
  if(work.watchedEpisodes.length===total&&total>0&&work.status==='watching'){
    work.status='completed'; toast('🎉 완주 축하합니다!');
  } else if(work.watchedEpisodes.length>0&&work.status==='planned'){
    work.status='watching';
  }
  save();

  // Update UI without full re-render
  const pct=total>0?Math.round(work.watchedEpisodes.length/total*100):0;
  document.getElementById(`epfill-${workId}`)?.style&&(document.getElementById(`epfill-${workId}`).style.width=pct+'%');
  const t=document.getElementById(`eptext-${workId}`);
  if(t) t.textContent=`${work.watchedEpisodes.length}/${total} · ${pct}%`;
  for(let i=1;i<=total;i++){
    const b=document.getElementById(`ep-${workId}-${i}`);
    if(b) b.classList.toggle('watched',work.watchedEpisodes.includes(i));
  }
  // Update work header
  updateWorkHeader(actorId,workId);
}

function markAllEp(actorId,workId,mark) {
  const work=findWork(actorId,workId); if(!work) return;
  const total=work.totalEpisodes||0;
  work.watchedEpisodes=mark?Array.from({length:total},(_,i)=>i+1):[];
  if(mark&&work.status!=='completed') work.status='completed';
  save();
  const sec=document.getElementById(`ep-section-${workId}`);
  if(sec) sec.innerHTML=buildEpisodes(actorId,work);
  updateWorkHeader(actorId,workId);
  if(mark) toast('🎉 전체 완료!');
}

function updateWorkHeader(actorId,workId) {
  const work=findWork(actorId,workId); if(!work) return;
  const el=document.querySelector(`[data-work-id="${workId}"] .work-summary`);
  if(!el) return;
  const avg=avgRating(work), watched=(work.watchedEpisodes||[]).length;
  const total=work.totalEpisodes||0, pct=total>0?Math.round(watched/total*100):0;
  const st=statusInfo(work.status);
  el.innerHTML=`
    <div class="work-title">${esc(work.title)}</div>
    ${work.originalTitle?`<div class="work-orig-title">${esc(work.originalTitle)}</div>`:''}
    <div class="work-meta-row">
      ${work.year?`<span>${work.year}</span>`:''}
      <span class="status-badge" style="background:${st.c}20;color:${st.c}">${st.l}</span>
      ${avg>0?`<span class="work-rating">★ ${avg.toFixed(1)}</span>`:''}
      ${work.favorite?`<span class="work-fav">❤</span>`:''}
    </div>
    ${total>0?`<div class="work-progress">
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${st.c}"></div></div>
      <span class="progress-text">${watched}/${total} · ${pct}%</span>
    </div>`:''}`;
}

// ── STAR RATING (half-star click) ─────────────────────────
function buildStarRow(actorId,workId,cat,val,isCustom,idx) {
  const fnStr=isCustom
    ?`setStarRating('${actorId}','${workId}','',VALUE,true,${idx})`
    :`setStarRating('${actorId}','${workId}','${esc(cat)}',VALUE,false,-1)`;
  const rowId=isCustom?`star-cu-${workId}-${idx}`:`star-row-${workId}-${cat}`;
  const valId=isCustom?`sv-cu-${workId}-${idx}`:`sv-${workId}-${cat}`;

  let stars='';
  for(let i=1;i<=5;i++){
    const lv=(i-0.5), rv=i;
    const fc=val>=rv?'full':(val>=lv?'half':'empty');
    stars+=`<span class="star-wrap">
      <span class="star-bg">★</span>
      <span class="star-col ${fc}">★</span>
      <span class="star-click-l" onclick="${fnStr.replace('VALUE',lv)}"></span>
      <span class="star-click-r" onclick="${fnStr.replace('VALUE',rv)}"></span>
    </span>`;
  }
  return `
    <div class="rating-row" id="${rowId}">
      <div class="rating-row-left">
        ${isCustom
          ?`<input class="custom-rating-label-input" value="${esc(cat)}" placeholder="항목명"
              onchange="updateCusLabel('${actorId}','${workId}',${idx},this.value)">`
          :`<span class="rating-label">${esc(cat)}</span>`}
        <div class="star-row">${stars}</div>
      </div>
      <span class="rating-val-display" id="${valId}">${val>0?val.toFixed(1):'—'}</span>
    </div>`;
}

function buildRatings(actorId,w) {
  const ratings=w.ratings||{}, custom=w.customRatings||[], avg=avgRating(w);
  return `
    <div id="rating-inner-${w.id}">
      <div class="rating-avg-box">
        <div class="rating-avg-left">
          <span class="rating-avg-score">${avg>0?avg.toFixed(2):'—'}</span>
          <span class="rating-avg-max">/ 5</span>
        </div>
        <div>
          <div class="avg-star-row">${starDisplay(avg)}</div>
          <div class="rating-avg-label" style="text-align:right;margin-top:2px">평균 점수</div>
        </div>
      </div>
      <div class="rating-rows">
        ${RATING_CATS.map(cat=>buildStarRow(actorId,w.id,cat,ratings[cat]||0,false,-1)).join('')}
        ${custom.map((cr,i)=>buildStarRow(actorId,w.id,cr.label,cr.value||0,true,i)).join('')}
      </div>
      <button class="add-custom-rating-btn" onclick="addCustomRating('${actorId}','${w.id}')">+ 평가 항목 추가</button>
    </div>`;
}

function starDisplay(avg) {
  let h='';
  for(let i=1;i<=5;i++){
    if(avg>=i) h+=`<span class="avg-star">★</span>`;
    else if(avg>=i-0.5) h+=`<span class="avg-star half">★</span>`;
    else h+=`<span class="avg-star empty">★</span>`;
  }
  return h;
}

function setStarRating(actorId,workId,cat,val,isCustom,idx) {
  val=parseFloat(val);
  const work=findWork(actorId,workId); if(!work) return;
  if(isCustom){if(work.customRatings?.[idx]) work.customRatings[idx].value=val;}
  else{if(!work.ratings) work.ratings={};work.ratings[cat]=val;}
  save();
  // Targeted update — re-render this row
  const rowId=isCustom?`star-cu-${workId}-${idx}`:`star-row-${workId}-${cat}`;
  const row=document.getElementById(rowId);
  if(row){
    const catLabel=isCustom?work.customRatings[idx].label:cat;
    row.outerHTML=buildStarRow(actorId,workId,catLabel,val,isCustom,idx);
  }
  // Update avg display
  const avg2=avgRating(work);
  const scoreEl=document.querySelector(`#rating-inner-${workId} .rating-avg-score`);
  const starsEl=document.querySelector(`#rating-inner-${workId} .avg-star-row`);
  if(scoreEl) scoreEl.textContent=avg2>0?avg2.toFixed(2):'—';
  if(starsEl) starsEl.innerHTML=starDisplay(avg2);
  updateWorkHeader(actorId,workId);
}

function addCustomRating(actorId,workId) {
  const work=findWork(actorId,workId); if(!work) return;
  if(!work.customRatings) work.customRatings=[];
  work.customRatings.push({label:'새 항목',value:0}); save();
  const sec=document.getElementById(`rating-inner-${workId}`);
  if(sec) sec.outerHTML=buildRatings(actorId,work).replace('<div id="rating-inner','<div id="rating-inner');
  const secEl=document.getElementById(`rating-section-${workId} .detail-section-body`);
  // Re-render ratings section
  const body=document.querySelector(`#rating-section-${workId} .detail-section-body`);
  if(body) body.innerHTML=buildRatings(actorId,work);
}

function removeCustomRating(actorId,workId,idx) {
  const work=findWork(actorId,workId); if(!work) return;
  work.customRatings.splice(idx,1); save();
  const body=document.querySelector(`#rating-section-${workId} .detail-section-body`);
  if(body) body.innerHTML=buildRatings(actorId,work);
}
function updateCusLabel(actorId,workId,idx,label) {
  const work=findWork(actorId,workId); if(!work||!work.customRatings?.[idx]) return;
  work.customRatings[idx].label=label; save();
}

// ── MEMOS ─────────────────────────────────────────────────
function buildMemos(actorId,w) {
  const memos=w.memos||{}, tab=S.memoTab||'work';
  const rewatchCount=memos.rewatchCount??1;
  return `
    <div class="memo-tabs-row">
      ${MEMO_TABS.map(t=>`
        <button class="memo-tab-btn ${tab===t.id?'active':''}"
          onclick="setMemoTab('${actorId}','${w.id}','${t.id}')">${t.l}</button>`).join('')}
    </div>
    <div class="rewatch-row">
      <span class="rewatch-label">📺 재시청 횟수</span>
      <div class="rewatch-counter">
        <button class="counter-btn" onclick="adjustRewatch('${actorId}','${w.id}',-1)">−</button>
        <span class="counter-val" id="rw-${w.id}">${rewatchCount}</span>
        <button class="counter-btn" onclick="adjustRewatch('${actorId}','${w.id}',1)">+</button>
      </div>
    </div>
    <textarea class="memo-textarea" placeholder="${MEMO_TABS.find(t=>t.id===tab)?.l||''}..."
      oninput="saveMemo('${actorId}','${w.id}','${tab}',this.value)"
      >${esc(memos[tab]||'')}</textarea>`;
}

function setMemoTab(actorId,workId,tabId) {
  S.memoTab=tabId;
  const sec=document.getElementById(`memo-section-${workId}`);
  const work=findWork(actorId,workId);
  if(sec&&work) sec.innerHTML=buildMemos(actorId,work);
}
function saveMemo(actorId,workId,key,val) {
  const work=findWork(actorId,workId); if(!work) return;
  if(!work.memos) work.memos={};
  work.memos[key]=val; save();
}
function adjustRewatch(actorId,workId,delta) {
  const work=findWork(actorId,workId); if(!work) return;
  if(!work.memos) work.memos={};
  work.memos.rewatchCount=Math.max(1,(work.memos.rewatchCount??1)+delta);
  save();
  const el=document.getElementById(`rw-${workId}`);
  if(el) el.textContent=work.memos.rewatchCount;
}

// ── VOICE ACTORS ──────────────────────────────────────────
function buildVoice(actorId,w) {
  const va=w.voiceActors||[];
  return `
    <table class="voice-table">
      <thead><tr><th>배우명</th><th>→</th><th>성우명</th><th></th></tr></thead>
      <tbody>
        ${va.map((v,i)=>`
          <tr>
            <td><input class="voice-input" value="${esc(v.actor)}" placeholder="배우"
              onchange="updateVoice('${actorId}','${w.id}',${i},'actor',this.value)"></td>
            <td style="color:var(--text3);font-size:12px">→</td>
            <td><input class="voice-input" value="${esc(v.voice)}" placeholder="성우"
              onchange="updateVoice('${actorId}','${w.id}',${i},'voice',this.value)"></td>
            <td><button class="voice-del-btn" onclick="removeVoice('${actorId}','${w.id}',${i})">×</button></td>
          </tr>`).join('')}
      </tbody>
    </table>
    <button class="add-voice-btn" onclick="addVoice('${actorId}','${w.id}')">+ 행 추가</button>`;
}
function addVoice(aId,wId){
  const w=findWork(aId,wId);if(!w)return;
  if(!w.voiceActors)w.voiceActors=[];
  w.voiceActors.push({actor:'',voice:''});save();
  const sec=document.getElementById(`voice-section-${wId}`);
  if(sec)sec.innerHTML=buildVoice(aId,w);
}
function removeVoice(aId,wId,idx){
  const w=findWork(aId,wId);if(!w)return;
  w.voiceActors.splice(idx,1);save();
  const sec=document.getElementById(`voice-section-${wId}`);
  if(sec)sec.innerHTML=buildVoice(aId,w);
}
function updateVoice(aId,wId,idx,field,val){
  const w=findWork(aId,wId);if(!w||!w.voiceActors?.[idx])return;
  w.voiceActors[idx][field]=val;save();
}

// ── TOGGLE WORK FAV ───────────────────────────────────────
function toggleWorkFav(actorId,workId) {
  const work=findWork(actorId,workId);if(!work)return;
  work.favorite=!work.favorite;save();
  const btn=document.querySelector(`[data-work-id="${workId}"] .work-action-btn.fav`);
  if(btn){btn.classList.toggle('active',work.favorite);btn.textContent=work.favorite?'❤️ 즐겨찾기':'🤍 즐겨찾기';}
  toast(work.favorite?'즐겨찾기 추가':'즐겨찾기 해제');
}

// ── DELETE ────────────────────────────────────────────────
async function deleteWorkConfirm(actorId,workId) {
  const work=findWork(actorId,workId);if(!work)return;
  if(!await confirm2(`"${work.title}"을 삭제하시겠습니까?`))return;
  const actor=findActor(actorId);
  actor.works=actor.works.filter(w=>w.id!==workId);
  if(S.expandId===workId)S.expandId=null;
  save();renderMain();toast('작품 삭제됨');
}
async function deleteActorConfirm(actorId) {
  const actor=findActor(actorId);if(!actor)return;
  if(!await confirm2(`"${actor.name}" 배우와 모든 작품을 삭제하시겠습니까?`))return;
  S.actors=S.actors.filter(a=>a.id!==actorId);
  save();navigate('home',{},true);toast('배우 삭제됨');
}

// ── VIEW: WORKS GRID (2-col) ──────────────────────────────
function renderWorkgrid(c) {
  let all=[];
  S.actors.forEach(a=>(a.works||[]).forEach(w=>all.push({...w,actorName:a.name,actorId:a.id})));
  let filtered=all;
  if(S.workFilter==='favorite') filtered=all.filter(w=>w.favorite);
  else if(S.workFilter!=='all') filtered=all.filter(w=>w.status===S.workFilter);
  filtered=sortWorks(filtered);

  c.innerHTML=`
    <div class="view-workgrid">
      <div class="workgrid-toolbar">
        ${[['all','전체'],['watching','보는중'],['completed','완주'],['planned','예정'],['dropped','중도하차'],['favorite','즐겨찾기']]
          .map(([v,l])=>`<button class="filter-pill ${S.workFilter===v?'active':''}"
            onclick="S.workFilter='${v}';renderMain()">${l}</button>`).join('')}
      </div>
      ${filtered.length===0?`<div class="empty-state"><div class="empty-icon">🎬</div><p class="empty-title">작품이 없습니다</p></div>`:`
        <div class="works-2col-grid">${filtered.map(w=>workGridCard(w)).join('')}</div>`}
    </div>`;
}

function workGridCard(w) {
  const avg=avgRating(w), watched=(w.watchedEpisodes||[]).length;
  const total=w.totalEpisodes||0, pct=total>0?Math.round(watched/total*100):0;
  const st=statusInfo(w.status);
  return `
    <div class="work-grid-card" onclick="navigate('actor',{actorId:'${w.actorId}'});setTimeout(()=>toggleExpand('${w.actorId}','${w.id}'),120)">
      <div class="work-grid-poster">
        ${w.poster?`<img src="${w.poster}" alt="" loading="lazy">`:`<div class="wgp-ph">🎬</div>`}
        <span class="wg-status status-badge" style="background:${st.c}dd;color:#fff">${st.l}</span>
      </div>
      <div class="work-grid-info">
        <div class="wg-title">${esc(w.title)}</div>
        <div class="wg-actor">${esc(w.actorName)}</div>
        ${avg>0?`<div class="wg-rating">★ ${avg.toFixed(1)}</div>`:''}
        ${total>0?`
          <div class="wg-progress">
            <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${st.c}"></div></div>
            <div class="wg-progress-text">${watched}/${total} · ${pct}%</div>
          </div>`:''}
      </div>
    </div>`;
}

// ── VIEW: STATS ───────────────────────────────────────────
function renderStats(c) {
  let total=0,completed=0,watching=0,eps=0;
  const ptf={},gnr={};
  S.actors.forEach(a=>(a.works||[]).forEach(w=>{
    total++;
    if(w.status==='completed')completed++;
    if(w.status==='watching')watching++;
    eps+=(w.watchedEpisodes||[]).length;
    [...(w.ottPlatforms||[]),...(w.ottCustom||[])].forEach(p=>{ptf[p]=(ptf[p]||0)+1;});
    (w.genre||[]).forEach(g=>{gnr[g]=(gnr[g]||0)+1;});
  }));
  const topPtf=Object.entries(ptf).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const topGnr=Object.entries(gnr).sort((a,b)=>b[1]-a[1]).slice(0,5);
  c.innerHTML=`
    <div class="view-stats">
      <div class="stats-grid">
        <div class="stat-card accent"><div class="stat-num">${S.actors.length}</div><div class="stat-lbl">등록 배우</div></div>
        <div class="stat-card"><div class="stat-num">${total}</div><div class="stat-lbl">총 작품</div></div>
        <div class="stat-card"><div class="stat-num">${completed}</div><div class="stat-lbl">완주</div></div>
        <div class="stat-card"><div class="stat-num">${watching}</div><div class="stat-lbl">보는 중</div></div>
        <div class="stat-card wide"><div class="stat-num">${eps.toLocaleString()}</div><div class="stat-lbl">총 시청 화수</div></div>
      </div>
      ${S.actors.length?`
        <div class="stats-section">
          <h3>배우별</h3>
          ${S.actors.map(a=>{
            const ws=a.works||[],avg=actorAvg(a),ep2=ws.reduce((s,w)=>s+(w.watchedEpisodes?.length||0),0);
            return `<div class="actor-stat-row" onclick="navigate('actor',{actorId:'${a.id}'})">
              <div class="actor-stat-photo">${a.photo?`<img src="${a.photo}">`:`<div class="asp-ph">${a.name[0]}</div>`}</div>
              <div><div class="actor-stat-name">${esc(a.name)}</div>
                <div class="actor-stat-meta">${ws.length}편 · 완주 ${ws.filter(w=>w.status==='completed').length}${avg>0?` · ★${avg.toFixed(1)}`:''}${ep2?` · ${ep2}화`:''}</div>
              </div></div>`;
          }).join('')}
        </div>`:''}
      ${topPtf.length?`<div class="stats-section"><h3>플랫폼별</h3>${topPtf.map(([p,n])=>`
        <div class="bar-row"><span class="bar-label">${esc(p)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round(n/total*100)}%"></div></div>
          <span class="bar-count">${n}</span></div>`).join('')}</div>`:''}
      ${topGnr.length?`<div class="stats-section"><h3>장르별</h3>${topGnr.map(([g,n])=>`
        <div class="bar-row"><span class="bar-label">${esc(g)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round(n/total*100)}%"></div></div>
          <span class="bar-count">${n}</span></div>`).join('')}</div>`:''}
    </div>`;
}

// ── VIEW: SEARCH (no focus bug + external links) ──────────
let _searchTimer=null;
function renderSearch(c) {
  if(!c.querySelector('#search-input-main')){
    c.innerHTML=`
      <div class="search-bar big">
        <div class="search-input-wrap">
          <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input type="search" id="search-input-main" class="search-input" placeholder="배우, 작품 검색…" autocomplete="off" inputmode="search">
        </div>
      </div>
      <div id="search-results"></div>`;

    const inp=document.getElementById('search-input-main');
    inp.value=S.query;

    // FIX: defer DOM update — input keeps focus; restore if iOS blurred it
    inp.addEventListener('input',e=>{
      S.query=e.target.value;
      clearTimeout(_searchTimer);
      _searchTimer=setTimeout(()=>{
        updateSearchResults();
        if(document.activeElement!==inp) inp.focus();
      },0);
    });

    updateSearchResults();
    requestAnimationFrame(()=>inp.focus());
  } else {
    updateSearchResults();
  }
}

function updateSearchResults() {
  const q=S.query, res=document.getElementById('search-results');
  if(!res)return;
  if(!q){
    res.innerHTML=`<div class="empty-state"><div class="empty-icon">🔍</div><p>배우 이름이나 작품 제목을 검색하세요</p></div>`;
    return;
  }
  const ql=q.toLowerCase();
  const actors=S.actors.filter(a=>a.name.includes(q)||a.nationality?.includes(q));
  let works=[];
  S.actors.forEach(a=>(a.works||[]).forEach(w=>{
    if(w.title.toLowerCase().includes(ql)||w.originalTitle?.toLowerCase().includes(ql))
      works.push({...w,actorName:a.name,actorId:a.id});
  }));

  let html='';
  // External search links
  html+=`<div class="ext-search-links">
    <div class="ext-search-label">"${esc(q)}" 외부에서 검색</div>
    <div class="ext-search-row">
      ${SEARCH_SITES.map(s=>`<a class="ext-search-btn" href="${s.url}${encodeURIComponent(q)}" target="_blank" rel="noopener">${s.icon} ${s.name}</a>`).join('')}
    </div>
  </div>`;

  if(actors.length){
    html+=`<div class="search-section">
      <div class="search-section-title">배우 (${actors.length})</div>
      <div class="actor-grid">${actors.map(actorCard).join('')}</div>
    </div>`;
  }
  if(works.length){
    html+=`<div class="search-section">
      <div class="search-section-title">작품 (${works.length})</div>
      <div class="works-2col-grid">${works.map(w=>workGridCard(w)).join('')}</div>
    </div>`;
  }
  if(!actors.length&&!works.length){
    html+=`<div class="empty-state small"><p>"${esc(q)}" 검색 결과 없음</p></div>`;
  }
  res.innerHTML=html;
}

// ── FILTER / SORT ─────────────────────────────────────────
function filterWorks(works){
  if(S.workFilter==='all') return works;
  if(S.workFilter==='favorite') return works.filter(w=>w.favorite);
  return works.filter(w=>w.status===S.workFilter);
}
function sortWorks(works){
  return [...works].sort((a,b)=>{
    switch(S.workSort){
      case 'name':    return a.title.localeCompare(b.title,'ko');
      case 'rating':  return avgRating(b)-avgRating(a);
      case 'year':    return (b.year||0)-(a.year||0);
      case 'created': return new Date(a.createdAt)-new Date(b.createdAt);
      default:        return new Date(b.createdAt)-new Date(a.createdAt);
    }
  });
}

// ── CANVAS SHARE CARD ─────────────────────────────────────
function rrect(ctx,x,y,w,h,r){
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);
  ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);
  ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
}

async function captureWork(actorId,workId){
  const actor=findActor(actorId), work=findWork(actorId,workId);
  if(!work)return;
  toast('이미지 생성 중…','info');

  const W=375,sc=2;
  const ratings=RATING_CATS.map(c=>({label:c,val:work.ratings?.[c]||0}))
    .concat((work.customRatings||[]).map(r=>({label:r.label,val:r.value||0})))
    .filter(r=>r.val>0);
  const avg=avgRating(work);
  const watched=(work.watchedEpisodes||[]).length,total=work.totalEpisodes||0;
  const H=Math.min(860, 200+(ratings.length||1)*32+120);

  const canvas=document.createElement('canvas');
  canvas.width=W*sc; canvas.height=H*sc;
  const ctx=canvas.getContext('2d'); ctx.scale(sc,sc);

  // BG
  ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,W,H);
  // Top bar
  ctx.fillStyle='#5b5fde';
  rrect(ctx,0,0,W,6,0); ctx.fill();
  // Header
  ctx.fillStyle='#5b5fde'; ctx.font=`bold 12px system-ui`;ctx.fillText('필모그래피',18,28);
  ctx.fillStyle='#9898b4'; ctx.font=`12px system-ui`; ctx.fillText(actor?.name||'',18,44);

  let y=60;
  // Poster
  if(work.poster){
    try{
      const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=work.poster;});
      ctx.save(); rrect(ctx,18,y,90,120,8); ctx.clip();
      ctx.drawImage(img,18,y,90,120); ctx.restore();
    }catch(e){}
  }
  // Title block
  const tx=work.poster?120:18;
  ctx.fillStyle='#0d0d14'; ctx.font=`bold 18px system-ui`;
  // Wrap long titles
  const titleWords=work.title.split(''), maxW=W-tx-20;
  let line='', ty=y+18;
  for(const ch of titleWords){
    if(ctx.measureText(line+ch).width>maxW){ctx.fillText(line,tx,ty);line=ch;ty+=22;}
    else line+=ch;
  }
  ctx.fillText(line,tx,ty); ty+=22;
  if(work.originalTitle){ctx.fillStyle='#9898b4';ctx.font=`12px system-ui`;ctx.fillText(work.originalTitle.slice(0,24),tx,ty);ty+=18;}
  // Status badge area
  const st=statusInfo(work.status);
  ctx.fillStyle=st.c+'30'; rrect(ctx,tx,ty,50,18,9); ctx.fill();
  ctx.fillStyle=st.c; ctx.font=`bold 11px system-ui`; ctx.fillText(st.l,tx+8,ty+13); ty+=24;
  if(work.year){ctx.fillStyle='#44445c';ctx.font=`12px system-ui`;ctx.fillText(`${work.year}년`,tx,ty);ty+=16;}
  if(total>0){
    ctx.fillStyle='#44445c';ctx.font=`12px system-ui`;
    ctx.fillText(`${watched}/${total}화`,tx,ty);ty+=16;
    // mini progress bar
    ctx.fillStyle='#e4e4ec';rrect(ctx,tx,ty,W-tx-20,6,3);ctx.fill();
    if(watched>0){ctx.fillStyle=st.c;rrect(ctx,tx,ty,(W-tx-20)*watched/total,6,3);ctx.fill();}
    ty+=12;
  }
  y=Math.max(y+130, ty+10);

  // Divider
  ctx.strokeStyle='#e4e4ec'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(18,y); ctx.lineTo(W-18,y); ctx.stroke(); y+=14;

  // Ratings
  if(avg>0){
    ctx.fillStyle='#0d0d14'; ctx.font=`bold 14px system-ui`; ctx.fillText('평가',18,y);
    ctx.fillStyle='#e8a200'; ctx.font=`bold 16px system-ui`;
    ctx.fillText(`★ ${avg.toFixed(2)}`,W-80,y); y+=16;
    for(const r of ratings){
      if(y>H-30)break;
      ctx.fillStyle='#44445c';ctx.font=`12px system-ui`;ctx.fillText(r.label,18,y);
      const bx=72, bw=W-bx-60;
      ctx.fillStyle='#e4e4ec';rrect(ctx,bx,y-8,bw,7,3);ctx.fill();
      ctx.fillStyle='#5b5fde';rrect(ctx,bx,y-8,bw*(r.val/5),7,3);ctx.fill();
      ctx.fillStyle='#0d0d14';ctx.font=`bold 12px system-ui`;ctx.fillText(r.val.toFixed(1),W-48,y);
      y+=22;
    }
  }

  // Footer
  ctx.fillStyle='#d0d0e0'; ctx.font=`10px system-ui`;
  ctx.fillText(`필모그래피 • ${new Date().toLocaleDateString('ko-KR')}`,18,H-10);

  canvas.toBlob(async blob=>{
    const file=new File([blob],`${work.title}_평가.png`,{type:'image/png'});
    if(navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],title:work.title});}
      catch(e){dlBlob(blob,file.name);}
    } else dlBlob(blob,file.name);
  },'image/png');
}
function dlBlob(blob,name){
  const url=URL.createObjectURL(blob);
  const a=Object.assign(document.createElement('a'),{href:url,download:name});
  a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('이미지 저장됨 📸');
}

// ── ACTOR MODAL ───────────────────────────────────────────
let _aPhoto=null;
function openActorModal(actorId=''){
  const actor=actorId?findActor(actorId):null;
  _aPhoto=actor?.photo||null;
  const mc=document.getElementById('modal-container');
  mc.innerHTML=`
    <div class="modal">
      <div class="modal-header"><h2>${actor?'배우 편집':'배우 추가'}</h2>
        <button class="modal-close" onclick="closeModal()">×</button></div>
      <div class="modal-body">
        <div class="image-upload-zone" id="a-photo-zone">
          ${_aPhoto?`<img src="${_aPhoto}" class="preview-img">`
            :`<div class="upload-placeholder"><span>📷</span><small>사진 업로드 / 드래그 / 붙여넣기</small></div>`}
          <input type="file" accept="image/*" id="a-photo-file" style="display:none" onchange="handleAPhotoChange(this)">
          <button class="upload-btn" onclick="document.getElementById('a-photo-file').click()">선택</button>
          ${_aPhoto?`<button class="remove-photo-btn" onclick="removeAPhoto()">×</button>`:''}
        </div>
        <div class="form-group"><label>이름 *</label><input type="text" id="a-name" value="${esc(actor?.name||'')}"></div>
        <div class="form-group"><label>국적</label><input type="text" id="a-nat" value="${esc(actor?.nationality||'')}" placeholder="중국, 한국…"></div>
        <div class="form-group"><label>생년월일</label><input type="date" id="a-birth" value="${actor?.birthDate||''}"></div>
        <div class="form-group"><label>메모</label><textarea id="a-memo" rows="3">${esc(actor?.memo||'')}</textarea></div>
        ${actor?`<button class="danger-btn" onclick="deleteActorConfirm('${actor.id}')">이 배우 삭제</button>`:''}
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="closeModal()">취소</button>
        <button class="btn-primary" onclick="saveActor('${actorId}')">저장</button>
      </div>
    </div>`;
  document.getElementById('modal-overlay').classList.add('open');
  setupDrop('a-photo-zone', b64=>{_aPhoto=b64;previewPhoto('a-photo-zone',b64,'a');});
}
function handleAPhotoChange(inp){
  img2b64(inp.files[0]).then(b64=>{_aPhoto=b64;previewPhoto('a-photo-zone',b64,'a');}).catch(e=>toast(e.message,'error'));
}
function removeAPhoto(){
  _aPhoto=null;
  const z=document.getElementById('a-photo-zone');
  if(z){z.querySelector('.preview-img')?.remove();z.querySelector('.remove-photo-btn')?.remove();
    if(!z.querySelector('.upload-placeholder'))z.insertAdjacentHTML('afterbegin',`<div class="upload-placeholder"><span>📷</span><small>사진 업로드</small></div>`);}
}
async function saveActor(actorId){
  const name=document.getElementById('a-name').value.trim();
  if(!name){toast('이름을 입력하세요','error');return;}
  const data={name,nationality:document.getElementById('a-nat').value.trim(),
    birthDate:document.getElementById('a-birth').value,memo:document.getElementById('a-memo').value.trim(),photo:_aPhoto};
  if(actorId){
    Object.assign(findActor(actorId),data);save();closeModal();toast('배우 정보 수정됨');renderMain();
  } else {
    const actor={id:genId(),...data,favorite:false,works:[],createdAt:new Date().toISOString()};
    S.actors.push(actor);save();closeModal();toast('배우 추가됨 🎭');
    navigate('actor',{actorId:actor.id});
  }
}

// ── WORK MODAL ────────────────────────────────────────────
let _wPoster=null,_wOttCustom=[];
function openWorkModal(actorId,workId=''){
  const actor=findActor(actorId), work=workId?findWork(actorId,workId):null;
  _wPoster=work?.poster||null; _wOttCustom=[...(work?.ottCustom||[])];
  const mc=document.getElementById('modal-container');
  mc.innerHTML=`
    <div class="modal modal-lg">
      <div class="modal-header"><h2>${work?'작품 편집':'작품 추가'}</h2>
        <button class="modal-close" onclick="closeModal()">×</button></div>
      <div class="modal-body">
        <div class="image-upload-zone" id="w-poster-zone">
          ${_wPoster?`<img src="${_wPoster}" class="preview-img poster-preview">`
            :`<div class="upload-placeholder"><span>🎬</span><small>포스터 업로드</small></div>`}
          <input type="file" accept="image/*" id="w-poster-file" style="display:none" onchange="handleWPosterChange(this)">
          <button class="upload-btn" onclick="document.getElementById('w-poster-file').click()">선택</button>
          ${_wPoster?`<button class="remove-photo-btn" onclick="removeWPoster()">×</button>`:''}
        </div>
        <div class="form-grid">
          <div class="form-group"><label>제목 *</label><input type="text" id="w-title" value="${esc(work?.title||'')}"></div>
          <div class="form-group"><label>원제</label><input type="text" id="w-orig" value="${esc(work?.originalTitle||'')}"></div>
          <div class="form-group"><label>방영년도</label><input type="number" id="w-year" value="${work?.year||''}" placeholder="2024"></div>
          <div class="form-group"><label>국가</label><input type="text" id="w-country" value="${esc(work?.country||'')}"></div>
          <div class="form-group"><label>장르 (쉼표 구분)</label><input type="text" id="w-genre" value="${esc((work?.genre||[]).join(', '))}"></div>
          <div class="form-group"><label>총 화수</label><input type="number" id="w-eps" value="${work?.totalEpisodes||''}"></div>
          <div class="form-group"><label>회당 시간(분)</label><input type="number" id="w-eplen" value="${work?.episodeLength||''}"></div>
          <div class="form-group"><label>감독</label><input type="text" id="w-dir" value="${esc(work?.director||'')}"></div>
          <div class="form-group"><label>작가</label><input type="text" id="w-wrt" value="${esc(work?.writer||'')}"></div>
          <div class="form-group"><label>방송사</label><input type="text" id="w-bc" value="${esc(work?.broadcaster||'')}"></div>
        </div>
        <div class="form-group"><label>OTT 플랫폼</label>
          <div class="ott-grid">
            ${OTT_LIST.map(p=>`<label class="ott-checkbox"><input type="checkbox" value="${p}" ${(work?.ottPlatforms||[]).includes(p)?'checked':''}><span>${p}</span></label>`).join('')}
          </div>
          <div class="ott-custom-row">
            <input type="text" id="ott-custom-inp" placeholder="기타 직접 입력">
            <button onclick="addOttCustom()">추가</button>
          </div>
          <div id="ott-custom-tags">${_wOttCustom.map((p,i)=>`<span class="ott-tag">${esc(p)}<button onclick="removeOttCustom(${i})">×</button></span>`).join('')}</div>
        </div>
        <div class="form-group"><label>시청 상태</label>
          <div class="status-select">
            ${STATUS.map(s=>`<button class="status-btn ${(work?.status||'planned')===s.v?'active':''}"
              style="--status-color:${s.c}" onclick="pickStatus(this,'${s.v}')">${s.l}</button>`).join('')}
          </div>
          <input type="hidden" id="w-status" value="${work?.status||'planned'}">
        </div>
        <div class="form-group"><label><input type="checkbox" id="w-fav" ${work?.favorite?'checked':''}> 즐겨찾기</label></div>
        ${work?`<button class="danger-btn" onclick="deleteWorkConfirm('${actorId}','${work.id}')">이 작품 삭제</button>`:''}
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="closeModal()">취소</button>
        <button class="btn-primary" onclick="saveWork('${actorId}','${workId}')">저장</button>
      </div>
    </div>`;
  document.getElementById('modal-overlay').classList.add('open');
  setupDrop('w-poster-zone',b64=>{_wPoster=b64;previewPhoto('w-poster-zone',b64,'w');});
}
function handleWPosterChange(inp){
  img2b64(inp.files[0]).then(b64=>{_wPoster=b64;previewPhoto('w-poster-zone',b64,'w');}).catch(e=>toast(e.message,'error'));
}
function removeWPoster(){
  _wPoster=null;
  const z=document.getElementById('w-poster-zone');
  if(z){z.querySelector('.preview-img')?.remove();z.querySelector('.remove-photo-btn')?.remove();}
}
function pickStatus(btn,val){
  document.querySelectorAll('.status-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('w-status').value=val;
}
function addOttCustom(){
  const inp=document.getElementById('ott-custom-inp');
  const v=inp.value.trim(); if(!v)return;
  _wOttCustom.push(v); inp.value='';
  document.getElementById('ott-custom-tags').innerHTML=_wOttCustom.map((p,i)=>`<span class="ott-tag">${esc(p)}<button onclick="removeOttCustom(${i})">×</button></span>`).join('');
}
function removeOttCustom(idx){
  _wOttCustom.splice(idx,1);
  document.getElementById('ott-custom-tags').innerHTML=_wOttCustom.map((p,i)=>`<span class="ott-tag">${esc(p)}<button onclick="removeOttCustom(${i})">×</button></span>`).join('');
}
async function saveWork(actorId,workId){
  const title=document.getElementById('w-title').value.trim();
  if(!title){toast('제목을 입력하세요','error');return;}
  const actor=findActor(actorId); if(!actor)return;
  const genreVal=document.getElementById('w-genre').value.trim();
  const data={
    title, originalTitle:document.getElementById('w-orig').value.trim(),
    year:parseInt(document.getElementById('w-year').value)||null,
    country:document.getElementById('w-country').value.trim(),
    genre:genreVal?genreVal.split(',').map(s=>s.trim()).filter(Boolean):[],
    totalEpisodes:parseInt(document.getElementById('w-eps').value)||0,
    episodeLength:parseInt(document.getElementById('w-eplen').value)||null,
    director:document.getElementById('w-dir').value.trim(),
    writer:document.getElementById('w-wrt').value.trim(),
    broadcaster:document.getElementById('w-bc').value.trim(),
    ottPlatforms:[...document.querySelectorAll('.ott-checkbox input:checked')].map(cb=>cb.value),
    ottCustom:[..._wOttCustom],
    status:document.getElementById('w-status').value,
    favorite:document.getElementById('w-fav').checked,
    poster:_wPoster,
  };
  if(workId){
    Object.assign(findWork(actorId,workId),data);
    save();closeModal();toast('작품 수정됨');renderMain();
  } else {
    const work={id:genId(),...data,watchedEpisodes:[],ratings:{},customRatings:[],memos:{},voiceActors:[],createdAt:new Date().toISOString()};
    if(!actor.works)actor.works=[];
    actor.works.push(work);save();closeModal();
    toast('작품 추가됨 🎬');
    S.expandId=work.id; renderMain();
  }
}

// ── PHOTO HELPERS ─────────────────────────────────────────
function previewPhoto(zoneId,b64,prefix){
  const z=document.getElementById(zoneId); if(!z)return;
  z.querySelector('.upload-placeholder')?.remove();
  const ex=z.querySelector('.preview-img');
  if(ex) ex.src=b64;
  else z.insertAdjacentHTML('afterbegin',`<img src="${b64}" class="preview-img ${prefix==='w'?'poster-preview':''}">`);
  if(!z.querySelector('.remove-photo-btn'))
    z.insertAdjacentHTML('beforeend',`<button class="remove-photo-btn" onclick="remove${prefix==='a'?'A':'W'}Photo()">×</button>`);
}
function setupDrop(zoneId,cb){
  const z=document.getElementById(zoneId); if(!z)return;
  z.addEventListener('dragover',e=>{e.preventDefault();z.classList.add('drag-over');});
  z.addEventListener('dragleave',()=>z.classList.remove('drag-over'));
  z.addEventListener('drop',async e=>{
    e.preventDefault();z.classList.remove('drag-over');
    const f=e.dataTransfer.files[0];
    if(f){try{cb(await img2b64(f));}catch(e2){toast(e2.message,'error');}}
  });
}

// Paste image into open modal
document.addEventListener('paste',async e=>{
  if(!document.getElementById('modal-overlay').classList.contains('open'))return;
  for(const item of e.clipboardData?.items||[]){
    if(item.type.startsWith('image/')){
      try{
        const b64=await img2b64(item.getAsFile());
        if(document.getElementById('a-photo-zone')){_aPhoto=b64;previewPhoto('a-photo-zone',b64,'a');}
        else if(document.getElementById('w-poster-zone')){_wPoster=b64;previewPhoto('w-poster-zone',b64,'w');}
      }catch(err){toast(err.message,'error');}
      break;
    }
  }
});

// ── CLOSE MODAL ───────────────────────────────────────────
function closeModal(){
  document.getElementById('modal-overlay').classList.remove('open');
  setTimeout(()=>{document.getElementById('modal-container').innerHTML='';},320);
  _aPhoto=null;_wPoster=null;
}

// ── IMPORT / EXPORT ───────────────────────────────────────
function exportJSON(){
  const blob=new Blob([JSON.stringify({version:APP_VER,actors:S.actors},null,2)],{type:'application/json'});
  dlBlob(blob,`filmography_${new Date().toISOString().slice(0,10)}.json`);
  toast('JSON 내보내기 완료');
}
function importJSON(inp){
  const file=inp.files[0]; if(!file)return;
  const reader=new FileReader();
  reader.onload=async e=>{
    try{
      const data=JSON.parse(e.target.result);
      if(!Array.isArray(data.actors))throw new Error('잘못된 파일');
      if(!await confirm2(`${data.actors.length}명의 배우 데이터를 불러올까요?\n(기존 데이터가 덮어씌워집니다)`))return;
      S.actors=data.actors; save();navigate('home',{},true);toast(`${data.actors.length}명 불러오기 완료`);
    }catch(err){toast('불러오기 실패: '+err.message,'error');}
    inp.value='';
  };
  reader.readAsText(file);
}

// ── NAV INIT ──────────────────────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const v=btn.dataset.view;
    const back=v==='home'&&S.view==='actor';
    if(v!==S.view) navigate(v,{},back);
  });
});

// ── INIT ──────────────────────────────────────────────────
load();
navigate('home');
