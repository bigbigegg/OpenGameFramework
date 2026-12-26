// Exercise clipping, assembly and catalog visibility with synthetic indexed
// buildings. These fixtures do not need the original host game's GLB.
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const read=file=>fs.readFileSync(path.join(__dirname,"../site",file),"utf8");
const catalog=JSON.parse(read("dream-buildings.json"));
const window={__campusDream:true,__campusWorld:{}};
const {THREE,adapter}=require("./three.cjs");
const api=adapter(window);
const K=api.kit(THREE);
for(const file of ["dream-model.js","dream-panels.js","dream-mech.js"])vm.runInNewContext(read(file),{window});

function box(size){
  const geometry=new THREE.BoxGeometry(...size);
  geometry.setAttribute("whiteTint",new THREE.Uint8BufferAttribute(
    new Uint8Array(3*geometry.attributes.position.count).fill(191),3,true));
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());
}
function fixture(){
  const map=new THREE.Group(), groups=new Map();
  for(const [id,block] of Object.entries(catalog)){
    for(const [i,label] of block.roots.entries()){
      if(block.part && label===block.part[0]+"#"+id){
        // Two disconnected components share a named root in the source.
        const [source,axis,lo,hi]=block.part;
        if(!groups.has(source))groups.set(source,new THREE.Group());
        const mesh=box([2,2,2]);
        mesh.position.fromArray(block.pivot).setComponent(axis,(lo+hi)/2);
        groups.get(source).add(mesh);
        continue;
      }
      const root=new THREE.Group();
      root.userData.name=label;
      root.position.fromArray(block.pivot);
      root.rotation.y=block.yaw;
      // Long walls intersect all five cutting planes. Each additional
      // material uses a distinct transform to catch alignment mistakes.
      const mesh=box(i ? [3,3,3] : block.size);
      if(i)mesh.position.x=i*.02;
      root.add(mesh);
      map.add(root);
    }
    const furniture=new THREE.InstancedMesh(new THREE.BoxGeometry(),new K.Basic(),1);
    furniture.userData.name=block.name;
    map.add(furniture);
  }
  const shared=box([1,1,1]);
  shared.position.z=220;
  groups.get("南门 · 门房与校名石").add(shared);
  for(const [label,group] of groups){
    group.userData.name=label;
    map.add(group);
  }
  K.scene.add(map);
  const renderer={shadowMap:{}};
  api.attach({THREE,scene:K.scene,camera:K.camera,renderer,map,world:window.__campusWorld,catalog,split:true});
  map.updateMatrixWorld(true);
  return map;
}

// Integrate both surface area and a linear combination of UV, color, normals and
// custom coating data. Clipping preserves these integrals for each source material.
function measure(mesh,stats) {
  const {index,attributes}=mesh.geometry;
  const values=new Float64Array(attributes.position.count);
  let weight=0;
  for (const attr of Object.values(attributes)) {
    const scale=++weight/(attr.normalized?255:1);
    for (let i=0; i<values.length; i++) {
      for (let k=0; k<attr.itemSize; k++) values[i]+=attr.array[i*attr.itemSize+k]*(k+1)*scale;
    }
  }
  const a=new K.Vector3(), b=a.clone(), c=a.clone();
  for (let i=0; i<index.count; i+=3) {
    const u=index.array[i], v=index.array[i+1], w=index.array[i+2];
    a.fromBufferAttribute(attributes.position,u);
    b.fromBufferAttribute(attributes.position,v);
    c.fromBufferAttribute(attributes.position,w);
    const area=b.sub(a).cross(c.sub(a)).length()*.5;
    stats.area+=area;
    stats.value+=area*(values[u]+values[v]+values[w])/3;
  }
}

