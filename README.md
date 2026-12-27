# OpenGameFramework

**简体中文** | [English](README.en.md)

**把一句愿望变成多人游戏中可运行、可修改、可回滚的玩法。**

OpenGameFramework（OGF）是一套 AI Native 游戏世界框架。房主在游戏中指向目标，告诉助手想做什么。助手根据地图、已有规则和 Game SDK 生成草稿。房主确认后，服务器按房间切换版本，所有成员共享结果。规则触发和计时由服务器执行，游玩期间无需持续调用模型。

这里提供从「造梦师」提取的 Python 运行时、AI 创作服务、浏览器组件、多人参考宿主、地图工具和示例作品。可以从一个没有模型账号的离线例子开始。

## 实机演示 · 让图书馆变成机器人飞走

房主用魔法棒指向图书馆，告诉小愿「变成机器人，然后起飞」。确认发布后，楼体在原地组装成机器人，飞离校园。后半段，房主又在指定位置创建了一位 10 米高的角色，并在他身边加了四位同伴。

[![图书馆变形成机器人，悬在校园上空](examples/media/dream-campus.jpg)](examples/media/dream-campus.mp4?raw=true)

[▶ 查看完整视频（1 分钟 · MP4 · 6 MB）](examples/media/dream-campus.mp4?raw=true) · 录制于完整校园游戏的「造梦师」模式。

## 一张地图，无限玩法

玩过《穿越火线》（CF）的人，可能都熟悉歼灭、团队竞技、幽灵和生化这些模式。想象一下，地图还是那张地图，**这局怎么玩、怎样算赢，由房主和 AI 一起决定。**

在传统多人游戏里，开发团队通常会提前设计好各个模式。OGF 的愿景是让开发者把阵营、伤害、复活、计分等能力开放给 AI，让房主在对话中组合这些能力。比如，房主可以在同一个房间里连续提出三个想法。

| 房主对 AI 说 | 玩法如何变化 |
| --- | --- |
| 「分成红蓝两队，阵亡 3 秒后复活，先拿到 100 次击杀的队伍赢。」 | **团队竞技**。双方争夺击杀分数。 |
| 「保留分队，改成每回合一条命。消灭对方全队算赢一回合，五局三胜。」 | **歼灭**。复活规则和胜利条件一起改变。 |
| 「这局取消红蓝队，随机选一名感染者。被感染者碰到就转阵营。五分钟后还有人类存活，人类就赢。」 | **生化生存**。玩家会在对局中改变阵营，胜负取决于谁能坚持到最后。 |

再大胆一点，房主可以借鉴《英雄联盟》等 MOBA 游戏的思路，把校园地图变成战场。

> 「两个校门分别是双方基地，沿三条路每 30 秒派出一队小兵。每队五人，摧毁对方基地就赢。」

**现在可以直接试这场对战。** 在本地演示中按 F2，打开「梦境清单 → 导入 JSON」，粘贴[三路对战](examples/lanes.sdk.json)并发布。每队最多 5 人。双方开局各派出 6 个单位，之后每 30 秒尝试增援。攻击由服务器自动判定，玩家可以走位。摧毁水晶即获胜。手动瞄准和玩家变更阵营仍需扩展。

还可以导入[防御塔](docs/verification/projectile.json)、[合作交付](docs/verification/courier.json)、[双点攻防](docs/verification/rounds.json)或[三人编舞](examples/ensemble.sdk.json)。这些作品使用相同的 SDK 2 规则。可修改地标、交互时长、回合结局或关节关键帧，再重新预览。运行时和对话服务都不会自动加载这些示例。

## 先运行一个世界

需要 Python 3.9 或更高版本。建议使用 Python 3.11。

```sh
git clone https://github.com/bigbigegg/OpenGameFramework.git
cd OpenGameFramework
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements.txt
python -m examples.stars
```

[金色星雨](examples/stars.sdk.json)只有两条规则。玩家进入厚德楼①一层的办公室，5 名向导出现，全队开始探索。第三间不同的办公室触发夜晚和金色星雨。[示例程序](examples/stars.py)向运行时依次提交 1、2、1、3 号办公室的坐标，验证重复进入、任务完成、停用和回滚。

## 本地启动

继续在已激活的 Python 环境中操作。浏览器演示需要 Node.js 22+ 和支持 WebGL 2 的浏览器。以下命令在终端中隐藏密码输入，不会将密码写进命令历史。

```sh
npm ci
export OGF_ADMIN_PASSWORD="$(python -c 'from getpass import getpass; print(getpass("设置本机管理员密码: "))')"
python -m server.app
```

