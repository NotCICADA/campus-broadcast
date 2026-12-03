// Only the dedicated OBS browser source participates in hidden-page preparation.
if (new URLSearchParams(location.search).get('output') === 'obs') {
  let ticket = null, checking = false;
  setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      const response = await fetch('/api/output/prepare', { cache: 'no-store' });
      if (!response.ok) return;
      const { preparation } = await response.json();
      if (!preparation || preparation.id === ticket) return;
      ticket = preparation.id;
      acceptOverlayState(preparation.state, 'output-prepare');
      await prepareSceneImages();
      // CEF may suspend animation frames while this source is off-air. Image
      // decoding and DOM preparation must not wait forever for a visible frame.
      await Promise.race([
        new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        new Promise(resolve => setTimeout(resolve, 150))
      ]);
      if (root.dataset.phase === preparation.state.phase) await api('/api/output/ready', { id: ticket });
    } catch (error) { console.warn('OBS 页面预备失败', error); ticket = null; }
    finally { checking = false; }
  }, 250);
}