function verify(map,id,rootCount) {
  const {pivot,yaw}=catalog[id];
  const triangles=12*rootCount;
  const {roots,setHidden}=window.__campusWorld.dreamBuilding(id);
  assert.equal(roots.length,rootCount);
  const original=new Map();
  let total=0, borrowedDisposed=0;
  for (const root of roots) root.traverse(mesh=>{
    if (!mesh.isMesh) return;
    assert(!mesh.isInstancedMesh);
    total+=mesh.geometry.index.count/3;
    for (const resource of [mesh.geometry,mesh.material]) resource.addEventListener("dispose",()=>borrowedDisposed++);
    const before={area:0,value:0};
    measure(mesh,before);
    original.set(mesh.material,{mesh,before,after:{area:0,value:0}});
  });
  assert.equal(total,triangles);
  const start=performance.now();
  const {pieces,dispose}=window.__dreamPanels.build(K,roots,pivot,yaw);
  const ms=performance.now()-start;
  assert.equal(pieces.length,18);
  assert.equal(new Set(pieces.map(p=>p.ix+3*p.iy+9*p.iz)).size,18);
  const parent=new K.Group();
  parent.position.fromArray(pivot);
  parent.rotation.y=yaw;
  for (const {node} of pieces) parent.add(node);
  parent.updateMatrixWorld(true);
  let uploaded=0, disposed=0, faces=0;
  const rows=[];
  for (const {node,ix,iy,iz,center,size} of pieces) {
    assert(node.position.equals(new K.Vector3(...center)));
    assert(node.scale.equals(new K.Vector3(1,1,1)));
    assert.equal(node.quaternion.w,1);
    assert(size.every(d=>d>3 && d<29));
    const min=[Infinity,Infinity,Infinity], max=min.map(v=>-v);
    const point=new K.Vector3();
    for (const part of node.children) {
      const {mesh,after}=original.get(part.material);
      assert(part.matrixWorld.elements.every((v,i)=>Math.abs(v-mesh.matrixWorld.elements[i])<1e-8));
      assert(part.layers.isEnabled(0));
      for (const [key,attr] of Object.entries(mesh.geometry.attributes)) {
        const copy=part.geometry.attributes[key];
        assert.equal(copy.normalized,attr.normalized);
        assert.equal(copy.itemSize,attr.itemSize);
        assert.equal(copy.array.constructor,attr.array.constructor);
        assert.notEqual(copy.array.buffer,attr.array.buffer);
      }
      const positions=part.geometry.attributes.position;
      for (let i=0; i<positions.count; i++) {
        point.fromBufferAttribute(positions,i).applyMatrix4(part.matrix).add(node.position);
        for (let k=0; k<3; k++) {
          min[k]=Math.min(min[k],point.getComponent(k));
          max[k]=Math.max(max[k],point.getComponent(k));
        }
      }
      faces+=part.geometry.index.count/3;
      measure(part,after);
      uploaded++;
      part.geometry.addEventListener("dispose",()=>disposed++);
    }
    for (let k=0; k<3; k++) {
      assert(Math.abs(max[k]-min[k]-size[k])<1e-4);
      assert(Math.abs((max[k]+min[k])/2-center[k])<1e-4);
    }
    rows.push({ix,iy,iz,center:center.map(x=>+x.toFixed(2)),size:size.map(x=>+x.toFixed(2))});
  }
  for (const {before,after} of original.values()) {
    assert(Math.abs(before.area-after.area)<1e-5*Math.max(1,before.area));
    assert(Math.abs(before.value-after.value)<1e-5*Math.max(1,before.area,Math.abs(before.value)));
  }
  setHidden(true);
  assert.equal(map.children.filter(r=>!r.visible).length,rootCount+1);
  assert(roots.every(r=>r.parent===map&&!r.visible));
  dispose();
  dispose();
  assert.equal(parent.children.length,0);
  assert.equal(disposed,uploaded);
  assert.equal(borrowedDisposed,0);
  setHidden(false);
  assert(map.children.every(n=>n.visible));
  if (process.argv.includes("--details")) console.table(rows);
  console.log(id,triangles,"→",faces,"triangles,",uploaded,"meshes, 18 panels,",ms.toFixed(1),"ms");
}

function verifyRig(block,roots,panels) {
  const originals=new Map(),borrowed=new Set(),owned=new Map();
  for(const root of roots)root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    borrowed.add(mesh.geometry);
    borrowed.add(mesh.material);
    if(!originals.has(mesh.material))originals.set(mesh.material,[]);
    originals.get(mesh.material).push(mesh.matrixWorld.clone());
  });
  const unexpected=()=>assert.fail(block.name+" disposed a map resource");
  for(const r of borrowed)r.addEventListener("dispose",unexpected);
  const rig=window.__dreamMech.build(K,panels,block.pivot,block.yaw,block.size);
  const stage=new K.Scene();
  stage.add(rig.root);
  for(const t of [0,3.8,6.5,8,10.8,12,14.65,15.99]) {
    const rise=rig.update(t);
    assert(Number.isFinite(rise) && (t>11.12 ? rise>0 : rise===0),block.name);
    stage.updateMatrixWorld(true);
    rig.root.traverse(node=>{
      assert(node.matrixWorld.elements.every(Number.isFinite),block.name+" invalid pose at "+t);
      if(t!==0 || !node.isMesh)return;
      if(originals.has(node.material)) {
        const aligned=originals.get(node.material).some(matrix=>matrix.elements.every(
          (v,i)=>Math.abs(v-node.matrixWorld.elements[i])<1e-8));
        assert(aligned,block.name+" detached panel on frame zero");
      }
      for(const attr of Object.values(node.geometry.attributes))
        assert(attr.array.every(Number.isFinite),block.name+" invalid vertex attribute");
      for(const r of [node.geometry,node.material])if(!borrowed.has(r) && !owned.has(r)) {
        owned.set(r,0);
        r.addEventListener("dispose",()=>owned.set(r,owned.get(r)+1));
      }
    });
    for(const {node} of panels.pieces) {
      assert.equal(node.parent,rig.root);
      if(t===0)assert(node.children.every(mesh=>originals.has(mesh.material)));
      if(t>=14.65)assert(node.matrixWorld.elements[13]>100,block.name+" panel left behind");
    }
  }
  rig.dispose();
  assert.equal(stage.children.length,0);
  assert(owned.size>panels.pieces.length && [...owned.values()].every(n=>n===1),block.name+" resource leak");
  assert(panels.pieces.every(({node})=>!node.parent && !node.children.length));
  for(const r of borrowed)r.removeEventListener("dispose",unexpected);
}

