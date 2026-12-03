const path=require('node:path');
const Model=require('../public/bp-stats-model');
const text=Model.key;
const xmlText=s=>String(s||'').replace(/<[^>]*>/g,'').replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1],xmlText(m[2])]));
function sheets(files){
  const strings=[...(files.get('xl/sharedStrings.xml')?.toString()||'').matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>xmlText(m[1]));
  const relations=new Map([...(files.get('xl/_rels/workbook.xml.rels')?.toString()||'').matchAll(/<(?:\w+:)?Relationship\b([^>]+)\/?\s*>/g)].map(m=>{const a=attrs(m[1]);return [a.Id,a.TargetMode==='External'?'':a.Target];}));
  const result=new Map();
  for(const m of (files.get('xl/workbook.xml')?.toString()||'').matchAll(/<(?:\w+:)?sheet\b([^>]+)\/?\s*>/g)){
    const a=attrs(m[1]),target=relations.get(a['r:id']);if(!target)continue;
    const file=target.startsWith('/')?target.slice(1):path.posix.normalize('xl/'+target);
    const rows=new Map();
    for(const cell of (files.get(file)?.toString()||'').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){
      const ca=attrs(cell[1]),ref=/^([A-Z]+)(\d+)$/.exec(ca.r||'');if(!ref)continue;
      let col=0;for(const c of ref[1])col=col*26+c.charCodeAt(0)-64;
      const content=cell[2]||'',raw=/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(content)?.[1]||'';
      if(/<(?:\w+:)?f\b/.test(content)&&!raw)throw Error(`${a.name} ${ca.r}：公式没有保存计算结果，请在 Excel 中重新计算并保存`);
      const value=ca.t==='s'?strings[Number(raw)]||'':ca.t==='inlineStr'?xmlText(/<(?:\w+:)?is\b[^>]*>([\s\S]*?)<\/(?:\w+:)?is>/.exec(content)?.[1]):xmlText(raw);
      if(!rows.has(+ref[2]))rows.set(+ref[2],[]);rows.get(+ref[2])[col-1]=value;
    }
    result.set(a.name,rows);
  }
  return result;
}
function rate(value,where){
  const s=text(value);if(!s)return null;
  if(!/^\d+(?:\.\d+)?%?$/.test(s))throw Error(`${where}：胜率请填写 38% 或 Excel 百分比单元格`);
  let n=parseFloat(s);if(s.endsWith('%'))n/=100;
  if(n<0||n>1)throw Error(`${where}：胜率须为 0%–100%，请勿把 38% 写成数字 38`);
  return n;
}
function count(value,where){const s=text(value);if(!s)return null;if(!/^\d+$/.test(s)||!Number.isSafeInteger(+s))throw Error(`${where}：局数须为空或非负整数`);return +s;}
function parse(files,catalog){
  const tabs=sheets(files),records=[],seen=new Set(),heroes=new Map(catalog.map(h=>[text(h.name),h.name]));
  const specs=[['队伍胜率','side',['队伍名称','蓝方胜率','红方胜率']],['英雄胜率','hero',['队伍名称','英雄名称','胜率']],['组合胜率','combo',['队伍名称','英雄1','英雄2','胜率']]];
  for(const [name,mode,required] of specs){
    const rows=tabs.get(name);if(!rows)throw Error(`缺少工作表“${name}”，请使用胜率模板`);
    const header=[...rows].find(([,r])=>required.every(h=>r.map(text).includes(h)));if(!header)throw Error(`“${name}”缺少表头：${required.join('、')}`);
    const headers=header[1].map(text);if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)throw Error(`${name}：存在重复表头`);
    for(const [rowIndex,row] of rows){
      if(rowIndex<=header[0]||!headers.some((h,i)=>h&&text(row[i])))continue;
      const get=h=>row[headers.indexOf(h)]??'',where=`${name} 第${rowIndex}行`,team=text(get('队伍名称'));
      if(!team||team.length>80)throw Error(`${where}：请填写有效队伍名称`);
      const chosen=mode==='side'?[]:(mode==='hero'?[get('英雄名称')]:[get('英雄1'),get('英雄2')]).map(v=>{const hero=heroes.get(text(v));if(!hero)throw Error(`${where}：英雄“${text(v)}”不在素材库中（元流之子请注明职业）`);return text(hero);}).sort();
      if(mode==='combo'&&chosen[0]===chosen[1])throw Error(`${where}：组合须为两个不同英雄`);
      for(const side of mode==='side'?['blue','red']:['']){
        const prefix=side==='blue'?'蓝方':side==='red'?'红方':'';
        const r=rate(get(prefix+'胜率'),where),games=count(get(prefix?prefix+'局数':'使用局数'),where);
        if(games===0&&r!==null)throw Error(`${where}：0局时胜率应留空`);
        const record={team,mode,side,heroes:chosen,rate:r,games,scope:text(get('统计范围')).slice(0,30)||'赛事统计'};
        const identity=JSON.stringify([team,mode,side,chosen]);if(seen.has(identity))throw Error(`${where}：同队伍的统计重复，请合并后导入`);seen.add(identity);records.push(record);
      }
    }
  }
  if(!records.length)throw Error('工作簿没有统计数据');if(records.length>5000)throw Error('统计记录不能超过5000条');
  return records;
}
function display(data,teams,body,now=Date.now()){
  const next=Model.normalize(data);
  if(body.restoreAll){next.display=[];if(typeof body.restoreOnBan==='boolean')next.restoreOnBan=body.restoreOnBan;return next;}
  if(!['blue','red','both'].includes(body.side))throw Error('请选择蓝方、红方或双方');
  if(!['ban','side','hero','combo'].includes(body.mode))throw Error('请选择有效的统计类型');
  if(body.mode!=='ban'&&text(teams.blue.name)===text(teams.red.name))throw Error('两队队名相同，请先设置不同队名再播出统计');
  if(body.side==='both'&&!['ban','side'].includes(body.mode))throw Error('双方快捷展示仅支持阵营胜率');
  const seconds=Number(body.seconds??10);if(![0,10,15,30].includes(seconds))throw Error('展示时长请选择10、15、30秒或持续');
  const chosen=Array.isArray(body.heroes)?body.heroes.map(text).sort():[];
  const needed=body.mode==='hero'?1:body.mode==='combo'?2:0;if(chosen.length!==needed)throw Error('请选择对应英雄或组合');
  if(typeof body.restoreOnBan==='boolean')next.restoreOnBan=body.restoreOnBan;
  for(const side of body.side==='both'?['blue','red']:[body.side]){
    const team=text(teams[side].name),choice={team,mode:body.mode,heroes:chosen,expiresAt:seconds?now+seconds*1000:null};
    if(body.expectedTeam && text(body.expectedTeam)!==team)throw Error('队伍已交换，请重新选择统计卡后播出');
    if(needed&&!Model.lookup(next,team,side,choice))throw Error('未导入该队的英雄或组合记录');
    next.display=next.display.filter(c=>c.team!==team);if(body.mode!=='ban')next.display.push(choice);
  }
  return next;
}
module.exports={parse,sheets,rate,count,display};
