// Draft edits live only in this console. Broadcasting happens exclusively on Apply.
const mvpArtDrafts=new Map();
let mvpArtSelected='',mvpArtSaving=false,mvpArtDialog=null;
function mvpArtCurrentPlayer(){return state?.postgame?.players?.find(p=>p.id===(state.mvp.confirmedId||state.mvp.candidateId));}
function mvpArtDraft(hero){
  let draft=mvpArtDrafts.get(hero);
  const saved=MvpArt.configFor(state.mvpArtProfiles,hero);
  if(!draft||!draft.dirty){draft={config:{...saved},dirty:false};mvpArtDrafts.set(hero,draft);}
  return draft;
}
function mvpArtResizePreview(){
  const box=mvpArtDialog?.querySelector('.mvp-art-preview-frame'),iframe=box?.querySelector('iframe');
  if(iframe)iframe.style.transform=`scale(${box.clientWidth/1920})`;
}
function mvpArtRefreshPreview(){
  if(!mvpArtDialog?.open)return;
  const asset=heroCatalog.find(h=>h.name===mvpArtSelected),draft=mvpArtDraft(mvpArtSelected);
  const current=mvpArtCurrentPlayer();
  const candidate=(current&&MvpArt.heroKey(current.hero,current.role)===mvpArtSelected?current:null)||state.postgame.players.find(p=>MvpArt.heroKey(p.hero,p.role)===mvpArtSelected);
  const sample=candidate||{name:'选手 ID',hero:mvpArtSelected,role:'分路',kills:0,deaths:0,assists:0,gold:0,damage:0,damageTaken:0};
  const iframe=mvpArtDialog.querySelector('iframe');
  iframe.contentWindow?.postMessage({type:'mvp-art-preview',candidate:sample,asset,config:draft.config},location.origin);
  mvpArtDialog.querySelector('[data-caption]').textContent=candidate?'使用本局选手数据预览 · 拖动仅影响此预览':'示例选手数据 · 可在比赛前为任意英雄保存构图';
  const status=mvpArtDialog.querySelector('[data-status]');
  status.textContent=draft.dirty?'有未应用的构图调整':'当前为已保存构图';status.classList.toggle('dirty',draft.dirty);
  mvpArtResizePreview();
}
function mvpArtFillFields(){
  const asset=heroCatalog.find(h=>h.name===mvpArtSelected),config=mvpArtDraft(mvpArtSelected).config;
  for(const field of ['source','fit','x','y','zoom'])mvpArtDialog.querySelector(`[name="${field}"]`).value=config[field];
  for(const option of mvpArtDialog.querySelector('[name=source]').options)option.disabled=!asset?.[option.value];
  for(const field of ['x','y','zoom']){
    const full=config.fit==='contain',value=full?(field==='zoom'?100:50):config[field];
    const input=mvpArtDialog.querySelector(`[name="${field}"]`);
    input.disabled=full;input.value=value;
    mvpArtDialog.querySelector(`[data-value="${field}"]`).textContent=`${value}%`;
  }
  mvpArtRefreshPreview();
}
function openMvpArtEditor(){
  if(!heroCatalog.length){toast('英雄素材尚未加载，请稍后再试',true);return;}
  if(!mvpArtDialog){
    mvpArtDialog=document.createElement('dialog');mvpArtDialog.className='mvp-art-editor';mvpArtDialog.setAttribute('aria-labelledby','mvp-art-title');
    mvpArtDialog.innerHTML=`<header><h2 id="mvp-art-title">MVP 海报构图</h2><button type="button" data-close>关闭</button></header><div class="mvp-art-editor-layout"><div><div class="mvp-art-preview-frame"><iframe src="/mvp-preview.html" title="MVP 构图实时预览"></iframe></div><p class="mvp-art-preview-caption" data-caption></p></div><div class="mvp-art-fields"><label>选择英雄<select name="hero"></select></label><button type="button" data-current>定位当前 MVP 英雄</button><label>展示素材<select name="source"><option value="poster">海报</option><option value="portrait">半身像</option></select></label><label>显示模式<select name="fit"><option value="cover">铺满取景（可调整）</option><option value="contain">完整显示（模糊背景填充）</option></select></label>${[['x','左右取景：左 → 右',0,100],['y','上下取景：上 → 下',0,100],['zoom','缩放',50,200]].map(([field,label,min,max])=>`<label><span class="mvp-art-slider-head">${label}<output data-value="${field}"></output></span><input name="${field}" type="range" min="${min}" max="${max}" step="1" aria-label="${label}"></label>`).join('')}<p class="quality">完整显示会展示整张原图。铺满模式可缩小至 50%，空余区域同样有模糊背景。构图按英雄保存，元流之子各职业分别保存。</p></div></div><footer><span data-status role="status"></span><div class="button-row"><button type="button" data-default>预览默认构图</button><button type="button" data-discard>撤销未保存调整</button><button type="button" class="primary" data-apply>应用并保存</button></div></footer>`;
    document.body.append(mvpArtDialog);
    new ResizeObserver(mvpArtResizePreview).observe(mvpArtDialog.querySelector('.mvp-art-preview-frame'));
    mvpArtDialog.querySelector('iframe').addEventListener('load',mvpArtRefreshPreview);
    mvpArtDialog.querySelector('[data-close]').addEventListener('click',()=>mvpArtDialog.close());
    mvpArtDialog.querySelector('[name=hero]').addEventListener('change',e=>{mvpArtSelected=e.target.value;mvpArtFillFields();});
    mvpArtDialog.querySelector('[data-current]').addEventListener('click',()=>{
      const player=mvpArtCurrentPlayer(),key=player&&MvpArt.heroKey(player.hero,player.role);
      if(!heroCatalog.some(h=>h.name===key)){toast('当前 MVP 暂无可用素材，请从列表选择英雄',true);return;}
      mvpArtSelected=key;mvpArtDialog.querySelector('[name=hero]').value=key;mvpArtFillFields();
    });
    for(const field of ['source','fit','x','y','zoom'])mvpArtDialog.querySelector(`[name="${field}"]`).addEventListener('input',e=>{
      const draft=mvpArtDraft(mvpArtSelected);draft.config[field]=['x','y','zoom'].includes(field)?Number(e.target.value):e.target.value;draft.dirty=true;mvpArtFillFields();
    });
    mvpArtDialog.querySelector('[data-default]').addEventListener('click',()=>{mvpArtDrafts.set(mvpArtSelected,{config:MvpArt.defaults(mvpArtSelected),dirty:true});mvpArtFillFields();});
    mvpArtDialog.querySelector('[data-discard]').addEventListener('click',()=>{mvpArtDrafts.delete(mvpArtSelected);mvpArtFillFields();});
    mvpArtDialog.querySelector('[data-apply]').addEventListener('click',async()=>{
      if(mvpArtSaving)return;
      const hero=mvpArtSelected,config={...mvpArtDraft(hero).config},button=mvpArtDialog.querySelector('[data-apply]');
      mvpArtSaving=true;button.disabled=true;button.textContent='保存中…';
      try{
        const result=await send('/api/mvp/art',{hero,config});
        if(result){
          const draft=mvpArtDrafts.get(hero);
          if(JSON.stringify(draft?.config)===JSON.stringify(config))draft.dirty=false;
          mvpArtFillFields();toast(`${hero}的 MVP 构图已保存`);
        }
      }finally{mvpArtSaving=false;button.disabled=false;button.textContent='应用并保存';}
    });
  }
  const current=mvpArtCurrentPlayer(),key=current&&MvpArt.heroKey(current.hero,current.role);
  if(!mvpArtSelected||!heroCatalog.some(h=>h.name===mvpArtSelected))mvpArtSelected=heroCatalog.some(h=>h.name===key)?key:heroCatalog[0].name;
  mvpArtDialog.querySelector('[name=hero]').innerHTML=heroCatalog.map(h=>`<option value="${esc(h.name)}" ${h.name===mvpArtSelected?'selected':''}>${esc(h.name)}</option>`).join('');
  mvpArtDialog.showModal();mvpArtFillFields();
}
function mountMvpArtControls(){
  const grid=document.querySelector('#postgame .grid');
  if(!grid||grid.querySelector('.mvp-art-launcher'))return;
  const card=document.createElement('article');card.className='card span-12 mvp-art-launcher';
  card.innerHTML='<div class="card-title"><h2>MVP 海报构图</h2><button type="button" class="primary">打开海报构图</button></div><p class="quality">调整英雄的位置、大小及海报／半身像。先预览，点击“应用并保存”后同步播出；每个英雄的设置会保留到下次使用。</p>';
  const mvp=[...grid.children].find(node=>node.querySelector('.card-title h2')?.textContent==='MVP推荐');
  if(mvp)mvp.after(card);else grid.append(card);
  card.querySelector('button').addEventListener('click',openMvpArtEditor);
  mvpArtRefreshPreview();
}
