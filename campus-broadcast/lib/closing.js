const text=(v,n=80)=>String(v??'').trim().slice(0,n);
const developerTitle='导播系统开发';
const developerName='知了非蝉';
function normalize(input={}) {
  const groups=Array.isArray(input.groups)?input.groups:['主办与组织','裁判团队','赛事解说','赛事导播','支持单位','特别鸣谢'].map(title=>({title,names:[]}));
  const editableGroups=groups.slice(0,20).flatMap(g=>{
    const title=text(g.title,40);
    const names=(Array.isArray(g.names)?g.names:[]).map(n=>text(n)).filter(Boolean).slice(0,50);
    if(title!==developerTitle)return [{title,names}];
    // Older files used an editable developer group. Keep any additional contributors.
    const contributors=names.filter(name=>name!==developerName);
    return contributors.length?[{title:'导播系统开发协作',names:contributors}]:[];
  });
  const bounded=(v, fallback,min,max)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):fallback;
  return {groups:editableGroups,developerCredit:{title:developerTitle,names:[developerName]},seconds:bounded(input.seconds,60,20,300),showFormat:input.showFormat!==false,formatSeconds:bounded(input.formatSeconds,10,4,60)};
}
function session(state,id){
  const config=normalize(state.closing);
  config.groups=config.groups.filter(g=>g.title&&g.names.length);
  config.groups.push(config.developerCredit);
  // Keep long lists readable; this is a per-match snapshot, never a championship inference.
  config.seconds=Math.max(config.seconds,config.groups.reduce((sum,g)=>sum+g.names.length*1.5+3,0));
  return {...config,id,mode:'roll',meta:structuredClone(state.meta),teams:Object.fromEntries(['blue','red'].map(side=>[side,{name:state.teams[side].name,score:state.teams[side].score}])),tournamentFormat:structuredClone(state.tournamentFormat)};
}
module.exports={normalize,session};
