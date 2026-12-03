// Pending imports and editing choices are transient; authoritative statistics live on the server.
let bpStatsPending=null, bpStatsImportBusy=false;
let bpStatsAutoBanEdit=null;
const bpStatsChoices=new Map();
function statsPortraits(names, assets) {
  return names.map(name => {
    const asset = assets.get(BpStats.key(name));
    const src = asset?.portrait || asset?.poster;
    return src ? `<img class="stats-portrait" loading="lazy" src="${esc(src)}" alt="">` : '';
  }).join('');
}
function statsChoicePreview(choice, info, assets) {
  if (choice.mode === 'ban') return '恢复禁用英雄列表';
  return `<span class="stats-images">${statsPortraits(info.heroes,assets)}</span>${esc(info.label)}　<strong>${esc(info.value)}</strong><small>${esc(info.heroes.join(' + '))} ${esc(info.note)}</small>`;
}
function statsRecordPicker(records, choice, assets) {
  if (!records.length) return '<p class="quality">没有该队记录</p>';
  const buttons = records.map(record => {
    const names = record.heroes.join(' + ');
    const value = JSON.stringify(record.heroes);
    const selected = value === JSON.stringify(choice.heroes);
    return `<button type="button" class="stats-record" data-heroes="${esc(value)}" data-names="${esc(names)}" aria-pressed="${selected}">
      <span class="stats-images">${statsPortraits(record.heroes, assets)}</span>
      <span>${esc(names)}<small>${esc(BpStats.percent(record.rate))}${record.games == null ? '' : ' · ' + record.games + ' 局'}</small></span>
    </button>`;
  }).join('');
  return `<label>已导入记录<input class="stats-search" type="search" placeholder="搜索英雄名或组合成员" value="${esc(choice.query || '')}"></label>
    <div class="stats-records">${buttons}</div><p class="stats-no-match quality" hidden>没有匹配的记录</p>`;
}
function mountBpStatsControls(){
  const grid=document.querySelector('#draft .grid');if(!grid)return;
  grid.querySelector('.bp-stats-controls')?.remove();
  const data=BpStats.normalize(state.bpStats),panel=document.createElement('article');
  panel.className='card span-12 bp-stats-controls';
  const assets = new Map(heroCatalog.map(hero => [BpStats.key(hero.name), hero]));
  const sidePanel=side=>{
    const team=BpStats.key(state.teams[side].name),choice=bpStatsChoices.get(team)||{mode:'side',heroes:[],seconds:10};bpStatsChoices.set(team,choice);
    const options=data.records.filter(r=>r.team===team&&r.mode===choice.mode);
    if(['hero','combo'].includes(choice.mode)&&!options.some(r=>JSON.stringify(r.heroes)===JSON.stringify(choice.heroes)))choice.heroes=options[0]?.heroes||[];
    const info=BpStats.describe(data,team,side,choice),current=BpStats.active(data,team);
    return `<section class="bp-stats-team" data-side="${side}"><h3>${side==='blue'?'左侧 · 蓝方':'右侧 · 红方'} ${esc(team)}</h3><p class="quality">正在显示：${current?esc(BpStats.describe(data,team,side,current).label):'Ban 列表'}</p><label>展示内容<select class="stats-mode">${[['ban','Ban 列表'],['side','当前阵营胜率'],['hero','单英雄胜率'],['combo','英雄组合胜率']].map(([v,t])=>`<option value="${v}" ${choice.mode===v?'selected':''}>${t}</option>`).join('')}</select></label>${['hero','combo'].includes(choice.mode)?statsRecordPicker(options,choice,assets):''}<label>播出时长<select class="stats-seconds">${[10,15,30,0].map(n=>`<option value="${n}" ${+choice.seconds===n?'selected':''}>${n?n+'秒后恢复 Ban':'持续展示'}</option>`).join('')}</select></label><div class="stats-preview">${statsChoicePreview(choice,info,assets)}</div><button class="primary stats-publish" ${['hero','combo'].includes(choice.mode)&&!options.length?'disabled':''}>播出到${side==='blue'?'左':'右'}侧</button></section>`;
  };
  const records=bpStatsPending?.records||[];
  panel.innerHTML=`<div class="card-title"><h2>BP 胜率资料与数据卡</h2><a href="/templates/bp-winrates.xlsx" download="BP胜率模板.xlsx">下载胜率 Excel 模板</a></div><p class="quality">Excel 是统计资料来源。按队名匹配；交换红蓝方后统计卡跟随队伍，阵营胜率自动切换。只替换左右 Ban 区域，不影响 BP 操作和计时。重新导入会覆盖旧统计。</p><label>选择胜率 Excel<input class="stats-file" type="file" accept=".xlsx" ${bpStatsImportBusy?'disabled':''}></label><p class="quality">${bpStatsImportBusy?'正在校验…':data.fileName?`已保存：${esc(data.fileName)} · ${esc(data.importedAt)} · ${data.records.length} 条统计`:'尚未导入胜率资料'}</p>${bpStatsPending?`<div class="stats-import-preview"><h3>待确认导入：${esc(bpStatsPending.fileName)}</h3><p>${records.length} 条记录 · 队伍：${esc([...new Set(records.map(r=>r.team))].join('、'))}</p><p>${['blue','red'].map(s=>`${esc(state.teams[s].name)}：${records.some(r=>r.team===BpStats.key(state.teams[s].name))?'已匹配':'无对应记录，请核对队名'}`).join('；')}</p><div class="stats-table"><table><thead><tr><th>队伍</th><th>统计内容</th><th>胜率</th><th>局数</th></tr></thead><tbody>${records.map(r=>`<tr><td>${esc(r.team)}</td><td><span class="stats-images">${statsPortraits(r.heroes,assets)}</span>${esc(r.mode==='side'?(r.side==='blue'?'蓝方胜率':'红方胜率'):r.heroes.join(' + '))}</td><td>${esc(BpStats.percent(r.rate))}</td><td>${r.games??'—'}</td></tr>`).join('')}</tbody></table></div><div class="button-row"><button class="primary stats-import" ${bpStatsImportBusy?'disabled':''}>确认导入统计资料</button><button class="stats-discard">取消</button></div></div>`:''}<div class="bp-stats-columns">${sidePanel('blue')}${sidePanel('red')}</div><label class="stats-auto"><input type="checkbox" class="stats-auto-ban" ${data.restoreOnBan?'checked':''}>正式禁用英雄时自动恢复双方 Ban 列表（随下一次播出应用）</label><div class="button-row"><button class="stats-both">双方阵营胜率 · 10秒</button><button class="stats-restore">立即恢复双方 Ban 列表</button></div>`;
  const bottomControls=grid.querySelector('.draft-manual-controls');if(bottomControls)bottomControls.before(panel);else grid.append(panel);
  const run=async fn=>{try{await fn();}catch(error){toast(error.message);}};
  panel.querySelector('.stats-file').onchange=event=>run(async()=>{const file=event.target.files[0];if(!file)return;bpStatsImportBusy=true;bpStatsPending=null;mountBpStatsControls();try{const dataBase64=await fileAsDataUrl(file);const preview=await api('/api/draft/stats/preview',{dataBase64,fileName:file.name});bpStatsPending={...preview,dataBase64};}finally{bpStatsImportBusy=false;mountBpStatsControls();}});
  panel.querySelector('.stats-discard')?.addEventListener('click',()=>{bpStatsPending=null;mountBpStatsControls();});
  panel.querySelector('.stats-import')?.addEventListener('click',()=>run(async()=>{if(bpStatsImportBusy||!bpStatsPending)return;const pending=bpStatsPending;bpStatsImportBusy=true;mountBpStatsControls();try{const result=await api('/api/draft/stats/import',pending);state=result.state;bpStatsPending=null;toast('胜率资料已保存，请选择数据卡播出');}finally{bpStatsImportBusy=false;mountBpStatsControls();}}));
  const autoBan=panel.querySelector('.stats-auto-ban');
  autoBan.checked=bpStatsAutoBanEdit??data.restoreOnBan;
  autoBan.onchange=()=>{bpStatsAutoBanEdit=autoBan.checked;};
  const publish=async body=>{const result=await send('/api/draft/stats/display',{...body,restoreOnBan:autoBan.checked});if(result)bpStatsAutoBanEdit=null;};
  panel.querySelectorAll('.bp-stats-team').forEach(section=>{
    const side=section.dataset.side,team=BpStats.key(state.teams[side].name),choice=bpStatsChoices.get(team);
    section.querySelector('.stats-mode').onchange=e=>{choice.mode=e.target.value;choice.heroes=[];choice.query='';mountBpStatsControls();};
    const search = section.querySelector('.stats-search');
    if (search) {
      const records = section.querySelector('.stats-records');
      const filter = () => {
        const terms = BpStats.key(search.value).toLowerCase().split(/[\s+]+/).filter(Boolean);
        choice.query = search.value;
        for (const button of records.children) {
          const names = BpStats.key(button.dataset.names).toLowerCase();
          button.hidden = !terms.every(term => names.includes(term));
        }
        section.querySelector('.stats-no-match').hidden = !!records.querySelector('button:not([hidden])');
        section.querySelector('.stats-publish').disabled = !records.querySelector('[aria-pressed="true"]:not([hidden])');
      };
      filter();
      search.oninput = filter;
      records.onclick = event => {
        const button = event.target.closest('.stats-record');
        if (!button) return;
        choice.heroes = JSON.parse(button.dataset.heroes);
        for (const item of records.children) item.setAttribute('aria-pressed', String(item === button));
        const info = BpStats.describe(data,team,side,choice);
        section.querySelector('.stats-preview').innerHTML = statsChoicePreview(choice,info,assets);
        section.querySelector('.stats-publish').disabled = false;
      };
    }
    section.querySelector('.stats-seconds').onchange=e=>{choice.seconds=+e.target.value;};
    section.querySelector('.stats-publish').onclick=()=>publish({side,expectedTeam:team,mode:choice.mode,seconds:choice.seconds,heroes:choice.heroes});
  });
  panel.querySelector('.stats-both').onclick=()=>publish({side:'both',mode:'side',seconds:10});
  panel.querySelector('.stats-restore').onclick=()=>publish({restoreAll:true});
}
