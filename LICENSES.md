# 第三方美术资源许可清单（LICENSES）

《金匠小铺》v0.6 美术定稿（方案 A · 现代珠宝精工工作室）：3D 道具、PBR 材质、环境贴图来自外部 **CC0 1.0（公共领域贡献）** 资源。
CC0 不要求署名，以下清单用于可研 6.4 / GATE 0「商用授权凭证」留档。

## Poly Haven（https://polyhaven.com ，全站 CC0 1.0）

| 用途 | 资产 ID | 名称 | 作者 | 许可 | 项目内文件 |
|---|---|---|---|---|---|
| 工作台（深灰钢制办公台） | metal_office_desk | Metal Office Desk | Ulan Cabanilla | CC0 | assets/models/metal_office_desk/ |
| 橙色摇臂台灯（主视觉暖光） | desk_lamp_arm_01 | Desk Lamp Arm 01 | Yann Kervran、Kuutti Siitonen | CC0 | assets/models/desk_lamp_arm_01/ |
| 熔金用现代丙烷喷枪 | propane_torch_02 | Propane Torch 02 | Divine | CC0 | assets/models/propane_torch_02/ |
| 锻打金工锤（熔金/锻打工序） | cross_pein_hammer | Cross Pein Hammer | Tics | CC0 | assets/models/cross_pein_hammer/ |
| 抛光布轮 PBR 贴图（粗亚麻，仅取法线/粗糙度） | rough_linen | Rough Linen | colormass（摄影）/ Rico Cilliers（处理） | CC0 | assets/textures/rough_linen_{diff,nor_gl,arm}_1k.jpg |
| 环境反射 HDRI | studio_small_03 | Studio Small 03 | Greg Zaal | CC0 | assets/hdri/studio_small_03_1k.hdr |

- 模型均为 1K glTF，来自 https://api.polyhaven.com/files/{id} 官方接口；作者取自 https://api.polyhaven.com/info/{id}。
- 许可说明：https://polyhaven.com/license （CC0，可商用、可修改、无需署名）。

## ambientCG（https://ambientcg.com ，全站 CC0 1.0）

| 用途 | 材质 ID | 名称 | 许可 | 项目内文件（各 1K-JPG：color / normal / roughness / metalness） |
|---|---|---|---|---|
| 抛光金 PBR：成品素圈手镯、桌面铸金锭、展示座边圈 | Metal048A | Metal 048 A（Polished Gold） | CC0 | assets/textures/acg_Metal048A/ |
| 拉丝金 PBR：边角料金片、金条表面法线细节、手镯内圈暗纹 | Metal048B | Metal 048 B（Brushed Gold） | CC0 | assets/textures/acg_Metal048B/ |

- 下载入口：https://ambientcg.com/get?file={id}_1K-JPG.zip ；仅保留 4 张 PBR 贴图（未引入模型/工程文件）。
- 许可说明：https://docs.ambientcg.com/license/ （CC0，可商用、可修改、无需署名）。

## 程序化自建（无第三方版权）

- 金条本体：96×24 参数化网格（squircle 圆角 + 枕边倒角 + 逐格温度/粗糙度数据驱动）。
- 成品素圈手镯环体、金粉收集盘与金粉小丘、边角料金片几何、铸金锭几何、深色工作垫、展示座。
- 工艺道具（程序化几何）：石墨模具（预热/浇铸）、过水冷却盆与粗坯、玛瑙刀（压光）、抛光布轮支架。
- 音效：WebAudio 实时合成；字体：系统字体。

## 代码库（vendor/，均为 MIT，仅列名）

- three.js r160（three.module.min.js）
- GLTFLoader / RGBELoader / BufferGeometryUtils（three.js examples/jsm，MIT）

## 已淘汰的旧资源（不再随包分发）

- Poly Haven：brass_blowtorch、vintage_oil_lamp、wooden_table_02、wooden_cutting_board、brass_pot_01、pliers（仅装饰已移除）、magnifying_glass_01（仅装饰已移除）
- OpenGameArt：gold.obj（https://opengameart.org/content/gold-bar）
- ambientCG：Metal009、Metal042A（已下载比对，未采用）

## 说明

1. 上述外部资源**仅通过本地 `vendor/` 加载器读取**，无运行时外网请求，单机离线可玩。
2. 全部外部资源加载失败/超时时，场景自动退回程序化占位道具与程序化冷灰环境图，不影响玩法与评分。