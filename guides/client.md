# 浏览器宿主接入

[本地示例](../site/example.js)展示一个 Three.js 宿主如何接入造梦师。示例使用建筑目录的中心、尺寸和朝向生成低模楼体，在任务入口放置青色标记。它采用简化移动，允许穿过楼体，没有还原原校园的墙体碰撞、完整室内模型、载具或移动端摇杆。真实项目继续使用自己的场景、角色和物理系统。

## 先验证一间房

1. 按[本地启动](../README.md#本地启动)安装依赖并启动参考服务，访问 [127.0.0.1:8080](http://127.0.0.1:8080/)。输入管理员密码，房间号留空，点击「创建梦境」。需要联机时先勾选「允许其他管理员加入新房间」。队友登录后填写六位房间号。
2. 按 **F2** 或点「找小愿」。展开「手动工具」，选择建筑起飞示例，核对右侧预览并确认发布。观察空地、跟拍和召回。没有在线模型时也可以操作。
3. 要试探索，在「梦境清单 → 导入 JSON」粘贴[金色星雨](../examples/stars.sdk.json)并发布。按 Esc 回到场景，点「前往任务楼层的门外」，按 W 穿过第一个青色标记，继续走进两间不同的办公室。靠近入口时要向里多走几步才会触发。
4. 用 WASD 移动、拖动环视，双击画面或按 Q 指向目标。交互出现时按住 G 或屏幕按钮，松开即取消。Esc 打开菜单，离开房间后可重新建房或加入其他梦境。房主可以编辑与回滚。管理员退出登录影响同一浏览器的所有标签页。

## 在现有游戏中接入

加载页面前先完成管理员认证。客户端身份、房间号和发布权限均由服务器复核。参考服务的静态文件位于 `/site/`，Three.js 由 `npm ci` 安装并通过 `/vendor/three.module.js` 提供。组件在页面上共享一个房间上下文，两间梦境同时游玩请分别使用两个标签页。

- 引入 [campus-net.js](../site/campus-net.js)、[game-menu.js](../site/game-menu.js) 和 [dream-adapter.js](../site/dream-adapter.js)。菜单与网络模块可以用符合下文接口的宿主实现替换。
- 将主画布放在 `#stage` 内。进入房间后为 body 添加 `mode-dream walking`。浏览器样式由各个组件注入，示例的[基础样式](../site/example.css)用于登录、菜单和全屏画布。需要昼夜变化时，提供 `#night` 按钮，在点击时切换 body 的 `night` 类以及场景光照。
- 在加入房间前调用 `load()`，由它按依赖顺序加载建筑目录和所有创作组件。接入已有场景的典型代码如下。参数中的变量由宿主提供，位置以米计，Y 轴向上，朝向使用弧度。

```js
const ogf = window.OpenGameFramework;
await ogf.load();
const actors = new Map(), roster = new Map();
const world = {
  firstPerson: true,
  getPlayer: () => ({position: player.position.toArray()}),
  getActorRoot: () => player,
  isWalking: () => true,
  teleportPlayer, syncMovement, recheckFooting
};
const bridge = ogf.attach({THREE, scene, map, camera, renderer, actors, roster, world});
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  for (const id of actors.keys()) bridge.pose(id, dt);
  renderer.render(scene, bridge.view());
});
```

`getPlayer().position` 是 `[x,y,z]`。主动导航调用 `teleportPlayer(x,z,y,yaw)`，注意第二个参数是 Z。成功时返回 true，再由 `syncMovement()` 同步。平台移除或楼体变化时，`recheckFooting()` 重新检查脚下支撑。主相机由宿主维护，跟拍使用独立的 `bridge.view()`，避免改写玩家的位置与视角。

### 角色、碰撞与建筑

| 接口 | 宿主约定 |
| --- | --- |
| `roster` | 以网络实体数字编号为键，记录 `{kind,name}`。将普通玩家、感染者、扩展 NPC 分别标记为 `player`、`zombie`、`extension` |
| `actors` | 以相同编号记录 `{group,actor:{root},label:{sprite}}`。宿主先更新位姿和可见性，再调用 `bridge.pose(id,dt)`，时间单位为秒。删除角色前先调用 `bridge.release(id)`，由扩展管理共享材质 |
| `map` | 仅含可公开的静态底图。玩家、聊天和私有内容单独维护。建筑根节点的 `userData.name` 与[目录](../site/dream-buildings.json)的 `roots` 对应。原地图有跨建筑合批的网格时，按[地图说明](maps.md)准备数据，在构建碰撞索引前使用 `split:true` |
| `bridge.collidable(mesh)` | 在地面、墙体、视线和相机碰撞查询中跳过返回 false 的源网格。宿主生成的深度代理和碰撞代理也要读取对应源网格的状态 |
| `window.__dreamTerrain.ground(next, limit, floor)` | 每个移动子步求脚下支撑，传入目标位置对象、最高可踏入的高度和原地图的地面高度。使用返回值处理上下坡与降落 |

### 网络与界面

- 同一页面的游戏与创作台复用一个已认证的 `/campus/ws` 连接。游戏用 `window.__campusNet.connect("live")`，创作台自行获取 `connect("extensions")`。两个句柄均接收消息，`send(data)` 返回是否成功入队。服务端返回的 `self`、`room_info`、`room_members`、`ext_init` 和后续 `ext_*` 消息需要完整传递给创作台。
- [参考宿主](../site/example.js)包含建房、加入、名册和二进制移动包的解码。客户端发送的移动消息是 `["move",x50,y50,z50,yaw1000,air]`。米乘 50，弧度乘 1000，四舍五入为整数。接入生产环境时，由游戏服务器校验移动和权限。
- 自己实现菜单时保留 `#dfMenu` 对话框和 `#dfContinue`、`#dfReturn` 按钮。提供 `window.__gameMenu.prepareStudio()` 和 `resume()`。创作台打开时将键盘事件交给 `window.__roomStudio.keydown(event)`，关闭时按 F2 调用 `show()`。
- 小愿的[固定台词](../site/audio/dream/)由浏览器从 `/site/audio/dream/` 播放。角色合成与对照图使用同源的管理员接口。浏览器无需保存模型服务凭据。对照图只应包含允许公开的场景与房间造物。

### 实体和交互

`load()` 会在创作台之后加载 [交互控件](../site/dream-interactions.js)和[实体视图](../site/dream-entities.js)。保留 `ext_entities`、`ext_health` 和 `ext_interact` 消息，实例与修订号须和当前房间一致。服务端负责伤害、回合、物品归属和交互进度。客户端按帧绘制单位、血条和弹道，并用宿主的传送与移动同步接口落实出生位置。

用[合作交付](../docs/verification/courier.json)检查按住交互的进度和物品状态，用[三路对战](../examples/lanes.sdk.json)检查出生位置、小地图和定时派兵。可在未接入模型时导入这些 SDK 2 文件。

### 验证

运行 `npm test` 检查客户端组件。再通过真实浏览器检查登录、房主与队员的权限差异、双击拾取、预览确认、回滚和切房。测试替换了渲染上下文与网络的部分行为，着色器效果、声音自动播放和碰撞联动仍需在目标宿主验证。
