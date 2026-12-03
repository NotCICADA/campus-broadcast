(function(root,factory){const model=factory();if(typeof module==='object'&&module.exports)module.exports=model;else root.BpStats=model;})(globalThis,function(){
  const key=value=>String(value??'').normalize('NFKC').trim();
  function normalize(value){return {records:Array.isArray(value?.records)?value.records:[],display:Array.isArray(value?.display)?value.display:[],fileName:value?.fileName||'',importedAt:value?.importedAt||null,restoreOnBan:value?.restoreOnBan!==false};}
  function lookup(data,team,side,choice){
    const heroes=(choice.heroes||[]).map(key).sort();
    return data.records.find(row=>row.team===key(team)&&row.mode===choice.mode&&(row.mode!=='side'||row.side===side)&&JSON.stringify(row.heroes)===JSON.stringify(heroes));
  }
  function active(data,team,now=Date.now()){return data.display.find(row=>row.team===key(team)&&(!row.expiresAt||row.expiresAt>now));}
  const percent=value=>value===null||value===undefined?'暂无记录':`${Math.round(value*1000)/10}%`;
  function describe(data,team,side,choice){
    const record=lookup(data,team,side,choice);
    const games=record?.games??null;
    return {
      label:choice.mode==='side'?(side==='blue'?'蓝方胜率':'红方胜率'):choice.mode==='hero'?'英雄胜率':'组合胜率',
      value:percent(record?.rate),
      note:record?`${record.scope||'赛事统计'}${games===null?'':` · ${games}局`}`:'未导入对应记录',
      heroes:choice.heroes||[],
      games
    };
  }
  return {key,normalize,lookup,active,percent,describe};
});
