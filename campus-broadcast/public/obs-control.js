// Kept outside the frequently rebuilt control markup so typing is not interrupted.
let outputStatus = null, outputPanel = null, outputPolling = false, outputPreviewOn = false;
function outputLinked() { return !!outputStatus?.enabled; }
function mountOutputControls() {
  if (!outputPanel) {
    outputPanel = document.createElement('article');
    outputPanel.className = 'card span-12';
    outputPanel.innerHTML = `<div class="card-title"><h2>OBS 实际输出联动</h2><strong id="output-status" role="status">正在读取状态</strong></div>
      <p class="quality">只负责切换 OBS，不自动开播。直播姬须固定接收 OBS 输出；此处的预览是 OBS 输出，不是直播间回看。</p>
      <form id="output-connect" class="input-row" style="margin-top:16px"><label>本机 WebSocket 地址<input name="address" value="ws://127.0.0.1:4455" required></label><label>WebSocket 密码（仅本次连接使用）<input name="password" type="password" autocomplete="off"></label><button class="primary">连接 OBS</button></form>
      <form id="output-mapping" class="input-row" style="margin-top:16px"><label>图文播出场景<select name="graphicsScene"><option value="">连接后选择</option></select></label><label>游戏画面场景<select name="gameScene"><option value="">连接后选择</option></select></label><label>图文浏览器源名称<input name="overlayInput" placeholder="例如：校赛-图文源"></label><button class="primary">检查配置并启用联动</button></form>
      <div class="button-row"><button type="button" data-output="refresh">刷新场景列表</button><button type="button" data-output="manual">关闭联动（恢复手动模式）</button><button type="button" data-output="disconnect">断开 OBS</button><button type="button" data-output="preview">显示实际输出预览</button><a style="color:#8bd3ff" href="/obs-setup.html" target="_blank" rel="noopener">查看接线与配置步骤</a></div>
      <p id="output-error" style="color:#ffbd66;white-space:pre-wrap" role="alert"></p><img id="output-preview" hidden alt="OBS 当前 Program 输出预览" style="width:min(100%,640px);aspect-ratio:16/9;object-fit:contain;background:#111">
      <p class="quality">服务重启后需要重新连接、启用。意外断线不会偷偷退回手动模式；将阻止切换并提示处理。</p>`;
    outputPanel.querySelector('#output-connect').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget, data = Object.fromEntries(new FormData(form));
      form.elements.password.value = '';
      await outputAction('/api/output/connect', data);
    });
    outputPanel.querySelector('#output-mapping').addEventListener('submit', async event => {
      event.preventDefault(); await outputAction('/api/output/config', { ...Object.fromEntries(new FormData(event.currentTarget)), enabled: true });
    });
    outputPanel.querySelectorAll('[data-output]').forEach(button => button.addEventListener('click', async () => {
      const action = button.dataset.output;
      if (action === 'preview') { outputPreviewOn = !outputPreviewOn; button.textContent = outputPreviewOn ? '隐藏实际输出预览' : '显示实际输出预览'; if (!outputPreviewOn) outputPanel.querySelector('#output-preview').hidden = true; await pollOutput(); return; }
      await outputAction(action === 'manual' ? '/api/output/config' : `/api/output/${action}`, action === 'manual' ? { enabled: false } : {});
    }));
  }
  document.querySelector('#production .grid')?.append(outputPanel);
  updateOutputStatus();
}
function updateOutputStatus() {
  if (!outputPanel || !outputStatus) return;
  const s = outputStatus;
  outputPanel.querySelector('#output-status').textContent = `${s.enabled ? '联动已启用' : '手动模式'} · ${s.connected ? 'OBS 已连接' : 'OBS 未连接'}${s.busy ? ' · 正在切换' : ''}${s.currentScene ? ` · OBS 当前：${s.currentScene}` : ''}`;
  const message = s.error || (s.enabled && !s.connected ? 'OBS 连接已中断，切换已阻止。请重新连接，或明确关闭联动后手动操作。' : '');
  outputPanel.querySelector('#output-error').textContent = message;
  const mapping = outputPanel.querySelector('#output-mapping');
  for (const key of ['graphicsScene', 'gameScene']) {
    const select = mapping.elements[key], selected = select.value || s[key];
    const signature = JSON.stringify(s.scenes);
    if (select.dataset.signature !== signature) {
      select.innerHTML = '<option value="">请选择 OBS 场景</option>' + s.scenes.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
      select.value = selected; select.dataset.signature = signature;
    }
  }
  if (!mapping.elements.overlayInput.value && s.overlayInput) mapping.elements.overlayInput.value = s.overlayInput;
  const note = document.querySelector('#production .card-title small');
  if (note) note.textContent = s.enabled ? '已联动 OBS，点击场景将控制实际输出' : '手动模式：只改变图文层，需自行切换直播软件';
  const game = document.querySelector('[data-scene="game"]');
  if (game) game.disabled = !s.enabled || !s.connected || s.busy;
  if (typeof updateBroadcastReminder === 'function') updateBroadcastReminder();
}
async function outputAction(url, body = {}) {
  try { outputStatus = (await api(url, body)).output; updateOutputStatus(); }
  catch (error) { outputPanel.querySelector('#output-error').textContent = error.message; toast(error.message, true); }
}
async function pollOutput() {
  if (outputPolling) return;
  outputPolling = true;
  try {
    const response = await fetch('/api/output/status', { cache: 'no-store' });
    if (!response.ok) throw Error('当前服务不支持 OBS 联动，请重启导播台服务');
    outputStatus = (await response.json()).output; updateOutputStatus();
    if (outputPreviewOn && outputStatus.connected && activeView === 'production') {
      const response = await fetch('/api/output/preview', { cache: 'no-store' });
      const data = await response.json(), img = outputPanel.querySelector('#output-preview');
      if (!response.ok) throw Error(data.error);
      img.src = data.image; img.hidden = false;
    } else if (outputPanel && !outputStatus.connected) outputPanel.querySelector('#output-preview').hidden = true;
  } catch (error) {
    if (outputPanel) { outputPanel.querySelector('#output-error').textContent = error.message; outputPanel.querySelector('#output-status').textContent = '状态无法读取，请勿假定切换成功'; }
  } finally { outputPolling = false; }
}
setInterval(pollOutput, 2000);
setTimeout(pollOutput, 0);
