/* Shared pure tournament model: no relation to the current match's blue/red teams. */
(function(root,factory){const model=factory();if(typeof module==='object'&&module.exports)module.exports=model;else root.FormatModel=model;})(typeof globalThis==='object'?globalThis:this,function(){
  const views=['overview','round1','round2','playoffs','final'];
  const matchNames={semi1:'胜者组首轮 · 上半区',semi2:'胜者组首轮 · 下半区',upper:'胜者组决赛',lower1:'败者组首轮',lower2:'败者组决赛',final:'总决赛'};
  const text=value=>typeof value==='string'?value.trim():'';
  const groups=count=>Array.from({length:count},(_,i)=>({name:`小组 ${'ABC'[i]}`,teams:['','',''],qualified:['','']}));
  function bracket(f){
    const w=f.playoffs.winners, slots=f.playoffs.teams;
    const matches={};
    function add(key,teams){const ready=teams.every(Boolean)&&teams[0]!==teams[1];const winner=ready&&teams.includes(w[key])?w[key]:'';matches[key]={teams,winner,loser:winner?teams.find(t=>t!==winner):'',ready};}
    add('semi1',slots.slice(0,2));add('semi2',slots.slice(2,4));
    add('upper',[matches.semi1.winner,matches.semi2.winner]);
    add('lower1',[matches.semi1.loser,matches.semi2.loser]);
    add('lower2',[matches.upper.loser,matches.lower1.winner]);
    add('final',[matches.upper.winner,matches.lower2.winner]);
    return matches;
  }
  function qualifiers(f,stage){return f[stage].flatMap(g=>g.qualified).filter(Boolean);}
  function normalize(input={}){
    if(!input||typeof input!=='object')input={};
    const pool=[...new Set((Array.isArray(input.pool)?input.pool:[]).map(text).filter(n=>n&&n.length<=40))].slice(0,64);
    const f={view:views.includes(input.view)?input.view:'overview',pool,round1:groups(3),round2:groups(2),playoffs:{teams:['','','',''],winners:{}}};
    for(const stage of ['round1','round2']){
      const eligible=stage==='round1'?pool:qualifiers(f,'round1'),seen=new Set();
      f[stage].forEach((g,i)=>{
        const src=input[stage]?.[i]||{};g.name=text(src.name).slice(0,18)||g.name;
        g.teams=g.teams.map((_,j)=>{const t=text(src.teams?.[j]);if(!eligible.includes(t)||seen.has(t))return '';seen.add(t);return t;});
        const used=new Set();g.qualified=g.qualified.map((_,j)=>{const t=text(src.qualified?.[j]);if(!t||!g.teams.includes(t)||used.has(t))return '';used.add(t);return t;});
      });
    }
    const eligible=qualifiers(f,'round2'),seen=new Set();
    f.playoffs.teams=f.playoffs.teams.map((_,i)=>{const t=text(input.playoffs?.teams?.[i]);if(!eligible.includes(t)||seen.has(t))return '';seen.add(t);return t;});
    // A changed upstream pairing invalidates its result, even if its old winner remains.
    for(const key of Object.keys(matchNames)){
      const candidate=text(input.playoffs?.winners?.[key]);const m=bracket(f)[key];
      if(m.ready&&m.teams.includes(candidate))f.playoffs.winners[key]=candidate;
    }
    return f;
  }
  function update(input,body){
    let f=normalize(input);const before=bracket(f);
    if(body.action==='import'){
      if(!Array.isArray(body.names)||!body.names.length)throw Error('Excel 中没有队伍名称');
      const names=body.names.map(text);if(names.some(n=>!n||n.length>40))throw Error('队伍名称需为 1～40 个字符');
      const pool=[...new Set([...f.pool,...names])];if(pool.length>64)throw Error('队名池最多保存 64 支队伍');f.pool=pool;
    }else if(body.action==='rename-group'){
      if(!['round1','round2'].includes(body.stage)||!Number.isInteger(body.group)||!f[body.stage][body.group])throw Error('无效的小组');
      const name=text(body.name);if(!name||name.length>18)throw Error('小组名需为 1～18 个字符');
      if(f[body.stage].some((g,i)=>i!==body.group&&g.name===name))throw Error('同一轮的小组名称不能重复');f[body.stage][body.group].name=name;
    }else if(body.action==='assign'){
      if(!['round1','round2','playoffs'].includes(body.stage))throw Error('无效的分组阶段');
      const target=body.stage==='playoffs'?f.playoffs:f[body.stage]?.[body.group];
      if(!target||!Number.isInteger(body.slot)||body.slot<0||body.slot>=target.teams.length)throw Error('无效的队伍席位');
      const team=text(body.team),eligible=body.stage==='round1'?f.pool:qualifiers(f,body.stage==='round2'?'round1':'round2');
      if(team&&!eligible.includes(team))throw Error('请选择本轮可参赛的队伍（后续阶段须先确认上轮晋级）');
      const old=target.teams[body.slot];const all=body.stage==='playoffs'?[f.playoffs]:f[body.stage];
      // Selecting an occupied team swaps seats rather than creating a duplicate.
      if(team)for(const g of all)g.teams=g.teams.map(t=>t===team?old:t);
      target.teams[body.slot]=team;
    }else if(body.action==='qualify'){
      if(!['round1','round2'].includes(body.stage))throw Error('无效的晋级阶段');
      const g=f[body.stage]?.[body.group],team=text(body.team);
      if(!g||![0,1].includes(body.rank)||!team||!g.teams.includes(team))throw Error('只能从本组选择晋级队伍');
      if(g.qualified[body.rank]===team)g.qualified[body.rank]='';
      else {g.qualified=g.qualified.map(t=>t===team?'':t);g.qualified[body.rank]=team;}
    }else if(body.action==='winner'){
      const m=before[body.match],team=text(body.team);if(!m)throw Error('无效的对阵');
      if(team&&(!m.ready||!m.teams.includes(team)))throw Error('请先确定该场双方队伍，再选择胜者');
      f.playoffs.winners[body.match]=team;
    }else throw Error('无效的赛制编辑操作');
    f=normalize(f);
    // Traverse dependencies in match order so invalidation propagates fully.
    for(const key of Object.keys(matchNames)){
      if(JSON.stringify(before[key].teams)!==JSON.stringify(bracket(f)[key].teams))delete f.playoffs.winners[key];
    }
    return normalize(f);
  }
  function parseTeamCells(cells){
    const headers=[...cells].filter(([,v])=>text(v)==='队伍名称');
    if(headers.length!==1)throw Error('请使用赛制队名模板：第一张表仅保留一列“队伍名称”表头');
    const [ref]=headers[0],col=ref.replace(/\d/g,''),start=Number(ref.match(/\d+/)[0]);
    const names=[...cells].filter(([r,v])=>r.replace(/\d/g,'')===col&&Number(r.match(/\d+/)[0])>start&&text(v)).sort((a,b)=>Number(a[0].match(/\d+/)[0])-Number(b[0].match(/\d+/)[0])).map(([,v])=>text(v));
    if(!names.length)throw Error('“队伍名称”列下方为空');if(names.some(n=>n.length>40))throw Error('队伍名称不能超过 40 个字符');
    return [...new Set(names)];
  }
  return {views,matchNames,normalize,bracket,qualifiers,update,parseTeamCells};
});
