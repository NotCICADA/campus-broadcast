// Private preview: receives draft values only, with no state connection or audio.
window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='mvp-art-preview')return;
  const {candidate,asset,config}=event.data;
  if(!candidate)return;
  document.querySelector('#preview').innerHTML=MvpArt.render(candidate,asset,config);
});
