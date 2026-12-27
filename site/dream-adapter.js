// Three.js bridge for the Dream client. Install once per page, before joining.
(() => {
  "use strict";
  function kit(THREE, scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(60,1,.04,200)) {
    const {WebGLRenderTarget:RenderTarget, Scene, PerspectiveCamera, Group, Mesh,
      MeshBasicMaterial:Basic, ShaderMaterial:Shader, BufferGeometry:BufferGeo, Float32BufferAttribute:F32,
      DoubleSide, Vector3, CanvasTexture:CanvasTex, SpriteMaterial:SpriteMat, Sprite,
      SRGBColorSpace:SRGB, Raycaster} = THREE;
    return {RenderTarget,Scene,PerspectiveCamera,Camera:PerspectiveCamera,Group,Mesh,Basic,Shader,BufferGeo,F32,
      DoubleSide,Vector3,CanvasTex,SpriteMat,Sprite,SRGB,Raycaster,scene,camera};
  }

  function attach({THREE,scene,camera,renderer,map,world,actors=new Map(),roster=new Map(),
      lights=[],redraw=()=>{},catalog=window.__dreamBuildings,split=false}) {
    window.__campusWorld=world;
    window.__campusRequestRender=redraw;
    window.__campusMobKit=kit(THREE,scene,camera);
    if(catalog)window.__dreamBuildings=catalog;
    const {Vector3,Group,Mesh,BufferGeometry,PerspectiveCamera,Raycaster}=THREE;
    let dreamBuildings,dreamCamera;
    function splitDreamBuildings(map){
      const groups=new Map();
      for(const [key,{part}] of Object.entries(window.__dreamBuildings)){
        if(!part)continue;
        const [label,axis,lo,hi]=part;
        if(!groups.has(label))groups.set(label,[]);
        groups.get(label).push({key,axis,lo,hi});
      }
      map.updateMatrixWorld(true);
      for(const root of [...map.children]){
        const label=root.userData.name, rules=groups.get(label);
        if(!rules)continue;
        const results=new Map(), point=new Vector3();
        root.traverse(mesh=>{
          if(!mesh.isMesh)return;
          const {attributes,index}=mesh.geometry;
          const buckets=new Map();
          for(let i=0;i<index.count;i+=3){
            point.fromBufferAttribute(attributes.position,index.getX(i)).applyMatrix4(mesh.matrixWorld);
            const part=rules.find(({axis,lo,hi})=>point.getComponent(axis)>=lo && point.getComponent(axis)<hi);
            const key=part?.key || "shared";
            if(!buckets.has(key))buckets.set(key,[]);
            buckets.get(key).push(index.getX(i),index.getX(i+1),index.getX(i+2));
          }
          for(const [key,indices] of buckets){
            let group=results.get(key);
            if(!group){
              group=new Group();
              group.name=label+"#"+key;
              group.userData={...root.userData,name:group.name};
              group.applyMatrix4(root.matrix);
              results.set(key,group);
            }
            const geometry=new BufferGeometry(), ids=new Map();
            geometry.setIndex(indices.map(id=>{
              if(!ids.has(id))ids.set(id,ids.size);
              return ids.get(id);
            }));
            for(const [name,attr] of Object.entries(attributes)){
              const width=attr.itemSize, values=new attr.array.constructor(ids.size*width);
              for(const [from,to] of ids)
                values.set(attr.array.subarray(from*width,(from+1)*width),to*width);
              geometry.setAttribute(name,new attr.constructor(values,width,attr.normalized));
            }
            const child=new Mesh(geometry,mesh.material);
            if(mesh!==root)child.applyMatrix4(mesh.matrix);
            child.name=mesh.name;
            child.userData=mesh.userData;
            group.add(child);
          }
        });
        map.remove(root);
        map.add(...results.values());
      }
    }
    function bindDreamBuildings(map,renderer){
      dreamBuildings=new Map();
      // The theatre and Duxing share an OSM id. Use the GLB authoring names
      // recorded by bake-dream-buildings, including each independent annex.
      const byName=new Map(), furniture=new Map();
      for(const root of map.children){
        const data=root.userData;
        if(root.isInstancedMesh){
          const label=data.name?.replace(/\s/g,"");
          if(!label)continue;
          if(!furniture.has(label))furniture.set(label,[]);
          furniture.get(label).push(root);
        }else if(data.name)byName.set(data.name,root);
      }
      // Recheck player support once after all per-wing collision flags and
      // visibility changes from one room snapshot have been applied.
      function refresh(){
        renderer.shadowMap.needsUpdate=true;
        // LookDev also caches the sunlight shadow per light.
        for(const light of map.parent?.children || []){
          if(light.isLight && light.shadow)light.shadow.needsUpdate=true;
        }
        window.__campusWorld?.recheckFooting?.();
        redraw();
      }
      for(const [id,{name,roots:labels}] of Object.entries(window.__dreamBuildings)){
        const roots=labels.map(label=>byName.get(label));
        if(!roots.length || roots.some(r=>!r))continue;
        const parts=roots.concat(furniture.get(name)||[]),prior=new Map();
        const wing={id,name,parts,hidden:false};
        for(const root of parts)root.traverse(node=>{node.dreamWing=wing});
        wing.api={roots,setHidden(hidden,updates){
          if(typeof hidden!=="boolean" || wing.hidden===hidden)return;
          wing.hidden=hidden;
          if(hidden){
            for(const node of parts){prior.set(node,node.visible);node.visible=false}
          }else{
            for(const [node,visible] of prior)node.visible=visible;
            prior.clear();
          }
          if(updates)updates.add(refresh);
          else refresh();
        }};
        dreamBuildings.set(id,wing);
      }
    }
    world.dreamBuilding=id=>window.__campusDream && dreamBuildings?.get(id)?.api || null;
    world.dreamView=(eye,aim)=>{
      if(!window.__campusDream && eye!==null)return false;
      if(eye===null){
        if(dreamCamera){dreamCamera=null;redraw()}
        return true;
      }
      if(![eye,aim].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return false;
      dreamCamera ||= new PerspectiveCamera(58,camera.aspect,.045,4500);
      dreamCamera.position.fromArray(eye);
      dreamCamera.lookAt(...aim);
      dreamCamera.updateMatrixWorld();
      redraw();
      return true;
    };
    world.dreamCaptureSource=()=>{
      if(!window.__campusDream||!map)return null;
      const roots=[map,...lights],privateRoots=[world.getActorRoot?.()];
      const views=window.__dreamActors?.captureRoots();
      for(const [id,actor] of actors){
        if(roster.get(id)?.kind!=="extension")privateRoots.push(actor.group);
        else if(!views?.has(id))roots.push(actor.group);
      }
      // A removal roster precedes ext_state. Keep only the authored snapshot
      // mesh for the before view, never a live actor missing from the roster.
      if(views)for(const [id,view] of views)if(!roster.has(id)||roster.get(id)?.kind==="extension")roots.push(view);
      return {renderer,roots:roots.filter(Boolean),privateRoots:privateRoots.filter(Boolean)};
    };
    world.pickDreamTarget=(sx,sy)=>{
      const active=dreamCamera||camera;
      if(!window.__campusDream||!active||!map)return null;
      const ray=new Raycaster(), bounds=renderer.domElement.getBoundingClientRect();
      ray.setFromCamera({x:2*(sx-bounds.left)/bounds.width-1,y:1-2*(sy-bounds.top)/bounds.height},active);
      ray.far=150;
      const hits=new Map(), roots=[map,...scene.children.filter(obj=>obj.name.startsWith("DreamTerrain-")||obj.name.startsWith("DreamProp-"))];
      for(const [id,actor] of actors)if(actor.group&&roster.get(id)?.kind==="extension"){
        roots.push(actor.group);hits.set(actor.group,id);
      }
      for(const hit of ray.intersectObjects(roots,true)){
        const obj=hit.object;
        if(!obj.isMesh||obj.material?.visible===false)continue;
        let visible=true,npc=null;
        for(let node=obj;node;node=node.parent){
          if(!node.visible){visible=false;break}
          if(hits.has(node))npc=hits.get(node);
        }
        if(!visible)continue;
        const point=hit.point.toArray().map(v=>Math.round(v*100)/100);
        const wing=obj.dreamWing;
        if(wing)return {point,terrain:null,npc:null,label:wing.name,building:wing.id};
        const prop=npc==null&&obj.name.startsWith("DreamProp-")?obj.name.slice(10):null;
        const terrain=obj.name.startsWith("DreamTerrain-")?obj.name.slice(13):null;
        const part=obj.geometry.userData.dreamRanges?.find(([limit])=>hit.faceIndex*3<limit)?.[1];
        const label=(npc?roster.get(npc).name:terrain||part||obj.userData.name||obj.name||"校园表面");
        if(prop)return {point,terrain:null,npc:null,object:prop,label:"造物 · "+(obj.userData.dreamLabel||prop)};
        return {point,terrain,npc,label:String(label).replace(/\s+/g," ").slice(0,60)};
      }
      return null;
    };

    if(split)splitDreamBuildings(map);
    bindDreamBuildings(map,renderer);
    function view() {
      if(!dreamCamera||!window.__campusDream)return camera;
      if(dreamCamera.aspect!==camera.aspect) {
        dreamCamera.aspect=camera.aspect;
        dreamCamera.updateProjectionMatrix();
      }
      return dreamCamera;
    }
    world.project=(x,y,z)=>{
      const bounds=renderer.domElement.getBoundingClientRect();
      const p=new Vector3(x,y,z).project(view());
      return {x:bounds.left+(p.x*.5+.5)*bounds.width,y:bounds.top+(.5-p.y*.5)*bounds.height,
        z:p.z,visible:p.z>=-1&&p.z<=1};
    };
    function pose(id,dt) {
      const actor=actors.get(id), entry=roster.get(id);
      if(!actor || !entry)return false;
      const p=world.getPlayer()?.position;
      const player=Array.isArray(p) ? {x:p[0],y:p[1],z:p[2]} : p;
      return window.__dreamActors?.pose(actor,entry,id,player,dt);
    }
    function release(id) {
      const actor=actors.get(id);
      if(actor)window.__dreamActors?.release(actor);
    }
    return {view,pose,release,collidable:mesh=>!mesh.dreamWing?.hidden};
  }
  const loaded=new Map();
  async function load(base="/site/") {
    window.__campusDream=true;
    if(!window.__dreamBuildings) {
      const response=await fetch(base+"dream-buildings.json");
      if(!response.ok)throw Error("建筑目录加载失败");
      window.__dreamBuildings=await response.json();
    }
    for (const file of ["dream-guide", "dream-wand", "dream-terrain", "dream-model", "dream-actors", "dream-props",
                        "dream-panels", "dream-mech", "dream-cameras", "dream-debug", "dream-preview", "dream-inventory",
                        "dream-studio", "dream-flight", "dream-world", "dream-interactions", "dream-entities", "dream-host", "dream-voice"]) {
      if (!loaded.has(file)) {
        loaded.set(file, new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = base + file + ".js";
          script.onload = resolve;
          script.onerror = () => {
            loaded.delete(file);
            script.remove();
            reject();
          };
          document.head.append(script);
        }));
      }
      await loaded.get(file);
    }
  }
  window.OpenGameFramework={kit,attach,load};
})();
