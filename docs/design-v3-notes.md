# HealthHub Sprint 2 · UI v3 —— 把真实照片融进 v2 的纸感体系

时间：2026-12-19 · 在 v2「paper-cut sunrise」上继续

- 总板：`sprint2_ui_concept_v3_board.png`
- 单屏：`screens/v3_01_today.png` … `screens/v3_06_states.png`
- v2 → v3 首页对比：`home_v2_vs_v3.png`
- 源文件：`sprint2_ui_concept_v3.html` + `photos/`（本地相对路径，html 要跟 photos 一起拷）

## 选图：先看 25 张候选，再定 3 张

`photos/candidates/`（25 张：10 hero + 8 workout + 7 meal）、`photos/cand_*.png` 三张候选板、
`photos/hero_wide_crops_center.png`（把候选按 350×182 hero 比例裁过之后的样子）。
做法：`web_search` 找 Unsplash 图片 → `images.unsplash.com` 下 1000px 预览 → 做拼图比较 → 才定。

### 最终只用 3 张，每张都有理由

| 位置 | 选图 | 为什么是它 | 来源 |
|---|---|---|---|
| 首页 hero | `hero_sunrise.jpg`（雾里橙金日出 + 层叠山脊，竖构图取中段） | 它的暖橙-浅金正好就是 v2 的 sunset 渐变（`#FFD79A→#F3776B`），山脊层次的「层」也和 v2 剪纸山丘同构；没有人物/杂物，叠字干净 | [Unsplash — Sunrise over misty mountains with warm orange sky](https://unsplash.com/photos/sunrise-over-misty-mountains-with-warm-orange-sky-hwLI8K9zcq0) |
| Workout 磁贴 | `workout_shoe.jpg`（姜黄灯芯绒上的棕色训练鞋） | 芥末金/棕和暖纸、lime 属于同一色温，不抢主色；有「准备开跑」的感觉 | Unsplash `photo-1549298916-b41d501d3772` |
| Meals 磁贴 | `meal_bowl.jpg`（白底上的彩蔬鸡肉碗） | 白底让渐变纱罩过渡自然；彩色食材很提气但面积小，只做点缀 | Unsplash `photo-1546069901-ba9599a7e63c` |

### 被淘汰的（避免为找图而找图）

- 红色 Nike 鞋 (`photo-1542291026-…`)：太红，冲掉 lime 主行动色。
- 蓝色跑者剪影、深蓝城市跑 (`…1552674605` / `…1571008887538`)：冷蓝，和暖纸/橙日出打架。
- 健身房杠铃：偏暗、偏重，不像「今天开始一点点」。
- 深色木桌饭碗 / 深色盘：太「餐厅美食照」，放到小磁贴上糊成一团。
- 湖景、森林、岩石山：好看但和「日常日出」情绪不对位（前 25 张里只有 3 张过线）。

## 照片怎么「融进整体」的（不是硬贴）

1. **hero**：整张图作 `object-fit:cover; object-position:50% 50%` 的底；上面压一层从左到右的奶油纱
   `rgba(255,246,228,.96) → 0`（前 32% 强，55% 就放完）。左边留给墨绿字的对比度，右边保留真实的天光太阳。
2. **两张磁贴**：照片铺底；左边各加同色系渐变纱罩——Workout 用淡 lime `rgba(238,246,204,…)`，Meals 用淡奶油 `rgba(255,244,228,…)`；
   `object-position` 分别 54%/50%，保证鞋和碗的主体在右半边露出来。字和 ↗ 圆点提到 z-index:3。
3. **色温一致**：三张都偏暖/白底，饱和度低；只占首页 hero 与两个小磁贴——其余 5 屏一点照片都不加。
4. **其它 v2 体系全部不动**：Georgia 衬线字、斜体数字、分段进度条、goal-day chips、五态句子。

## 素材许可

三张均来自 Unsplash（Unsplash License：免费可商用，无需逐个申请许可；归属信息这里已记）。
正式交作业/展示时如果把图放进 repo，可在 README 或设计说明里附上上面这条来源链接。

## 下一步

v3 的 `sprint2_ui_concept_v3.html` 是可直接跑的静态高保真稿（打开就是 6 屏总板）。
若方向过：把 `heroImg` / `photoimg` 的 CSS 拿掉就回到 v2 的纯 SVG 版本，随时可切换。
