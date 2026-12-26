const fs=require("node:fs"), vm=require("node:vm"), path=require("node:path"), THREE=require("three");
function adapter(window={}) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../site/dream-adapter.js"),"utf8"),{window});
  return window.OpenGameFramework;
}
module.exports={THREE,adapter,kit:()=>adapter().kit(THREE)};
