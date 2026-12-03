const api = async (url, body = {}) => {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json();
  if (response.status === 404 && payload.error === '未找到接口') throw new Error('服务端版本过旧或端口不正确，请关闭旧服务并重新启动导播台');
  if (!response.ok) throw new Error(payload.error || '操作失败');
  return payload;
};

function connectBroadcast(onState, surface = 'control', onMessage) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  let retry;
  const connect = () => {
    const socket = new WebSocket(`${protocol}//${location.host}/ws?surface=${surface}`);
    socket.addEventListener('message', event => {
      const data = JSON.parse(event.data);
      if (data.type === 'state') onState(data.state, data.reason);
      else onMessage?.(data);
    });
    socket.addEventListener('close', () => { clearTimeout(retry); retry = setTimeout(connect, 1200); });
  };
  connect();
  fetch(`/api/state?surface=${surface}`).then(r => r.json()).then(({ state }) => onState(state, 'initial')).catch(() => {});
}

function clock(seconds = 0) { const m = Math.floor(seconds / 60); const s = seconds % 60; return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }
function remainingDraftTime(draft, now = Date.now()) { return draft.deadline == null ? draft.timer : Math.max(0, Math.ceil((draft.deadline - now) / 1000)); }
function esc(value = '') { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[char]); }
function initials(value = '') { return [...String(value)].slice(0, 2).join(''); }
