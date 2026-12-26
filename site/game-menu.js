// Optional minimal shell for the studio and the F2 shortcut.
(() => {
  const container=document.createElement("div");
  container.innerHTML='<dialog id="dfMenu"><button id="dfContinue">继续游戏</button><button id="dfReturn">离开房间</button></dialog>';
  document.body.append(container);
  const byId=id=>document.getElementById(id);
  const menu=byId("dfMenu");
  const resume=()=>menu.close();
  byId("dfContinue").onclick=resume;
  byId("dfReturn").onclick=()=>location.reload();
  function keydown(e) {
    const studio=window.__roomStudio;
    if(studio?.panel.open) {
      e.stopImmediatePropagation();
      if(!e.isComposing && e.keyCode!==229)studio.keydown(e);
      return;
    }
    if(!window.__campusDream||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
    if(e.code==="F2" && studio?.available()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if(!e.repeat)studio.show();
    } else if(e.key==="Escape" && document.body.classList.contains("walking")) {
      e.preventDefault();
      if(!e.repeat)menu.open ? resume() : menu.showModal();
    }
  }
  window.__gameMenu={prepareStudio(){window.__campusDesktop?.release();},resume,keydown};
  window.addEventListener("keydown",keydown);
})();
