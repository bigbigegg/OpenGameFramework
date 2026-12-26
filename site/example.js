// A small reference host. All buildings use generated meshes, never original GLB assets.
const $=id=>document.getElementById(id);
const lobby=$("lobby"), login=$("password"), room=$("room"), notice=$("notice");
window.__campusDreamLobby=()=>location.reload();
room.oninput=()=>$("enter").textContent=room.value?"加入梦境":"创建梦境";
$("logout").onclick=async()=>{
  await fetch("/api/admin/logout",{method:"POST"});
  location.reload();
};
function loggedIn(){
  login.value="";
  login.required=false;
  $("credentials").hidden=true;
}
try {
  const response=await fetch("/api/admin/status");
  if((await response.json()).loggedIn)loggedIn();
  $("enter").disabled=false;
} catch {
  notice.textContent="请先启动参考服务器，再刷新页面。";
}
let live;
lobby.onsubmit=async e=>{
  e.preventDefault();
  $("enter").disabled=true;
  try {
    if(login.required) {
      const reply=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({username:"admin",password:login.value})});
      login.value="";
      if(!reply.ok)throw Error("请检查管理员密码或稍后重试");
      loggedIn();
    }
    if(!live) {
      notice.textContent="正在准备创作台…";
      const THREE=await import("/vendor/three.module.js");
      await window.OpenGameFramework.load();
      live=connect(THREE);
      if(live.readyState===0)await new Promise((resolve,reject)=>{
        live.onopen=resolve;
        live.onerror=()=>reject(Error("连接失败，请刷新页面"));
      });
    }
    if(!live.send(JSON.stringify(room.value ? ["room_join",Number(room.value)] :
        ["room_create","","dream",$("share").checked])))throw Error("连接已断开，请刷新页面");
  } catch(err) {
    notice.textContent=err.message;
    $("enter").disabled=false;
  }
};

