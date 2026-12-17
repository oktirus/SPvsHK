# 生图增强 / Image Enhancement

一个面向 Codex 的高控制视觉生成 Skill。它把生图任务从“一次性提示词”改造成可检查的专业生产流程：

`设计推理 → 结构合同 → 专项工作流 → 渲染 → 质量检查 → 局部修正`

它关注的不只是清晰度，还包括结构准确、语义合理、版式一致、文字可读、线条连续、材质干净，以及对常见“AI 味”的系统控制。

## 适用范围

- PPT、商业演示、视觉报告和信息图
- UI、网页视觉、Dashboard 和文化主题界面
- 展览、建筑、室内与空间效果图
- 插画、文化遗产场景、概念艺术
- 地图、GIS、技术图、架构图和数据可视化
- 图标、游戏资产、科技视觉元素
- 参考图拆解、局部修正和生成瑕疵清理

## 核心原则

- 先解决结构和信息逻辑，再处理材质、光影和清晰度。
- 细节来自准确结构，而不是颗粒、噪点和随机微纹理。
- 多页演示先建立统一设计系统和逐页规格，再开始生成。
- UI、地图、图表和演示页面必须保护文字、边界、线条与业务含义。
- 修图时明确“保持什么不变”和“只修改什么”。
- 禁止通过全局模糊、全局降噪或过度锐化掩盖结构错误。

## 安装

将仓库克隆到 Codex Skills 目录：

```powershell
git clone https://github.com/liuzhe-blender/image-enhancement.git "$env:USERPROFILE\.codex\skills\image-enhancement"
```

重新打开 Codex 后即可使用。

## 触发方式

可以显式触发：

```text
使用 $image-enhancement 生成一张高端商业演示封面……
```

也可以直接说：

```text
使用生图增强，根据这段文案生成一张干净、无颗粒、结构准确的视觉图片。
```

当任务明显属于高控制视觉生成、参考图修正、多页演示、UI、地图或展览效果图时，Codex 也可以自动选择该 Skill。

## 多页 PPT 工作流

多页演示由 `references/presentation-design.md` 控制，基本流程是：

1. 建立 `PRESENTATION_DESIGN_SYSTEM`。
2. 编辑源内容，确保一页一个核心结论。
3. 为每页建立 `PAGE_SPEC`。
4. 按小批次生成，并进行跨页一致性检查。
5. 创建缩略图总览，检查整套节奏和风格漂移。

示例清单位于：

```text
examples/presentation-manifest.example.json
```

校验命令：

```powershell
py scripts/validate_presentation_spec.py examples/presentation-manifest.example.json
```

生成缩略图总览：

```powershell
py scripts/build_contact_sheet.py --input-dir rendered-slides --output contact-sheet.png --columns 5
```

## 文件结构

```text
image-enhancement/
├─ SKILL.md
├─ agents/
│  └─ openai.yaml
├─ references/
│  ├─ design-reasoning.md
│  ├─ presentation-design.md
│  ├─ ui-generation.md
│  ├─ cultural-ui.md
│  ├─ exhibition-rendering.md
│  ├─ illustration.md
│  ├─ concept-art.md
│  ├─ asset-design.md
│  ├─ map-gis.md
│  ├─ text-rendering.md
│  ├─ reference-analysis.md
│  ├─ image-cleanup.md
│  └─ quality-gate.md
├─ examples/
└─ scripts/
```

## 质量目标

默认检查并避免：

- 噪点、颗粒、胶片质感和随机污渍
- 脏渐变、涂抹感、云雾色斑和压缩杂色
- 光晕、泛光、HDR、镜头光斑和锐化白边
- 断裂线条、重复元素、错误结构和伪文字
- 无意义装饰、随机符号和没有业务逻辑的数据
- 多页演示中的字体、间距、组件和图表风格漂移

背景可以是纯色、渐变、材质或风景；要求是有意设计、连续、干净，而不是一律做成纯色。

## License

[MIT](LICENSE)