打开 [本机演示](http://127.0.0.1:8080/)，输入刚设置的管理员密码，房间号留空，点击「创建梦境」。按 **F2** 打开创作台，在手动工具里预览示例，确认发布后观察房间状态。也可以通过「梦境清单 → 导入 JSON」载入自己的作品。用完后按 Ctrl+C 停服，执行 `unset OGF_ADMIN_PASSWORD` 清除当前终端的配置。

浏览器演示使用简化场景。真实校园的完整 GLB、原游戏大厅、其他玩法和运营后台由宿主提供。接入现有游戏请看[客户端指南](guides/client.md)与[地图指南](guides/maps.md)。

### 可选的 AI 服务

服务默认不查找本机密钥。按需在启动前配置，密钥文件放在仓库和静态目录外，仅允许服务账号读取。

| 环境变量 | 作用 |
| --- | --- |
| `WORLD_AGENT_KEY_FILE` | 默认对话服务的密钥文件路径 |
| `WORLD_AGENT_URL` 和 `WORLD_AGENT_MODEL` | 选择兼容的对话端点与模型，可另配 `WORLD_AGENT_KEY`，不会继承默认服务的文件凭据 |
| `WORLD_VOICE_KEY_FILE` | 可选的在线角色配音服务密钥文件路径 |

对话会将愿望、近期消息、世界设定、选取的创作记录、作品和必要的场景信息发送给所选服务。语音合成会发送台词。两者都可能产生费用。详见[数据与服务配置](guides/extensions.md#服务端配置与隔离)。

## 从愿望到运行

```mermaid
flowchart LR
  Host["房主 · 对话和指向"] --> Agent["助手 · 生成或追问"]
  SDK["地图和 SDK 能力清单"] --> Agent
  Agent --> Draft["草稿 · 校验和模拟"]
  JSON["导入 JSON"] --> Draft
  Draft --> Review["房主预览确认"]
  Review --> Runtime["每房一个 RoomRuntime"]
  Runtime --> Clients["同步本房玩家"]
  Clients -->|移动与交互| Runtime
```

| 想做什么 | 从这里开始 |
| --- | --- |
| 理解 18 个事件、30 个动作和能力边界 | [框架架构](guides/OpenGameFramework.md) · [能力清单](server/extensions/capabilities.py) |
| 编写或修改作品 | [创作指南](guides/extensions.md) · [SDK 示例、世界定义和补丁](schemas/dream/) |
| 接入 AI 助手 | [对话](server/extensions/conversation.py) · [模型传输](server/extensions/provider.py) · [编辑指令](server/extensions/compose.py) |
| 复用服务器逻辑 | [参考宿主](server/app.py) · [房间适配器](server/extensions/bridge.py) · [运行时](server/extensions/runtime.py) · [规则解释器](server/extensions/logic.py) |
| 接入自己的场景 | [Three.js 适配器](site/dream-adapter.js) · [地图数据检查](tools/check-map.py) |

## 使用边界

- 参考宿主仅用于本地开发，绑定 `127.0.0.1:8080`。所有成员需管理员登录，只有房主能编辑与发布。会话在内存中保留 8 小时。正式部署需接入自己的身份、网络、移动校验与运维系统。
- 房间共享服务进程，独立保存规则、实体、对话、计时器和历史。脚本使用受限 JSON，执行预算和白名单由服务器检查。当前没有每房独立的进程或硬内存上限。
- 空房暂停，约 10 分钟后回收。进程重启会清空对局。发布记录存入本地 SQLite。创作台默认勾选「保存场景变更前后对照图」，发布前可以取消勾选。长期保存作品请导出 JSON。诊断文件与数据库不要加入 Git。
- 当前地图目录按珠海一中示例加载。替换地图需要适配空间语义、烘焙数据和客户端模型。后续方向见[演进计划](guides/OpenGameFramework.md#后续方向)。

## 回归测试

安装上述依赖后从根目录运行。测试使用临时服务和模拟响应，无需在线模型凭据。

```sh
python tools/check-map.py
python -m unittest discover -s tests -q
npm test
```

## 许可与来源

框架代码沿用本仓库的 [MIT 许可证](LICENSE)。珠海一中示例数据来自 [revalue-o/zh1z-campus](https://github.com/revalue-o/zh1z-campus)，适用[原始许可](maps/zh1z/LICENSE)及[地图数据说明](guides/maps.md#数据来源)。浏览器演示通过 npm 安装 [Three.js](https://threejs.org/)。
