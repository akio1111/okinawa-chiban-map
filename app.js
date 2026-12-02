'use strict';
const VERSION = '2026.12.02';
const PMTILES_URL = new URL('data/chiban.pmtiles', location.href).href;
const DATA_CACHE = 'chiban-data-v1';
const $ = id => document.getElementById(id);
const toast = (m, ms = 1800) => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); };
$('ver').textContent = 'バージョン ' + VERSION;

// ---------- 地番の表記 ----------
const fmtNo = n => !n ? '' : (/^\d+(-\d+)*$/.test(n) ? n.replace('-', '番') : n);
const fmtArea = p => [p.o, p.t, p.k].filter(Boolean).join(' ');

// ---------- PMTiles（保存済みなら端末内から読む） ----------
const protocol = new pmtiles.Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
async function pmtilesKey() {
  try {
    const c = await caches.open(DATA_CACHE);
    const r = await c.match(PMTILES_URL);
    if (r) {
      const blob = await r.blob();
      const file = new File([blob], 'local-chiban.pmtiles');
      protocol.add(new pmtiles.PMTiles(new pmtiles.FileSource(file)));
      return 'local-chiban.pmtiles';
    }
  } catch (e) { console.warn(e); }
  return PMTILES_URL;
}

const GSI_ATTR = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">国土地理院</a>';
const MOJ_ATTR = '法務省 登記所備付地図データ（加工）';

