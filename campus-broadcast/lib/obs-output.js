const crypto = require('node:crypto');

const sha = value => crypto.createHash('sha256').update(value).digest('base64');
function validateAddress(value) {
  const url = new URL(value || 'ws://127.0.0.1:4455');
  if (url.protocol !== 'ws:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('首版只连接本机 OBS，请使用 ws://127.0.0.1:4455');
  }
  return url.href;
}

// OBS WebSocket v5; credentials stay in memory and are never exposed in status.
class ObsOutput {
  constructor({ WebSocketImpl = globalThis.WebSocket, timeout = 4000 } = {}) {
    this.WebSocketImpl = WebSocketImpl;
    this.timeout = timeout;
    this.pending = new Map();
    this.enabled = false;
    this.connected = false;
    this.busy = false;
    this.scenes = [];
    this.currentScene = '';
    this.error = '';
    this.config = { address: 'ws://127.0.0.1:4455', graphicsScene: '', gameScene: '', overlayInput: '' };
  }
  status() {
    return { ...this.config, connected: this.connected, enabled: this.enabled, busy: this.busy, scenes: this.scenes, currentScene: this.currentScene, error: this.error };
  }
  disconnect() {
    this.connected = false;
    this.enabled = false;
    this.currentScene = '';
    this.scenes = [];
    const socket = this.socket;
    this.socket = null;
    this.rejectPending('OBS 连接已关闭');
    this.abortConnect?.(Error('OBS 连接已关闭'));
    socket?.close();
  }
  rejectPending(message) {
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(Error(message)); }
    this.pending.clear();
  }
  async connect(input) {
    const address = validateAddress(input.address);
    this.disconnect();
    this.config = { address, graphicsScene: String(input.graphicsScene || '').trim(), gameScene: String(input.gameScene || '').trim(), overlayInput: String(input.overlayInput || '').trim() };
    this.error = '';
    const socket = this.socket = new this.WebSocketImpl(address);
    await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => fail('OBS 连接超时，请检查 WebSocket 服务及端口'), this.timeout);
      const finish = (error) => {
        if (settled) return;
        settled = true; clearTimeout(timer); this.abortConnect = null;
        error ? reject(error) : resolve();
      };
      this.abortConnect = error => finish(error);
      const fail = message => {
        if (this.socket !== socket) return;
        this.error = message; this.connected = false; this.currentScene = '';
        // Keep enabled on unexpected disconnect: scene requests must fail closed.
        this.rejectPending(message); finish(Error(message)); socket.close();
      };
      socket.addEventListener('error', () => fail('无法连接 OBS，请确认 OBS 已打开并启用 WebSocket 服务'));
      socket.addEventListener('close', event => fail(event.code === 4009 ? 'OBS 密码错误，请重新连接' : 'OBS 连接断开，请重新连接；未自动切换画面'));
      socket.addEventListener('message', event => {
        if (this.socket !== socket) return;
        try {
          const { op, d } = JSON.parse(event.data);
          if (op === 0) {
            const identify = { rpcVersion: 1, eventSubscriptions: 4 };
            if (d.authentication) identify.authentication = sha(sha(String(input.password || '') + d.authentication.salt) + d.authentication.challenge);
            socket.send(JSON.stringify({ op: 1, d: identify }));
          } else if (op === 2) { this.connected = true; finish(); }
          else if (op === 5 && d.eventType === 'CurrentProgramSceneChanged') this.currentScene = d.eventData.sceneName;
          else if (op === 7) {
            const request = this.pending.get(d.requestId);
            if (!request) return;
            this.pending.delete(d.requestId); clearTimeout(request.timer);
            d.requestStatus.result ? request.resolve(d.responseData || {}) : request.reject(Error(`OBS 拒绝 ${request.type}（${d.requestStatus.code}）`));
          }
        } catch { fail('OBS 返回了无法解析的消息'); }
      });
    });
    await this.refresh();
    return this.status();
  }
  request(type, data = {}) {
    if (!this.connected) return Promise.reject(Error('OBS 未连接，未切换画面。请重新连接或明确关闭联动使用手动模式'));
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(Error(`OBS ${type} 超时；请核对实际播出画面`)); }, this.timeout);
      this.pending.set(id, { type, resolve, reject, timer });
      try { this.socket.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } })); }
      catch (error) { clearTimeout(timer); this.pending.delete(id); reject(error); }
    });
  }
  async refresh() {
    const list = await this.request('GetSceneList');
    this.scenes = (list.scenes || []).map(scene => scene.sceneName);
    this.currentScene = list.currentProgramSceneName || '';
    return this.status();
  }
  async validateMapping(config = this.config) {
    await this.refresh();
    if (!config.graphicsScene || !config.gameScene || config.graphicsScene === config.gameScene) throw Error('请选择两个不同的 OBS 场景：图文播出、游戏画面');
    for (const name of [config.graphicsScene, config.gameScene]) if (!this.scenes.includes(name)) throw Error(`OBS 找不到场景：${name}`);
    if (!config.overlayInput) throw Error('请填写图文场景中的浏览器源名称');
    const { inputSettings, inputKind } = await this.request('GetInputSettings', { inputName: config.overlayInput });
    if (inputKind !== 'browser_source') throw Error('图文来源必须是 OBS 浏览器源');
    let url;
    try { url = new URL(inputSettings.url); } catch { throw Error('图文浏览器源 URL 无效'); }
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.pathname !== '/overlay.html' || url.searchParams.get('output') !== 'obs') throw Error('图文浏览器源地址须为本机导播台的 /overlay.html?output=obs');
    if (inputSettings.shutdown || inputSettings.restart_when_active) throw Error('请关闭浏览器源的“不可见时关闭”和“场景激活时刷新”，以便后台预备图文');
    const items = await this.request('GetSceneItemList', { sceneName: config.graphicsScene });
    if (!(items.sceneItems || []).some(item => item.sourceName === config.overlayInput && item.sceneItemEnabled)) throw Error('图文浏览器源必须直接放在图文场景中并保持可见');
    const game = await this.request('GetSceneItemList', { sceneName: config.gameScene });
    if (!(game.sceneItems || []).some(item => item.sceneItemEnabled)) throw Error('游戏场景没有可见来源，请先添加游戏捕获/窗口捕获/采集卡');
    if ((game.sceneItems || []).some(item => item.sourceName === config.overlayInput && item.sceneItemEnabled)) throw Error('游戏场景中不能显示全屏图文浏览器源');
    return url;
  }
  async configure(input) {
    if (!input.enabled) { this.enabled = false; this.error = ''; return; }
    const candidate = { ...this.config, graphicsScene: String(input.graphicsScene || '').trim(), gameScene: String(input.gameScene || '').trim(), overlayInput: String(input.overlayInput || '').trim() };
    const url = await this.validateMapping(candidate);
    // A browser source opened before the local service may be stuck on a CEF
    // network-error page. Explicitly enabling linkage reloads only our source.
    url.searchParams.set('obs_reload', crypto.randomUUID());
    await this.request('SetInputSettings', { inputName: candidate.overlayInput, inputSettings: { url: url.href }, overlay: true });
    this.config = candidate; this.enabled = true; this.error = '';
  }
  async switchTo(sceneName) {
    try {
      await this.request('SetCurrentProgramScene', { sceneName });
      const deadline = Date.now() + this.timeout;
      do {
        const actual = await this.request('GetCurrentProgramScene');
        this.currentScene = actual.currentProgramSceneName;
        if (this.currentScene === sceneName) break;
        await new Promise(resolve => setTimeout(resolve, 80));
      } while (Date.now() < deadline);
      if (this.currentScene !== sceneName) throw Error('OBS 实际播出场景与请求不一致，请核对 OBS');
      this.error = '';
    } catch (error) { this.error = error.message; throw error; }
  }
}

module.exports = { ObsOutput, validateAddress, sha };