function verifyFleet(scene) {
  const rigs=[], stage=new K.Scene(), owned=new Map();
  const start=performance.now();
  let triangles=0;
  for(const [id,block] of Object.entries(catalog)){
    const wing=window.__campusWorld.dreamBuilding(id);
    const panels=window.__dreamPanels.build(K,wing.roots,block.pivot,block.yaw,block.size);
    const rig=window.__dreamMech.build(K,panels,block.pivot,block.yaw,block.size);
    stage.add(rig.root);
    rigs.push({id,wing,rig});
    wing.setHidden(true);
    rig.update(0);
    for(const {node} of panels.pieces){
      assert.equal(node.children.length,1);
      triangles+=node.children[0].geometry.attributes.position.count/3;
    }
    rig.root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const r of [mesh.geometry,mesh.material])if(!owned.has(r)) {
        owned.set(r,0);
        r.addEventListener("dispose",()=>owned.set(r,owned.get(r)+1));
      }
    });
  }
  const built=performance.now();
  assert.equal(rigs.length,35);
  for(const t of [0,3.8,6.5,8,10.8,12,14.65,15.99]){
    for(const {rig} of rigs)rig.update(t);
    stage.updateMatrixWorld(true);
    for(const {rig} of rigs)for(const {node} of rig.panels.pieces) {
      assert(node.matrixWorld.elements.every(Number.isFinite));
      if(t>=14.65)assert(node.matrixWorld.elements[13]>100);
    }
  }
  console.log("Fleet:",rigs.length,"buildings,",triangles,"triangles,",Math.round(built-start),"ms build,",
    ((performance.now()-built)/8).toFixed(1),"ms/pose");
  const remaining=new Set(rigs.map(r=>r.id)), owners=new Map();
  for(const {id,wing} of rigs)for(const part of wing.roots[0].dreamWing.parts) {
    assert(!owners.has(part));
    owners.set(part,id);
  }
  for(const {id,wing,rig} of rigs){
    remaining.delete(id);
    rig.dispose();
    wing.setHidden(false);
    for(const root of scene.children)
      assert.equal(root.visible,!remaining.has(owners.get(root)),id+" wrong recall: "+root.userData.name);
  }
  assert.equal(stage.children.length,0);
  assert([...owned.values()].every(n=>n===1));
}

{
  const scene=fixture();
  // Each indexed component survives the split exactly once, including
  // landscaping that belongs to neither building.
  for (const [label,counts] of [
    ["梦想剧场 · 屋顶角楼",{"2191":12,"219":12}],
    ["南门 · 门房与校名石",{southGate:12,westGate:12,shared:12}]
  ]) for(const [key,count] of Object.entries(counts)){
    const root=scene.children.find(n=>n.userData.name===label+"#"+key);
    assert(root);
    assert.equal(root.dreamWing?.id||"shared",key);
    let triangles=0;
    root.traverse(o=>{if(o.isMesh)triangles+=o.geometry.index.count/3;});
    assert.equal(triangles,count);
  }
  verifyFleet(scene);
  const owners=new Map();
  for(const [key,block] of Object.entries(catalog)){
    const wing=window.__campusWorld.dreamBuilding(key);
    if(!wing)throw Error(block.name+": missing "+block.roots.filter(r=>!scene.children.some(n=>n.userData.name===r)));
    const {roots,setHidden}=wing;
    assert.equal(roots.length,block.roots.length);
    for(const root of roots){
      assert(!owners.has(root));
      owners.set(root,key);
    }
    setHidden(true);
    for(const root of scene.children) {
      const belongs=root.isInstancedMesh ? root.userData.name?.replace(/\s/g,"")===block.name :
        block.roots.includes(root.userData.name);
      assert.equal(root.visible,!belongs,block.name+" hid wrong root: "+root.userData.name);
    }
    const panels=window.__dreamPanels.build(K,roots,block.pivot,block.yaw);
    assert(panels.pieces.length>0);
    verifyRig(block,roots,panels);
    console.log(key, block.name, roots.length, panels.pieces.length);
    setHidden(false);
    assert(scene.children.every(n=>n.visible),block.name+" failed to restore");
  }
  verify(scene,"27",3);
  verify(scene,"29",8);
}