async function init() {
  const key = await pmtilesKey();
  const saved = JSON.parse(localStorage.getItem('view') || 'null');
  const map = new maplibregl.Map({
    container: 'map',
    center: saved ? saved.c : [127.6792, 26.2124],
    zoom: saved ? saved.z : 15,
    minZoom: 8, maxZoom: 20,
    maxBounds: [[126.9, 25.9], [128.6, 27.0]],
    attributionControl: { compact: true },
    localIdeographFontFamily: '"Hiragino Sans","Noto Sans JP",sans-serif',
    dragRotate: false, pitchWithRotate: false,
    style: {
      version: 8,
      glyphs: new URL('fonts/', location.href).href + '{fontstack}/{range}.pbf',
      sources: {
        std: { type: 'raster', tiles: ['https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18, attribution: GSI_ATTR },
        photo: { type: 'raster', tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'], tileSize: 256, maxzoom: 18, attribution: GSI_ATTR },
        chiban: { type: 'vector', url: 'pmtiles://' + key, attribution: MOJ_ATTR },
        hl: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
      },
      layers: [
        { id: 'std', type: 'raster', source: 'std' },
        { id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } },
        { id: 'fude-fill', type: 'fill', source: 'chiban', 'source-layer': 'fude', minzoom: 14, paint: { 'fill-color': '#ff6f00', 'fill-opacity': 0.06 } },
        { id: 'fude-line', type: 'line', source: 'chiban', 'source-layer': 'fude', minzoom: 14, paint: { 'line-color': '#d84315', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 17, 1.2, 19, 2] } },
        { id: 'hl-fill', type: 'fill', source: 'hl', paint: { 'fill-color': '#ffeb3b', 'fill-opacity': 0.45 } },
        { id: 'hl-line', type: 'line', source: 'hl', paint: { 'line-color': '#d50000', 'line-width': 4 } },
        { id: 'label', type: 'symbol', source: 'chiban', 'source-layer': 'label', minzoom: 16.5,
          layout: { 'text-field': ['get', 'n'], 'text-font': ['bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 16.5, 11, 19, 16], 'text-padding': 1 },
          paint: { 'text-color': '#111', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } }
      ]
    }
  });
  window.map = map;
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

  // ---------- 中央の地番 ----------
  let current = null, mode = 'center', lastPos = null, target = null;
  function setHighlight(f) {
    map.getSource('hl').setData(f ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: f.geometry, properties: {} }] } : { type: 'FeatureCollection', features: [] });
  }
  function readAt(lngLat) {
    const z = map.getZoom();
    $('hint').hidden = z >= 14;
    if (z < 14) { show(null, '拡大してください'); return; }
    const pt = map.project(lngLat);
    const fs = map.queryRenderedFeatures(pt, { layers: ['fude-fill'] });
    let f = null;
    if (target) f = fs.find(x => x.properties.n === target.n && x.properties.o === target.o && x.properties.t === target.t);
    if (!f) f = fs.find(x => !String(x.properties.n).startsWith('筆界未定')) || fs[0] || null;
    show(f);
  }
  function show(f, msg) {
    current = f ? f.properties : null;
    $('panelLabel').textContent = mode === 'gps' ? '現在地の地番' + (lastPos ? `（GPS誤差 約${Math.round(lastPos.coords.accuracy)}m）` : '') : '画面中央の地番';
    if (!f) { $('chiban').textContent = msg || '地番データなし'; $('sub').textContent = ''; setHighlight(null); return; }
    const p = f.properties;
    $('chiban').textContent = fmtNo(p.n);
    $('sub').textContent = p.c.split('郡').pop() + ' ' + fmtArea(p);
    setHighlight(f);
  }
  const update = () => readAt(map.getCenter());
  map.on('idle', update);
  let upT; map.on('data', e => { if (e.sourceId === 'chiban') { clearTimeout(upT); upT = setTimeout(update, 150); } });
  map.on('dragstart', () => { target = null; });
  map.on('moveend', () => { update(); localStorage.setItem('view', JSON.stringify({ c: map.getCenter().toArray(), z: map.getZoom() })); });

  $('copyBtn').onclick = async () => {
    if (!current) return toast('地番がありません');
    const s = `${current.c.split('郡').pop()} ${fmtArea(current)} ${fmtNo(current.n)}`.replace(/\s+/g, ' ');
    try { await navigator.clipboard.writeText(s); toast('コピーしました\n' + s); } catch { toast(s, 4000); }
  };
  $('mapsBtn').onclick = () => { const c = map.getCenter(); location.href = `https://maps.apple.com/?ll=${c.lat},${c.lng}&q=${encodeURIComponent($('chiban').textContent)}`; };

  // ---------- 現在地 ----------
  let watchId = null, marker = null, follow = true;
  function stopGps() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; mode = 'center'; $('gpsBtn').classList.remove('on'); update(); }
  $('gpsBtn').onclick = () => {
    if (watchId != null) { stopGps(); return; }
    if (!navigator.geolocation) return toast('位置情報が使えません');
    toast('現在地を取得中…');
    mode = 'gps'; follow = true; $('gpsBtn').classList.add('on');
    watchId = navigator.geolocation.watchPosition(pos => {
      lastPos = pos;
      const ll = [pos.coords.longitude, pos.coords.latitude];
      if (!marker) { const el = document.createElement('div'); el.style.cssText = 'width:22px;height:22px;border-radius:50%;background:#1e88e5;border:4px solid #fff;box-shadow:0 0 0 2px #1e88e5'; marker = new maplibregl.Marker({ element: el }); }
      marker.setLngLat(ll).addTo(map);
      if (follow) map.jumpTo({ center: ll, zoom: Math.max(map.getZoom(), 18) });
    }, err => { toast(err.code === 1 ? '位置情報の利用を許可してください（設定 > プライバシー > 位置情報 > Safari）' : '現在地を取得できません', 4000); stopGps(); },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  };
  map.on('dragstart', () => { if (watchId != null) { follow = false; mode = 'center'; $('gpsBtn').classList.remove('on'); navigator.geolocation.clearWatch(watchId); watchId = null; } });

  // ---------- 背景切替 ----------
  let photo = false;
  $('layerBtn').onclick = () => {
    photo = !photo;
    map.setLayoutProperty('photo', 'visibility', photo ? 'visible' : 'none');
    map.setLayoutProperty('std', 'visibility', photo ? 'none' : 'visible');
    $('layerBtn').querySelector('span').textContent = photo ? '地図' : '写真';
    map.setPaintProperty('fude-line', 'line-color', photo ? '#ffeb3b' : '#d84315');
    map.setPaintProperty('label', 'text-halo-color', photo ? '#ffeb3b' : '#fff');
  };

  // ---------- 検索 ----------
  const cities = await (await fetch('data/cities.json')).json();
  const idxCache = {};
  const selCity = $('selCity'), selArea = $('selArea'), inNo = $('inNo'), results = $('results');
  selCity.innerHTML = '<option value="">選択してください</option>' + cities.map(c => `<option value="${c.code}">${c.name}</option>`).join('');
  async function loadIdx(code) { if (!idxCache[code]) idxCache[code] = await (await fetch(`data/idx/${code}.json`)).json(); return idxCache[code]; }
  selCity.onchange = async () => {
    selArea.disabled = inNo.disabled = true; results.innerHTML = ''; selArea.innerHTML = '';
    if (!selCity.value) return;
    selArea.innerHTML = '<option>読み込み中…</option>';
    const idx = await loadIdx(selCity.value);
    const keys = Object.keys(idx.g).sort((a, b) => a.localeCompare(b, 'ja'));
    selArea.innerHTML = '<option value="">選択してください</option>' + keys.map(k => `<option value="${k}">${k.split('|').filter(Boolean).join(' ')}（${idx.g[k].length}）</option>`).join('');
    selArea.disabled = false; localStorage.setItem('city', selCity.value);
  };
  selArea.onchange = () => { inNo.disabled = !selArea.value; results.innerHTML = ''; if (selArea.value) { inNo.value = ''; inNo.focus(); } };
  const norm = s => s.normalize('NFKC').replace(/[番の－ー―‐]/g, '-').replace(/地$/, '').replace(/\s/g, '');
  inNo.oninput = () => {
    const idx = idxCache[selCity.value]; if (!idx || !selArea.value) return;
    const q = norm(inNo.value); const rows = idx.g[selArea.value];
    if (!q) { results.innerHTML = ''; return; }
    let hits = rows.filter(r => r[0] === q);
    const pre = rows.filter(r => r[0] !== q && (r[0].startsWith(q + '-') || r[0].startsWith(q)));
    pre.sort((a, b) => a[0].localeCompare(b[0], 'ja', { numeric: true }));
    hits = hits.concat(pre);
    results.innerHTML = hits.slice(0, 50).map((r, i) => `<li data-i="${i}">${fmtNo(r[0])}</li>`).join('') + (hits.length > 50 ? `<li class="more">ほか ${hits.length - 50} 件（続けて入力して絞り込み）</li>` : '') + (hits.length ? '' : '<li class="more">見つかりません</li>');
    results.onclick = e => { const li = e.target.closest('li[data-i]'); if (!li) return; const r = hits[+li.dataset.i]; goTo(r); };
  };
  function goTo(r) {
    const [o, t, k] = selArea.value.split('|'); target = { n: r[0], o, t };
    $('searchSheet').hidden = true; if (watchId != null) stopGps();
    mode = 'center'; map.flyTo({ center: [r[1] / 1e6, r[2] / 1e6], zoom: 18.5, speed: 2 });
  }
  $('searchBtn').onclick = async () => {
    $('menuSheet').hidden = true; $('searchSheet').hidden = false;
    if (!selCity.value) {
      // 画面中央の市町村を初期選択
      const name = current && current.c ? current.c.split('郡').pop() : null;
      const c = cities.find(c => c.name === name) || cities.find(c => c.code === localStorage.getItem('city'));
      if (c) { selCity.value = c.code; await selCity.onchange(); if (current) { const k = [current.o || '', current.t || '', current.k || ''].join('|'); if (idxCache[c.code].g[k]) { selArea.value = k; selArea.onchange(); } } }
    }
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => $(b.dataset.close).hidden = true);
  $('menuBtn').onclick = () => { $('searchSheet').hidden = true; $('menuSheet').hidden = false; refreshDl(); };

  // ---------- オフライン保存 ----------
  async function refreshDl() {
    const c = await caches.open(DATA_CACHE); const r = await c.match(PMTILES_URL);
    $('dlStatus').textContent = r ? '✅ 保存済み（電波がなくても地番を表示・検索できます）' : '未保存（電波が必要です）';
  }
  $('dlBtn').onclick = async () => {
    const btn = $('dlBtn'); btn.disabled = true;
    try {
      if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
      const c = await caches.open(DATA_CACHE);
      const res = await fetch(PMTILES_URL, { cache: 'no-store' });
      const total = +res.headers.get('content-length') || 0; const reader = res.body.getReader(); const chunks = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; $('dlStatus').textContent = `地図データ保存中… ${(got / 1048576).toFixed(0)}MB` + (total ? ` / ${(total / 1048576).toFixed(0)}MB` : ''); }
      await c.put(PMTILES_URL, new Response(new Blob(chunks), { headers: { 'content-type': 'application/octet-stream' } }));
      for (let i = 0; i < cities.length; i++) { $('dlStatus').textContent = `検索データ保存中… ${i + 1}/${cities.length}`; await c.add(`data/idx/${cities[i].code}.json`); }
      await c.add('data/cities.json');
      toast('保存しました。アプリを再起動すると端末内のデータを使います。', 3500);
    } catch (e) { toast('保存に失敗しました：' + e.message, 4000); }
    btn.disabled = false; refreshDl();
  };
  $('delBtn').onclick = async () => { await caches.delete(DATA_CACHE); refreshDl(); toast('削除しました'); };

  const net = () => $('net').hidden = navigator.onLine;
  addEventListener('online', net); addEventListener('offline', net); net();
}

// ---------- パスコード ----------
const PASS_HASH = '983f94af81584457c38fe2f82d0a2f09480796561dfb6a91dfad0ea045735538';
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('okinawa-chiban:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function gate() {
  if (PASS_HASH.startsWith('__') || localStorage.getItem('pass') === PASS_HASH) return;
  const g = document.createElement('div');
  g.id = 'gate';
  g.innerHTML = '<div><h1>沖縄本島 地番マップ</h1><p>社内用です。パスコードを入力してください。</p><input id="pc" type="password" inputmode="numeric" autocomplete="off"><button id="pcBtn">開く</button><p id="pcErr"></p></div>';
  document.body.appendChild(g);
  await new Promise(ok => {
    const tryIt = async () => { if (await sha($('pc').value.trim()) === PASS_HASH) { localStorage.setItem('pass', PASS_HASH); g.remove(); ok(); } else { $('pcErr').textContent = 'パスコードが違います'; } };
    $('pcBtn').onclick = tryIt; $('pc').onkeydown = e => { if (e.key === 'Enter') tryIt(); };
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
gate().then(init);