function connect(T) {
  const live=window.__campusNet.connect("live");
  const scene=new T.Scene(), map=new T.Group(), player=new T.Group();
  const camera=new T.PerspectiveCamera(65,1,.04,1400);
  const renderer=new T.WebGLRenderer({antialias:true});
  $("stage").append(renderer.domElement);
  const resize=()=>{
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize",resize);
  const sky=new T.HemisphereLight(0xfffafa,0xc4deef,1.7), sun=new T.DirectionalLight(0xffde95,2);
  sun.position.set(30,70,-42);
  scene.add(map,player,sky,sun);
  scene.background=new T.Color(0xb3dcff);
  scene.fog=new T.FogExp2(0xb3dcff,.005);
  $("night").onclick=()=>{
    const night=document.body.classList.toggle("night");
    scene.background.set(night?0x172743:0xb3dcff);
    scene.fog.color.copy(scene.background);
    sky.intensity=night ? .45 : 1.7;
    sun.intensity=night ? .25 : 2;
  };
  const mesh=(geometry,color)=>new T.Mesh(geometry,new T.MeshStandardMaterial({color}));
  const ground=mesh(new T.PlaneGeometry(1400,1400),0x779f85);
  ground.rotation.x=-Math.PI/2;
  ground.name="草地";
  map.add(ground);
  const grid=new T.GridHelper(1000,200,0x69967f,0x69967f);
  grid.position.y=.02;
  scene.add(grid);
  for(const {roots,size,pivot,yaw} of Object.values(window.__dreamBuildings)) {
    const group=new T.Group();
    group.userData.name=roots[0];
    group.position.fromArray(pivot);
    group.rotation.y=yaw;
    map.add(group);
    for(const label of roots.slice(1)){
      const annex=new T.Group();
      annex.userData.name=label;
      map.add(annex);
    }
    const [w,h,d]=size;
    const body=mesh(new T.BoxGeometry(w,h,d),0xd9d8cb);
    group.add(body);
    for(let i=2;i<h;i+=3.6){
      const band=mesh(new T.BoxGeometry(w+.08,1.2,d+.08),0x55778a);
      band.position.y=i-h/2;
      group.add(band);
    }
  }
  map.updateMatrixWorld(true);
  // A sparse floor and beacons let the original quest rules run without the campus GLB.
  const markers=new T.Group(), beacon=new T.CylinderGeometry(.35,.4,1.6,10,1,true);
  const tint=new T.MeshBasicMaterial({color:0x7fffe1,transparent:true,opacity:.65,side:T.DoubleSide});
  const level=mesh(new T.PlaneGeometry(1,1),0x7d949d);
  level.rotation.order="YXZ";
  level.rotation.x=-Math.PI/2;
  level.visible=false;
  scene.add(markers,level);
  let floorPlan=null, previousTargets;
  function targets(state) {
    const entries=state.entries||[];
    const key=JSON.stringify([entries,state.building,state.floor]);
    if(key===previousTargets)return;
    previousTargets=key;
    markers.clear();
    for(const [x,y,z] of entries) {
      const marker=new T.Mesh(beacon,tint);
      marker.position.set(x,y+.8,z);
      markers.add(marker);
    }
    const block=window.__dreamBuildings[state.building];
    const y=entries[0]?.[1];
    if(block && Number.isFinite(y)) {
      floorPlan=block;
      level.position.set(block.pivot[0],y-.01,block.pivot[2]);
      level.scale.set(block.size[0]+3,block.size[2]+3,1);
      level.rotation.y=block.yaw;
      level.updateMatrix();
      level.visible=true;
    } else if(!state.questStatus || state.buildingFlights?.some(f=>window.__dreamBuildings[f.building]===floorPlan)){
      floorPlan=null;
      level.visible=false;
    }
  }
  const local=new T.Vector3();
  function surface() {
    if(!floorPlan)return 0;
    local.copy(pos).applyMatrix4(level.matrix.clone().invert());
    return Math.abs(local.x)<=.5 && Math.abs(local.y)<=.5 && local.z>=-.3 ? level.position.y+.01 : 0;
  }
  let yaw=-Math.PI/2, pitch=0, self, joined=false;
  const actors=new Map(), roster=new Map(), pos=player.position;
  pos.set(-84,.175,-182);
  const send=()=>live.send(JSON.stringify(["move",...pos.toArray().map(v=>Math.round(v*50)),Math.round(yaw*1000),0]));
  const world={getPlayer:()=>({position:pos.toArray()}),getActorRoot:()=>player,firstPerson:true,
    isWalking:()=>joined,syncMovement:send,
    teleportPlayer(x,z,y,heading){pos.set(x,y,z);yaw=heading;pitch=0;return true;}};
  const bridge=window.OpenGameFramework.attach({THREE:T,scene,map,camera,renderer,actors,roster,world,lights:[sky,sun]});
  const keys=new Set();
  window.addEventListener("keydown",e=>{if(joined)keys.add(e.code);});
  window.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",()=>keys.clear());
  renderer.domElement.onpointermove=e=>{
    if(e.buttons!==1)return;
    yaw-=e.movementX*.004;
    pitch=Math.max(-1.4,Math.min(1.4,pitch-e.movementY*.004));
  };
  function syncRoster(entries) {
    roster.clear();
    for(const [id,name,,,,kind] of entries) {
      if(id===self)continue;
      roster.set(id,{name,kind});
      if(actors.has(id))continue;
      const group=new T.Group();
      const root=mesh(new T.CapsuleGeometry(.3,1),kind==="extension"?0xffbb44:kind==="player"?0x5283f2:0xce4645);
      root.position.y=.8;
      group.add(root);
      group.visible=false;
      scene.add(group);
      actors.set(id,{group,actor:{root},label:{sprite:new T.Object3D()}});
    }
    for(const [id,{group,actor}] of actors)if(!roster.has(id)){
      bridge.release(id);
      group.removeFromParent();
      actor.root.material.dispose();
      actor.root.geometry.dispose();
      actors.delete(id);
    }
  }
  function positions(buffer) {
    const view=new DataView(buffer);
    let p=0;
    const short=()=>{p+=2;return view.getInt16(p-2,true);};
    const wide=()=>{p+=4;return view.getInt32(p-4,true);};
    while(p+11<=buffer.byteLength) {
      let id=short()&65535;
      const read=id===65535?wide:short;
      if(read===wide){if(p+15>buffer.byteLength)return;id=short()&65535;}
      const x=read(),y=short(),z=read(),heading=short();
      p++;
      const actor=actors.get(id);
      if(!actor)continue;
      actor.group.visible=true;
      actor.group.position.set(x/50,y/50,z/50);
      actor.group.rotation.y=heading/1000;
    }
  }
  live.onmessage=({data})=>{
    if(typeof data!=="string")return positions(data);
    const [cmd,value,state]=JSON.parse(data);
    if(cmd==="ext_init" || cmd==="ext_state")targets(state);
    if(cmd==="self")self=value;
    if(cmd==="room_created"||cmd==="room_hint")live.send(JSON.stringify(["join","造梦师",1,value]));
    if(cmd==="room_info"){
      joined=true;
      document.body.classList.add("walking");
      $("title").textContent="梦境 "+value;
      lobby.hidden=true;
      $("help").hidden=false;
      send();
    }
    if(cmd==="list")syncRoster(value);
    if(cmd==="room_kicked")location.reload();
    if(cmd==="room_error"||cmd==="error"){
      notice.textContent="入房失败 · "+value;
      $("enter").disabled=false;
    }
  };
  live.onclose=()=>{if(joined)location.reload();};
  let last=performance.now(),lastSent=0,lastPose="";
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.1,(now-last)/1000);
    last=now;
    if(!joined)return;
    if(document.querySelector("dialog[open]"))keys.clear();
    const forward=keys.has("KeyW")-keys.has("KeyS"),right=keys.has("KeyD")-keys.has("KeyA");
    yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const step=dt*7/Math.max(1,Math.hypot(forward,right));
    pos.x+=(sin*forward-cos*right)*step;
    pos.z+=(cos*forward+sin*right)*step;
    pos.y=window.__dreamTerrain.ground(pos,pos.y+.3,Math.max(surface(),pos.y-dt*8));
    const pose=[pos.x,pos.y,pos.z,yaw].join();
    if(now-lastSent>65 && pose!==lastPose){send();lastSent=now;lastPose=pose;}
    camera.position.copy(pos);
    camera.position.y+=1.65;
    camera.rotation.set(pitch,yaw+Math.PI,0,"YXZ");
    for(const id of actors.keys())bridge.pose(id,dt);
    renderer.render(scene,bridge.view());
  });
  return live;
}
