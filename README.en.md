# OpenGameFramework

[简体中文](README.md) | **English**

**Let players change the rules of a multiplayer game through conversation.**

OpenGameFramework (OGF) provides a rule system and a runtime for each room. Developers connect their map, characters, and interactions. The room owner tells the AI assistant, Xiaoyuan (小愿), how the game should work. The assistant drafts rules for the owner to review. Once published, the rules apply to everyone in the room. The server runs timers, resolves events, and synchronizes players without further model calls.

**What can you play on one map?** In one room, players deliver a handbook and trigger a snowfall. In another, two teams defend crystals and send units down three lanes every 30 seconds. Both rooms can run at the same time, independently. This repository uses Zhuhai No. 1 High School as its sample setting. You can supply your own [map data](guides/maps.md) and [client scene](guides/client.md).

[Start the demo](#start-the-demo) · [Try the examples](#try-the-examples) · [Create with AI](#create-with-ai) · [Integrate OGF](#integrate-ogf)

## Gameplay demo · A library turns into a robot and takes off

[![The library transformed into a robot hovering over campus](examples/media/dream-campus.jpg)](examples/media/dream-campus.mp4?raw=true)

[▶ Watch the full demo (1 min · MP4 · 6 MB)](examples/media/dream-campus.mp4?raw=true) · Recorded in Dream Architect mode in the full campus game. The browser demo in this repository uses simplified buildings for the same transformation and takeoff.

## Start the demo

You can try it without a model account. Use Python 3.9+ (3.11 recommended), Node.js 22+, and a WebGL 2 browser. Run these commands in Bash or Zsh. The password prompt hides your input.

```sh
git clone https://github.com/bigbigegg/OpenGameFramework.git
cd OpenGameFramework
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements.txt
npm ci
export OGF_ADMIN_PASSWORD="$(python -c 'from getpass import getpass; print(getpass("Set a local admin password: "))')"
python -m server.app
```

The interface and detailed guides are in Chinese. The steps below include the labels you will see.

1. Open the [local demo](http://127.0.0.1:8080/), enter your password, leave the room number blank, and click **创建梦境** (Create room). To invite a second player, check **允许其他管理员加入新房间** before creating the room.
2. Press **F2** or click **找小愿** to open the studio. Expand **手动工具** (Manual tools), select **图书馆** (Library), and click **预览整栋变形起飞** (Preview takeoff). Only the owner sees the draft.
3. Have everyone step clear of the building. Click **确认发布到当前房间** (Publish to this room). The studio closes automatically. The library assembles into a robot and lifts off over about 16 seconds, leaving the site empty. If the camera stays put, click **跟拍起飞** (Follow takeoff).
4. Once everyone is clear of the site, press **F2**, reopen Manual tools, click **预览召回图书馆** (Preview recall), and publish again to bring the library back.

To try multiplayer locally, sign in from another browser window on the same computer and enter the six-digit room number shown to the owner. Use **WASD** to move, drag with the left mouse button to look around, and hold **G** to interact when prompted. To stop the server, press Ctrl+C in the terminal and run `unset OGF_ADMIN_PASSWORD`.

## Try the examples

In a new room, press **F2**, choose **梦境清单 → 导入 JSON** (World inventory → Import JSON), and paste the following rule. Click **生成预览** (Generate preview), then **确认发布到当前房间** (Publish).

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

**Press Esc to return to the scene. Night has fallen and snow is drifting down.** Import the same rule again, changing `snow` to `fireflies`. The snow continues during preview. Only after you publish do fireflies appear. In the studio, click **回滚至 v1** (Roll back to v1) to restore the snow.

For each example below, open the linked file, copy the entire JSON document, and follow the same import steps. Try each in a fresh room.

| Example | What to do | What happens |
| --- | --- | --- |
| [Three dancers](examples/ensemble.sdk.json) | Publish in an open area and step to one side to see all three robots. | They alternate arm raises and nod, starting half a second apart. Eight beats at 120 BPM make a four-second loop. |
| [Cooperative delivery](docs/verification/courier.json) | Hold G for one second at 胜券广场 to collect the handbook. Hold G for two seconds at 双塔棕榈道 to deliver it. | Teammates see a pickup notice. Delivery triggers snowfall and completes the challenge. |
| [Projectile tower](docs/verification/projectile.json) | Enter the tower’s 18 m range, then move sideways after it fires. | The shot travels to your position at launch. A hit costs 8 HP. Move clear of the impact area to dodge. |
| [Three-lane match](examples/lanes.sdk.json) | Join a team of up to five players, push down a lane, and destroy the enemy crystal. | Each side starts with two units per lane. Reinforcements are attempted every 30 seconds, subject to unit limits. |
| [Two-site round game](docs/verification/rounds.json) | Bring at least one player per side. Attackers hold G for three seconds to deploy the core at either site. Defenders need five seconds to disarm it. | Deployment starts a 40-second countdown. Moving away or releasing G interrupts the action. The first team to win three rounds wins the match. |

Players control movement. The server handles attacks automatically based on faction, range, and line of sight. Manual aiming and switching teams mid-match are currently unsupported. The example files are for explicit imports and tests. The assistant does not load them based on keywords.

## Create with AI

Free-form authoring requires a chat model. To use the default provider, store your DeepSeek API key in a single-line file outside the repository, readable only by the service account. **Restarting clears live rooms.** Save any work you want to keep with **梦境清单 → 复制脚本** (Copy script). Stop the server and run the following commands in the same shell, substituting your file path.

```sh
export WORLD_AGENT_KEY_FILE="$HOME/.config/ogf/deepseek.key"
python -m server.app
```

Create a new room and press **F2**. Look for **AI 对话** (AI chat) below the input. If you see **小愿 · 本地对话** (Local chat), check the file path and [service configuration](guides/extensions.md#服务端配置与隔离). Local chat understands a limited set of commands. JSON imports still work.

### Choreograph three dancers

Type this request in an empty room and press **Enter** to send it.

> Place three identical original robots in a row in front of me, three meters apart. Give them an eight-beat dance at 120 BPM. Start each robot half a second after the previous one and loop the dance. Keep their feet planted, alternate outward arm raises, and nod twice.

Switch between robots in the draft and drag **动作预览** (Motion preview) to check their poses. Publish, then continue in the same room.

> Keep the three robots, their positions, and the eight-beat choreography. Change the tempo to 96 BPM and keep the starts half a second apart.

**Check the result.** The loop should now take five seconds instead of four. The start delays should still be 0, 0.5, and 1 second. The assistant uses the current work and conversation history. Generated designs can vary, so refine the draft before publishing. You can also double-click a location or object to give context to words like “here” or “it.”

### Turn the same map into a three-lane battlefield

Open another room and describe the teams, routes, and win condition together.

> Put a destructible crystal at each of the east and west gates. Give each team five seats and spawn players near their own crystal. Send two units from each side down each of three different lanes at the start and every 30 seconds thereafter. Players and units attack enemies automatically. Destroy the opposing crystal to win.

Check the three routes, both spawn locations, and both victory conditions in the draft. Then ask, “Set both crystals to 735 HP. Keep the routes and the spawn interval.” Compare the draft with the [complete three-lane rules](examples/lanes.sdk.json) to see how factions, routes, timers, and destruction events work together.

### Other providers and speech

For a compatible provider, set both `WORLD_AGENT_URL` (the full Chat Completions URL) and `WORLD_AGENT_MODEL`. Set `WORLD_AGENT_KEY` separately if required. A custom endpoint never inherits the default key file. Optional speech synthesis uses `WORLD_VOICE_KEY_FILE`. Chat requests include your prompt, recent messages, world brief, selected edit history, current work, and relevant scene context. Speech requests include dialogue lines. Both services may incur charges.

## Integrate OGF

To try just the Python runtime, run `python -m examples.stars` from the repository root after installing the Python dependencies. No browser is required. The program simulates visits to offices 1, 2, 1, and 3. The terminal reports five guides and shows progress moving through **1/3 → 2/3 → 2/3 → 3/3**. The third distinct office triggers a golden star shower. The program then disables the rules and rolls back to verify that the completed quest is restored.

The [example code](examples/stars.py) shows how to send movement events to [RoomRuntime](server/extensions/runtime.py). Create one instance per room, validate the [rules](examples/stars.sdk.json) with `builder.validate()`, then call `activate()`. Queue movement with `enqueue()`, call `tick()` in the game loop, and send the state from `snapshot()` to clients in that room. See the [client guide](guides/client.md) for the browser integration.

```mermaid
flowchart LR
  Host["Room owner points and describes"] --> Agent["Assistant drafts or asks questions"]
  SDK["Map and SDK capabilities"] --> Agent
  Agent --> Draft["Validate and simulate"]
  JSON["Import JSON"] --> Draft
  Draft --> Review["Owner previews and approves"]
  Review --> Runtime["One RoomRuntime per room"]
  Runtime --> Clients["Sync players in the room"]
  Clients -->|Movement and interactions| Runtime
```

| Goal | Start here |
| --- | --- |
| Explore the 18 events, 30 actions, and their limits | [Architecture](guides/OpenGameFramework.md) · [Capability catalog](server/extensions/capabilities.py) |
| Write or edit rules | [Authoring guide](guides/extensions.md) · [SDK examples, world definitions, and patches](schemas/dream/) |
| Connect an AI assistant | [Conversation](server/extensions/conversation.py) · [Model transport](server/extensions/provider.py) · [Editing commands](server/extensions/compose.py) |
| Reuse the server logic | [Reference server](server/app.py) · [Room adapter](server/extensions/bridge.py) · [Runtime](server/extensions/runtime.py) · [Rule interpreter](server/extensions/logic.py) |
| Integrate your own scene | [Three.js adapter](site/dream-adapter.js) · [Map validator](tools/check-map.py) |

## Scope and limits

- **Access.** The reference server binds to `127.0.0.1:8080` for local development. Everyone must sign in as an administrator. Only the room owner can edit and publish. Sessions last eight hours in memory. Production deployments need their own authentication, networking, movement validation, and operations infrastructure.
- **Isolation.** Rooms share a server process. Each room has its own rules, entities, conversations, timers, and version history. The server interprets restricted JSON, checks allowed operations, and enforces execution budgets. Rooms have no separate processes or hard memory limits.
- **Persistence and privacy.** Empty rooms pause and expire after about ten minutes. Restarting the server clears live sessions. The server stores release records in local SQLite. Before-and-after scene captures are enabled by default. Uncheck **保存场景变更前后对照图** before publishing to disable them. Export JSON to keep your work. Keep diagnostic files and databases out of Git.
- **Maps.** The current catalogs use the Zhuhai No. 1 High School example. A new map requires corresponding spatial definitions, baked data, and client models. See the [roadmap](guides/OpenGameFramework.md#后续方向).

## Regression tests

After installing the dependencies above, run these commands from the repository root. Tests use temporary services and simulated responses, so you do not need model credentials.

```sh
python tools/check-map.py
python -m unittest discover -s tests -q
npm test
```

## License and credits

The framework code uses the repository’s [MIT license](LICENSE). The sample campus data comes from [revalue-o/zh1z-campus](https://github.com/revalue-o/zh1z-campus). See the [upstream license](maps/zh1z/LICENSE) and [map data attribution](guides/maps.md#数据来源). The browser demo installs [Three.js](https://threejs.org/) through npm.
