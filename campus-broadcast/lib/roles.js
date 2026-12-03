const ROLES = ['对抗路', '打野', '中路', '发育路', '游走'];
function alignRoles(imported, teams) {
  const notices = [];
  for (const side of ['blue', 'red']) {
    const roster = teams[side].roster || teams[side].players;
    for (const p of imported.players.filter(p=>p.team===side)) {
      const matches = roster.filter(r=>r.name.trim()===p.name.trim());
      p.excelRole = p.role;
      if (matches.length === 1 && ROLES.includes(matches[0].role)) {
        p.role = matches[0].role; p.roleSource = 'roster';
      } else {
        p.role = '待确认'; p.roleSource = 'unmatched';
        notices.push(`${teams[side].name}：${p.name} 未匹配赛前名单，请手动指定分路`);
      }
    }
    const rows = imported.players.filter(p=>p.team===side);
    for (const role of ROLES) {
      const duplicates = rows.filter(p=>p.role===role);
      if (duplicates.length>1) {
        duplicates.forEach(p=>{p.role='待确认';p.roleSource='unmatched';});
        notices.push(`${teams[side].name}：${role} 重复，请复核名单`);
      }
    }
  }
  return notices;
}
function swapRole(players, playerId, role) {
  if (!ROLES.includes(role)) throw Error('请选择有效分路');
  const selected = players.find(p=>p.id===playerId);
  if (!selected) throw Error('未找到选手');
  const other = players.find(p=>p.team===selected.team && p.role===role && p.id!==selected.id);
  if (other) { other.role=selected.role; other.roleSource='manual'; }
  selected.role=role; selected.roleSource='manual';
  return { selected, other };
}
module.exports = { ROLES, alignRoles, swapRole };
