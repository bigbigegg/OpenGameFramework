# 地图接入与校验

框架随附珠海一中的只读示例数据。运行示例、测试规则和查询空间时无需下载校园模型。要显示真实场景，宿主还需提供匹配的 3D 模型、碰撞处理和玩家坐标。当前代码按单张地图加载，替换文件后需重启服务。

## 先检查数据

在仓库根目录运行以下命令。

```sh
python3 -B tools/check-map.py
```

示例包含 12 栋楼的 206 个室内空间、816 个室内出生点、24 个室外地标和 35 栋可独立起飞的建筑。检查器核对室内定位、出生点的地面与净空、室外导航网格长度、每个地标附近的 10 个可用出生点、建筑名称和网格归属。最后输出的 `mapRevision` 是室内目录的 Git blob 标识，用于 WorldSpec。它不覆盖建筑目录、碰撞数据或场景模型。

## 宿主需要提供什么

采用米制世界坐标 `[x, y, z]`，Y 向上，Z 正向朝南。玩家坐标取脚底点。建筑编号为字符串，脚本的楼层和房间序号为整数，房间按楼层列表从 1 编号。

| 文件 | 用途与约定 |
| --- | --- |
| [室内目录](../maps/zh1z/world.json) | 按建筑编号和楼层列出旋转矩形。每间记录入口、中心、弧度角、宽深、类型和最多四个出生点。房间顺序影响旧脚本的引用 |
| [建筑目录](../site/dream-buildings.json) | 每栋独立建筑带 `pivot`、`size`、`yaw` 和场景根节点名 `roots`。部分跨楼网格需要按 `part` 分割。客户端负责隐藏和恢复实体与碰撞 |
| [室内几何](../server/defense_geometry.bin.gz) | [几何查询](../server/defense_geometry.py)读取支撑面和遮挡位图。水平间隔 0.5 米，垂直间隔 0.25 米，高度范围为 0 到 48 米，不含 48 米 |
| [室外地标](../maps/zh1z/landmarks.json) | 地名对应近似的 `[x,z]`。服务器在连通网格上选取落点和出生点，路线按顺序连接地标 |
| [室外网格](../server/nav_grid.json) | 提供 `minX`、`minZ`、`cell`、`cols`、`rows` 和 Base64 编码的 `bits`。索引为 `x列 × rows + z行`，每字节从低位开始，1 表示可行走 |

两套建筑目录可以不同。例如图书馆有独立楼体，适合起飞，但尚无室内任务区域。更换地图时也需要调整 [world.py](../server/extensions/world.py) 的地标、创作提示、客户端的选取逻辑、示例脚本和地图相关测试。新增室内数据后先检查引用的房间编号，再更新 WorldSpec 里的 `metadata.mapRevision`。

室外规则可以通过 `logic.compile_script(script, terrain=adapter)` 接入另一套几何数据。[MapAdapter](../server/extensions/navigation.py) 提供地标定位、沿途寻路、出生点分配和视线检查。参考[跨地图测试](../tests/test_dream_entities.py)可在不改规则的情况下切换这些查询。默认寻路实现使用 1 米网格，替换地图时应同时更新地标目录和对话上下文。

## 重新生成示例数据

只有重建数据时才需要准备与示例版本匹配的原始校园 GLB 和房间导航数据。这些源资产由宿主提供。下列命令会覆盖同名产物，请在独立工作目录执行。

```sh
node tools/bake-defense-geometry.cjs /path/to/campus.glb
python3 -B tools/bake-world.py /path/to/rooms.json
python3 -B tools/bake-dream-buildings.py /path/to/campus.glb
python3 -B tools/check-map.py
```

先生成几何，室内出生点会依赖该结果。GLB 可为原始文件或 gzip 压缩文件。房间输入可以直接使用上游的房间数组，也可以传入内含 `var B1=` 数组的原宿主 JS 文件。室外网格由宿主单独导出，不在上述工具的生成范围内。

工具针对示例的平铺节点、图层及楼体命名编写。新场景需要适配 [几何过滤](../tools/bake-defense-geometry.cjs)、[室内数据转换](../tools/bake-world.py)和[楼体划分](../tools/bake-dream-buildings.py)。校验通过后，还需在宿主中核对入室判定、穿墙遮挡、楼顶占用、起飞后的空地碰撞与召回。

## 数据来源

珠海一中示例基于 [revalue-o/zh1z-campus](https://github.com/revalue-o/zh1z-campus)，保留[上游 MIT 许可](../maps/zh1z/LICENSE)。涉及 OpenStreetMap 的底图数据归 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 所有，相关衍生地图数据遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。示例仅用于游戏，不能用于现实导航。
