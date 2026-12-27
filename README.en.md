# OpenGameFramework

[简体中文](README.md) | **English**

**Turn an idea into multiplayer gameplay you can run, edit, and roll back.**

OpenGameFramework (OGF) is an AI-native framework for building game worlds. The room owner points at something in the game and tells the assistant what should happen. The assistant drafts rules using the map, the room’s existing rules, and the Game SDK. Once the owner approves the draft, the server updates that room for everyone in it. The server handles events and timers, so gameplay can continue without further model calls.

This repository contains the Python runtime, AI authoring service, browser components, multiplayer reference server, map tools, and examples extracted from the Dream Architect (造梦师) game mode. You can run the first example offline without a model account.

## Gameplay demo · A library turns into a robot and takes off

The room owner points a wand at the library and asks the AI assistant to turn it into a robot and make it fly. Once the owner publishes the change, the building assembles into a robot and lifts off. Later, the owner places a 10-meter-tall character on campus and adds four companions nearby.

[![The library transformed into a robot hovering over campus](examples/media/dream-campus.jpg)](examples/media/dream-campus.mp4?raw=true)

[▶ View the full video (1 min · MP4 · 6 MB)](examples/media/dream-campus.mp4?raw=true) · Recorded in Dream Architect mode in the full campus game.

## One Map. Infinite Games.

If you’ve played CrossFire (CF), you may know modes like Elimination, Team Deathmatch, Ghost Mode, and Mutation Mode. Imagine keeping the same map while **the room owner and AI decide together how to play and what it takes to win.**

Developers typically design multiplayer modes in advance. OGF’s goal is to let developers expose building blocks such as teams, damage, respawning, and scoring so that room owners can combine them through conversation. Here’s how one owner might change the rules between matches in the same room.

| What the owner says | How the game changes |
| --- | --- |
| “Split us into red and blue teams. Respawn players after three seconds. First team to 100 kills wins.” | **Team Deathmatch.** Both teams race to reach the score limit. |
| “Keep the teams, but give everyone one life per round. Wipe out the other team to win the round. Best of five.” | **Elimination.** Both the respawn rules and the win condition change. |
| “Drop the teams. Pick one player at random to start infected. Anyone the infected touch joins their side. If any humans survive five minutes, the humans win.” | **Infection survival.** Players switch sides during the match, and survival decides the outcome. |

The owner could even borrow an idea from a MOBA like League of Legends and turn the campus into a battlefield.

> “Make the two school gates our bases. Send a wave of minions down each of three lanes every 30 seconds. Five players per team. Destroy the other base to win.”

**Try the three-lane match today.** In the local demo, press F2, open **梦境清单 → 导入 JSON** (World inventory → Import JSON), paste the [three-lane example](examples/lanes.sdk.json), and publish. Each side has five seats and starts with six units. A timer attempts to reinforce each lane every 30 seconds. Players control movement, the server resolves attacks automatically, and destroying the opposing crystal wins the match. Manual aiming and mid-match team changes still require additional support.

You can also import [a projectile tower](docs/verification/projectile.json), [a cooperative delivery](docs/verification/courier.json), [a two-site round game](docs/verification/rounds.json), or [three synchronized performers](examples/ensemble.sdk.json). Edit the landmarks, interaction times, round outcomes, or joint keyframes and preview the changes. All examples use SDK 2. Loading one is an explicit import, independent of AI authoring.

## Run your first world

Use Python 3.9 or later. We recommend Python 3.11. The commands below use Bash or Zsh.

```sh
git clone https://github.com/bigbigegg/OpenGameFramework.git
cd OpenGameFramework
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements.txt
python -m examples.stars
```

[Golden Star Shower](examples/stars.sdk.json) uses two rules. When a player enters a first-floor office in Houde Building 1, five guides appear and the team starts an exploration quest. When the team reaches its third distinct office, night falls and golden stars rain down. The [example program](examples/stars.py) visits offices 1, 2, 1, and 3 to verify that repeat visits do not count twice. It then disables the rules and rolls back to verify that the completed quest is restored.

## Run the local demo

Keep the Python environment active. The demo requires Node.js 22+ and a browser with WebGL 2 support. The password prompt hides your input and keeps the password out of your shell history.

```sh
npm ci
export OGF_ADMIN_PASSWORD="$(python -c 'from getpass import getpass; print(getpass("Set a local admin password: "))')"
python -m server.app
```

The demo interface and linked guides are currently in Chinese.

1. Open the [local demo](http://127.0.0.1:8080/), enter the password you just set, leave the room number blank, and click **创建梦境** (Create room).
2. Press **F2** to open the studio. Expand **手动工具** (Manual tools) and preview an example. To load your own work, choose **梦境清单 → 导入 JSON** (World inventory → Import JSON).
3. Click **确认发布到当前房间** (Publish to this room). Press **Esc** to return to the scene and see the result.
4. Press Ctrl+C in the terminal to stop the server. Run `unset OGF_ADMIN_PASSWORD` to clear the password from the current shell.

The demo uses a simplified scene. The original game supplies the full campus GLB, lobby, other game modes, and administration dashboard. To integrate OGF into your game, see the [client guide](guides/client.md) and [map guide](guides/maps.md).

### Optional AI services

OGF does not search your machine for credentials. Set the relevant environment variables before starting the server. Keep key files outside the repository and static directories, and grant read access only to the service account.

| Environment variable | Purpose |
| --- | --- |
| `WORLD_AGENT_KEY_FILE` | Path to the key file for the default chat service |
| `WORLD_AGENT_URL` and `WORLD_AGENT_MODEL` | Select a compatible chat endpoint and model. Set `WORLD_AGENT_KEY` separately if required. Custom endpoints never receive the default service’s key file credentials. |
| `WORLD_VOICE_KEY_FILE` | Path to the key file for optional character speech synthesis |

The chat service receives the request, recent messages, the world brief, selected edit history, the current work, and relevant scene context. The speech service receives dialogue lines. Both services may incur charges. See [service configuration and data handling](guides/extensions.md#服务端配置与隔离).

## How a request becomes gameplay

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
