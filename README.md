# OpenGameFramework

**简体中文** | [English](README.en.md)

**让玩家用对话改变一局游戏的规则。**

OpenGameFramework（OGF）给多人游戏提供一套可组合的规则和房间运行时。开发者接入地图、角色和交互能力，房主告诉 AI 助手「小愿」想怎么玩。小愿生成草稿，房主确认后，全房玩家一起进入新玩法。服务器负责计时、判定和同步，游玩时无需持续调用模型。

**同一张地图，可以玩出什么？** 一间房里，玩家把手册送到目的地，天空开始下雪。另一间房里，两队各守一座水晶，每 30 秒沿三条路线派兵。两间房可以同时运行，互不影响。仓库用珠海一中演示，接入其他游戏时可替换[地图数据](guides/maps.md)和[客户端场景](guides/client.md)。

[启动本地演示](#启动本地演示) · [直接试玩](#直接试玩) · [和小愿一起改规则](#和小愿一起改规则) · [接入自己的游戏](#接入自己的游戏)

## 实机演示 · 让图书馆变成机器人飞走

[![图书馆变形成机器人，悬在校园上空](examples/media/dream-campus.jpg)](examples/media/dream-campus.mp4?raw=true)

[▶ 观看完整演示（1 分钟 · MP4 · 6 MB）](examples/media/dream-campus.mp4?raw=true) · 视频录自完整校园游戏的「造梦师」模式。仓库自带的浏览器演示用简化楼体呈现相同的变形和起飞过程。

## 启动本地演示

第一次体验无需模型账号。准备 Python 3.9+（推荐 3.11）、Node.js 22+ 和支持 WebGL 2 的浏览器。在 Bash 或 Zsh 运行以下命令，按提示设置本机管理员密码，输入时不会显示字符。

```sh
git clone https://github.com/bigbigegg/OpenGameFramework.git
cd OpenGameFramework
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements.txt
npm ci
export OGF_ADMIN_PASSWORD="$(python -c 'from getpass import getpass; print(getpass("设置本机管理员密码: "))')"
python -m server.app
```

1. 打开 [本机演示](http://127.0.0.1:8080/)，输入密码，房间号留空，点 **创建梦境**。想和队友一起试，建房前勾选「允许其他管理员加入新房间」。
2. 按 **F2** 或点 **找小愿**，展开 **手动工具**，选择「图书馆」，点 **预览整栋变形起飞**。此时只有房主能看到草稿。
3. 确认大家都在楼外，点 **确认发布到当前房间**。创作台会自动收起，图书馆在约 16 秒内组装成机器人并升空，原址保持空地。如果镜头没切换，点 **跟拍起飞**。
4. 等大家离开原址，按 **F2** 再打开手动工具，点 **预览召回图书馆** 并确认发布，楼体就会回来。

本地联机可以在同一台电脑上另开浏览器窗口，登录后输入房主界面显示的六位房间号。用 **WASD** 移动，按住鼠标左键拖动环视，靠近交互点时按住 **G**。用完后在终端按 Ctrl+C 停服，再执行 `unset OGF_ADMIN_PASSWORD`。

## 直接试玩

在新房间按 **F2 → 梦境清单 → 导入 JSON**，粘贴下面的内容，点 **生成预览 → 确认发布到当前房间**。

```json
{
  "sdk": "2",
  "title": "夜雪",
  "vars": {},
  "rules": [{
    "when": "room.start",
    "actions": [{"type": "atmosphere", "light": "night", "weather": "snow"}]
  }]
}
```

**发布后按 Esc 回到场景，能看到夜空和飘落的雪花。** 再导入一次，把 `snow` 改成 `fireflies`。预览时房间里还在下雪，确认发布后才会出现萤火虫。在创作台点 **回滚至 v1** 可以恢复夜雪。

打开下表中的文件，复制完整 JSON，按同样的步骤导入。建议每个示例用一间新房体验。

| 示例 | 怎么玩 | 你会看到什么 |
| --- | --- | --- |
| [三人编舞](examples/ensemble.sdk.json) | 在空地发布，移到侧面观察三个机器人 | 它们交替抬臂、点头，依次晚半秒开始。120 BPM 下每 8 拍循环一次，共 4 秒 |
| [合作交付](docs/verification/courier.json) | 在胜券广场按住 G 1 秒捡起手册，走到双塔棕榈道按住 G 2 秒放下 | 队友收到拾取广播，交付后全房飘雪，挑战完成 |
| [防御塔](docs/verification/projectile.json) | 进入塔的 18 米射程，发射后横向移动 | 炮弹飞向开火时的落点。命中扣 8 点生命，及时离开落点就能躲开 |
| [三路对战](examples/lanes.sdk.json) | 每队最多 5 人，沿路线推进，摧毁敌方水晶 | 双方开局每路各派 2 个单位，每 30 秒尝试增援。单位满员时跳过该批 |
| [双点攻防](docs/verification/rounds.json) | 双方各至少 1 人。进攻方在任一目标点按住 G 3 秒部署核心，防守方可用 5 秒解除 | 部署后开始 40 秒倒计时。松开或走开会中断操作，每轮结算比分，先得 3 分获胜 |

对战中玩家控制走位，服务器按阵营、射程和视线自动判定攻击。目前没有手动瞄准射击或对局中转换阵营。示例文件仅供手动导入和测试，小愿不会按关键词加载它们。

## 和小愿一起改规则

自由创作需要接入对话模型。使用默认服务时，把 DeepSeek API 密钥单独存为仓库外的单行文件，仅允许服务账号读取。停止本地服务后，在同一终端运行以下命令，把路径换成实际文件位置。**重启会清空房间，先用「梦境清单 → 复制脚本」保存要保留的作品。**

```sh
export WORLD_AGENT_KEY_FILE="$HOME/.config/ogf/deepseek.key"
python -m server.app
```

重新建房，按 **F2**，确认输入框下方显示 **AI 对话**。如果仍显示「小愿 · 本地对话」，请检查文件路径和[服务配置](guides/extensions.md#服务端配置与隔离)。本地对话只支持部分指令，仍可导入上面的所有作品。

### 让三个机器人错拍跳舞

在空房输入第一条愿望，按 **Enter** 发送。

> 在我面前横排放三个相同的原创小机器人，彼此间隔 3 米。按 120 BPM 跳八拍机械舞，依次晚半秒开始，循环播放。双脚站稳，手臂交替向外抬起，头跟着点两下。

在草稿里切换机器人，拖动「动作预览」检查姿势。确认发布后，留在同一间房继续说。

> 保留这三个小机器人的造型、位置和八拍动作，把节拍改成 96 BPM，相邻的仍然相差半秒。

**核对变化**　单轮时长应从 4 秒变成 5 秒，三个机器人的起始延迟仍为 0、0.5、1 秒。小愿会参考当前作品和对话上下文。每次生成的造型和动作可能不同，可以继续追改，等预览符合预期再发布。也可以双击场景指定「这里」或选中造物后说「把它改成蓝色」。

### 把同一张地图变成三路战场

另开一间房，试试用一句话定义队伍、路线和胜负条件。

> 东门和西门各放一座可摧毁的水晶当基地。每队 5 人，在己方基地出生。沿三条不同的路线，开局和之后每 30 秒双方每路各派 2 个小兵。玩家和小兵自动攻击敌人，摧毁对方水晶就赢。

核对草稿中的三条路线、两队出生点和两个获胜条件。再说「把两座水晶的生命值改为 735，保留路线和出兵间隔」。可以对照[三路对战的完整规则](examples/lanes.sdk.json)，看看阵营、路线、计时器和摧毁事件如何组合成一局游戏。

### 其他模型与配音

如需兼容接口，同时设置 `WORLD_AGENT_URL`（完整的 Chat Completions 地址）和 `WORLD_AGENT_MODEL`，按需另设 `WORLD_AGENT_KEY`。自定义接口不会继承默认服务的密钥。配音可另设 `WORLD_VOICE_KEY_FILE`。对话服务会收到愿望、近期消息、世界设定、相关创作记录、作品和必要的场景信息，配音服务会收到台词。两者都可能产生费用。

## 接入自己的游戏

安装 Python 依赖后，在仓库根目录执行 `python -m examples.stars`，无需启动网页。程序依次模拟进入 1、2、1、3 号办公室。终端会显示向导人数为 5，探索进度依次为 **1/3 → 2/3 → 2/3 → 3/3**，第三间不同的办公室触发金色星雨。最后程序会停用玩法并回滚，检查完成进度是否保留。

[示例代码](examples/stars.py)展示了宿主如何把玩家移动交给 [RoomRuntime](server/extensions/runtime.py)。每个房间创建一个实例，用 `builder.validate()` 校验[规则](examples/stars.sdk.json)，用 `activate()` 启用。将玩家移动通过 `enqueue()` 入队，在游戏循环中调用 `tick()`，再把 `snapshot()` 返回的状态同步给本房客户端。浏览器宿主的接入步骤见[客户端指南](guides/client.md)。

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
