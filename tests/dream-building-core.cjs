// Exercise the public adapter with Three.js meshes and real host-side collision rays.
const assert=require("node:assert/strict");
const {THREE,adapter}=require("./three.cjs");
const {Vector3:V,Mesh,Group}=THREE;
let redraws=0,checks=0;
const window={__campusDream:true};
const map=new Group(), scene=new THREE.Scene(), player=new THREE.PerspectiveCamera(60,1,.05,165);
const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const geometry=new THREE.BufferGeometry();
geometry.setAttribute("position",new THREE.Float32BufferAttribute([
  -2,2,-2, -2,2,2, 2,2,2, 2,2,-2, -2,0,0, 2,0,0, 2,3,0, -2,3,0
],3));
geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
function root(data,x) {
  const group=new Group();
  group.userData=data;
  group.add(new Mesh(geometry,material));
  group.position.x=x;
  map.add(group);
  return group;
}
window.__dreamBuildings={"27":{name:"厚德楼①",roots:["厚德楼 ①","厚德楼① · 架空停车区"]},
  "29":{name:"厚德楼②",roots:["厚德楼 ②","屋顶"]}};
const one=root({name:"厚德楼 ①",osm:"255616033"},0),two=root({name:"厚德楼 ②",osm:"255616035"},10);
const garage=root({name:"厚德楼① · 架空停车区"},20),yard=root({name:"厚德楼 · 内院及铺地"},30);
const roof=root({name:"屋顶",wing:"厚德楼 ②"},40);
garage.visible=false;
const fit=new THREE.InstancedMesh(geometry,material,1);
fit.userData={name:"厚德楼 ①"};
const transform=fit.matrix.clone().makeTranslation(50,0,0);
fit.setMatrixAt(0,transform);
const secondFit=new THREE.InstancedMesh(geometry,material,1);
secondFit.userData={name:"厚德楼 ②"};
const secondTransform=fit.matrix.clone().makeTranslation(60,0,0);
secondFit.setMatrixAt(0,secondTransform);
map.add(fit,secondFit);
const sunlight=Object.assign(new Group(),{isLight:true,shadow:{autoUpdate:false}});
scene.add(map,sunlight);
scene.updateMatrixWorld(true);
const renderer={shadowMap:{},domElement:{getBoundingClientRect:()=>({left:0,top:0,width:400,height:400})}};
player.position.set(0,1,5);
player.updateMatrixWorld();
const world={recheckFooting(){checks++}};
const host=adapter(window).attach({THREE,map,scene,renderer,camera:player,world,redraw:()=>redraws++});
let frustumCamera;
function render(){frustumCamera=host.view();}
const {dreamBuilding,dreamView,pickDreamTarget}=window.__campusWorld;
assert.equal(dreamBuilding("28"),null);
assert.equal(dreamBuilding(27),null);
const a=dreamBuilding("27"),b=dreamBuilding("29");
assert.equal(a.roots.length,2);
assert.equal(a.roots[0],one);
assert.equal(a.roots[1],garage);
assert.equal(b.roots[1],roof);
function check(x,hidden) {
  // Hosts apply the adapter's collision predicate to the mesh returned by their query.
  for(const [y,z,direction,distance] of [
    [1,3,new V(0,0,-1),3], [1,1,new V(0,1,0),1], [3,1,new V(0,-1,0),1]
  ]) {
    const ray=new THREE.Raycaster(new V(x,y,z),direction,0,6);
    const hits=ray.intersectObject(map,true);
    assert(hits.length>0,"the geometry remains in the host map");
    const hit=hits.find(h=>host.collidable(h.object));
    assert.equal(hit?.distance,hidden?undefined:distance);
  }
}
check(0,false);
check(50,false);
assert.equal(pickDreamTarget(200,200).building,"27");
a.setHidden(true);
a.setHidden(true);
assert.equal(checks,1);
assert.equal(redraws,1);
assert(renderer.shadowMap.needsUpdate);
assert(sunlight.shadow.needsUpdate);
assert(!one.visible && !garage.visible && !fit.visible);
assert(two.visible && yard.visible);
assert.equal(pickDreamTarget(200,200),null);
check(0,true);
check(20,true);
check(50,true);
check(60,false);
check(10,false);
check(30,false);
b.setHidden(true);
check(10,true);
check(60,true);
a.setHidden(false);
assert(one.visible && !garage.visible && fit.visible);
check(0,false);
check(50,false);
check(40,true);
check(60,true);
assert(!secondFit.visible);
b.setHidden(false);
check(60,false);
check(10,false);
check(40,false);
assert.equal(checks,4);
// One footing and shadow update per snapshot, with independent collisions.
const updates=new Set();
a.setHidden(true,updates);
b.setHidden(true,updates);
assert.equal(updates.size,1);
assert.equal(checks,4);
check(50,true);
check(60,true);
for(const refresh of updates)refresh();
assert.equal(checks,5);
updates.clear();
a.setHidden(false,updates);
b.setHidden(false,updates);
for(const refresh of updates)refresh();
assert.equal(checks,6);
check(50,false);
check(60,false);
assert(fit.visible && secondFit.visible);
const origin=player.position.clone(), facing=player.quaternion.clone();
assert(dreamView([10,1,5],[10,1,0]));
render();
assert.notEqual(frustumCamera,player);
assert.equal(frustumCamera.far,4500,"cinematic camera must not clip the ascending robot at low FPS");
assert.equal(pickDreamTarget(200,200).building,"29");
player.aspect=1.5;
render();
assert.equal(frustumCamera.aspect,1.5);
assert(player.position.equals(origin) && player.quaternion.equals(facing));
assert.equal(dreamView([0,NaN,3],[0,1,0]),false);
assert(dreamView([30,1,5],[30,1,0]));
render();
assert(!("building" in pickDreamTarget(200,200)),"leave the shared courtyard untagged");
dreamView(null);
render();
assert.equal(frustumCamera,player);
assert.equal(frustumCamera.far,165,"normal walking resumes its original view distance");
window.__campusDream=false;
assert.equal(dreamBuilding("27"),null);
assert.equal(dreamView([10,1,5],[10,1,0]),false);
assert.equal(pickDreamTarget(200,200),null);
console.log("Dream buildings: collision filtering, furniture, wand, follow camera and restoration passed");
