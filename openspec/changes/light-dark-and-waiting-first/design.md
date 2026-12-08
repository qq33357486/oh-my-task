# Design

任务夹在 `openspec/changes/light-dark-and-waiting-first/`，代码在 `app/`，命令都在 `app/` 下跑。需求见同目录的 `specs/`，为什么做见 proposal.md。

## Context

**现在的样子**（2026-12-09 读代码核实）：

- 入口页和使用说明共用 `app/src/landing/landing.css`：深色，底色 `#070b18`，品牌蓝 `#2f54eb → #85a5ff`。放大的做法是一个变量：`--u` 是「小样里的 1 像素」，等于 `min(100vw / 1280, 100vh / 720)`；读的文字用 `--b`，最多 2px。使用说明那一段（`.gd`，第 735 行起）自己又定义了一遍这三个变量，正文里引用了 67 处，滚动条颜色写死成 `#3d4666 #0b1024`；那一段里没有直接写 `vw`、`vh` 的尺寸（只有一处按容器宽度算的 `cqw`，不受放大影响）。
- 进了项目以后是 antd 默认的浅色：`app/src/main.tsx` 的 ConfigProvider 只设了 `colorPrimary: '#2f54eb'`；`app/src/index.css` 里写死了浅色（body `#f5f6f8`、页眉 `#fff` 等），第 12 行有 `min-height: 100vh`。
- `app/src/App.tsx`：`isBare(view)` 判断是不是入口页。一个 `useEffect` 在入口页时把根元素的 `colorScheme` 设成 `dark`、设 `scrollbarColor`、把 body 底色设成 `#070b18`，离开入口页时恢复。
- 页眉 `app/src/components/Header.tsx`：品牌、项目名（`.app-header__project`）、「有更新」「刷新」「使用说明」「切换目录 ▾」。「有更新」点下去是 `modal.confirm`，项目里已经用了 `<AntApp>` 和 `Modal.useModal()`。
- 看板 `Board.tsx`：`COLUMNS`（`lib/stage.ts`）四列并排，`board__column--waiting` 高亮，空列用 antd 的 `Empty`，已归档一列默认收起。`TaskCard.tsx`：没有 `tasks.md` 时进度显示「—」。
- 卡片详情 `TaskDetail.tsx`：antd 的 `Drawer size={720}`，原文用 antd 的 `Collapse` 折叠。
- 使用说明 `UsageGuide.tsx`：看板的小样从 `guide.board.columns`（四个名字）和 `guide.board.hot` 画出来，是装饰（`aria-hidden`）。这两个字段在 `copy.test.ts` 的期望文字里。
- 测试环境：`app/src/test/setup.ts` 把 `window.matchMedia` 换成一个固定的替身（永远「系统不是深色」）。`StageLoop.test.tsx` 里有「单个测试里再换一次」的写法。
- 浏览器存储出错时的兜底做法已有先例：`app/src/lib/recents.ts` 存储通过参数注入，取 `localStorage` 那一步也包在 try 里（`工具开发.md` 常见错误里有这一条）。

**实跑核实的事实**（2026-12-09，antd 6.7.2、React 19.3.1、`@rc-component/trigger` 3.10.1、Edge 158.0.4370.61 内核）：

1. **antd 6 的组件样式只用 CSS 变量**（`var(--ant-…)`）。渲染一个按钮，抽出来的样式里有 297 处变量引用；`theme.cssVar: false` 也关不掉（还是 297 处）。所以换深浅只是换这些变量的值，不会重新生成每个组件的样式。
2. **种子色加官方算法的结果**（`theme.getDesignToken` 实跑，种子按下面第 4 条的表）：

   | 令牌 | 深色（`darkAlgorithm`） | 浅色（`defaultAlgorithm`） |
   |---|---|---|
   | `colorPrimary`（种子 `#2f54eb`） | `#2b4acb` | `#2f54eb` |
   | `colorInfo`、`colorLink`（不设种子） | `#1668dc` | `#1677ff` |
   | `colorError` | `#dc4446` | `#ff4d4f` |
   | `borderRadius` | 6 | 6 |
   | `fontSize` / `controlHeight` | 14 / 32 | 14 / 32 |

   `colorInfo`、`colorLink` 不设种子就是 antd 自己的蓝，不是品牌蓝，所以两个都要设。
3. **把倍数设在 `body` 的 `zoom` 上**（临时页面，用本项目自己的 antd 画了下拉菜单和抽屉，隔离的无头 Edge 里量的）：

   | 倍数 | 下拉菜单贴不贴按钮 | `inset: 0` 的固定层 | 抽屉遮罩 | `100vw` 的元素 | `offsetWidth` | 内容居中（`max-width: 1280px`） |
   |---|---|---|---|---|---|---|
   | 1 | 左边和按钮齐，间隔 4 像素 | 铺满窗口 | 铺满窗口 | 等于窗口宽 | 104 | — |
   | 1.25 | 齐，间隔 4 | 铺满 | 铺满 | 窗口宽 × 1.25 | 104 | 齐 |
   | 1.5 | 齐，间隔 4 | 铺满 | 铺满 | 窗口宽 × 1.5 | 103 | 齐 |
   | 2 | 齐，间隔 4 | 铺满 | 铺满 | 窗口宽 × 2（出横向滚动条） | 104 | 1920×1080 时占满；3840×2160 时左右各留 592.5 |

   - 抽屉宽 720 时，量的结果 720 × 倍数。滚动条宽一直是 15，不随倍数变。
   - `getBoundingClientRect()` 量出来是放大以后的数，`offsetWidth` 是放大以前的。antd 的库不认 `zoom`（源码里没有这个字），但对得齐。
   - 结论：放大可行。进了项目的样式里**不能用 `vw`、`vh`**（会被再乘一遍倍数），要放大多少由 `zoom` 一个说了算。
4. **jsdom 认 `zoom`**：`body.style.zoom = '1.5'` 读得回来，测试里可以断言。
5. **`zoom` 的浏览器支持**：MDN 记的是 Baseline「广泛可用」，2024 年 5 月起各大浏览器都有。本工具只在电脑上的 Chrome、Edge 里能用（别的浏览器只显示一句提示），所以够用。
6. **对比度**（WCAG 的算法，实算，详见第 4 条）：小样浅色里的第三档文字 `#6f7590` 在页面底色上只有 4.14，不够 4.5。换成 `#676d86` 是 4.65，卡片上 5.03。其余各组都在 4.5 以上。

**小样在哪**：在本机会话的可视化目录里，不在仓库：

```text
C:\Users\limen\.zcode\v2\visualizations\0e3f5caacf994b030931735f1743cafe3308e3b7ec29d61b43239602c484684f\
  djtask-final-look.html              定稿的小样（柔光·品牌蓝，深色和浅色，看板和使用说明）
  djtask-color-schemes.html           第一轮的四套候选，不照它做
```

小样是给人看样子用的。观感、颜色、尺寸照小样；下面这几处**不照搬**，按本文件的决定来：小样里的 `vw`（放大交给第 9 条）、窄屏断点 620（用 768）、已归档展开后的样子（用卡片，见 proposal「AI 假设」第 9 条）。实现用 React 组件重写，不把小样的源文件搬进仓库。小样的会话目录以后可能被清掉，所以定稿的数都抄在本文件里。

**OpenSpec 2.1.1**（2026-12-09 建这个任务夹时试过的三条）：

- 一份规格里可以先「改名」再「修改」（`RENAMED` 之后，`MODIFIED` 要写新名字）。`openspec validate --strict` 会模拟归档，归档会拒的它照样报出来。
- 新加的需求必须放在 `ADDED` 下。放在 `MODIFIED` 下校验能过，但模拟归档会提示「找不到这一条」。
- 改已有需求时，原有场景的名字不能动（加「[关键]」也算改名）：`MODIFIED` 是整块替换，名字对不上就算丢了一条旧场景，报错。要带标签就另加一条新场景。

## Goals / Non-Goals

**Goals：**

- 进了项目以后的每一页是一个整体：同一种深浅、同一套「柔光」颜色、同一个放大倍数。
- antd 的组件跟着深浅走，用官方的算法加种子色，不自己重写组件。
- 深浅怎么定、倍数是多少，都写成纯函数，配表驱动的测试。

**Non-Goals：**

- 给看板和使用说明以外的页面出小样。它们只换皮（proposal「AI 假设」第 3 条）。
- 改看板怎么读文件、怎么归列、怎么刷新。
- 改使用说明的文字、版式、图。

## Decisions

### 1. 深浅怎么定：一个纯函数，结果写在 `<html>` 上

新建 `app/src/theme/look.ts`，全是纯函数：

```ts
export type Mode = 'system' | 'light' | 'dark'; // 三档
export type Look = 'light' | 'dark';            // 定下来的深浅
export const STORAGE_KEY = 'omt.lightDark';     // 和 omt.recentProjects 一个前缀

export function parseMode(value: unknown): Mode | null;          // 只认三个值，别的算没存
export function resolveLook(mode: Mode, systemDark: boolean): Look;
export function readMode(storage: StorageLike | null): Mode;     // 读不出来、存的不认识，都是 'system'
export function writeMode(storage: StorageLike | null, mode: Mode): void; // 写不进去不抛错
```

- 结果写在 `<html>` 的 `data-look` 上（`dark` 或 `light`）。自己的 CSS 全靠它切换；`color-scheme` 跟着设，深色时浏览器自己的表单控件也用深色。
- React 这边是 `app/src/theme/useLook.ts`，用 `useSyncExternalStore`：听 `matchMedia('(prefers-color-scheme: dark)')` 的 `change`，读、写都走上面的纯函数。存储从最外层包起：连取 `window.localStorage` 这一步都可能抛错，照 `recents.ts` 的做法。
- antd 在 `main.tsx` 里跟着换：`theme` 永远是一个对象（不要在「对象」和「没有」之间切，那样组件会整个重新挂载），里面是 `algorithm`（深色用 `theme.darkAlgorithm`，浅色用 `theme.defaultAlgorithm`）和第 4 条的种子。
- **为什么不用现成的主题库**：人定了不引入（『其他：是』）。这件事的逻辑只有一个函数，`next-themes` 那类库防闪的那一半是绑着 Next.js 的，在这里用不上。
- **为什么不用 antd 自己的 `ConfigProvider` 加一层嵌套来切**：嵌套只能管 antd 的组件，自己的 CSS 还得另写一套切换；写在 `<html>` 上，两边的触发点是同一个。

### 2. 打开不闪：`index.html` 里一段内联脚本

- 放在 `<head>` 里、加载应用的模块脚本之前。给它一个 `id`，测试靠这个 `id` 找到它。
- 做三件事：读 `omt.lightDark`；按系统的深浅定出现在是深还是浅；写 `<html>` 的 `data-look` 和 `color-scheme`。
- 规矩：只用最老的几个接口（`localStorage`、`matchMedia`）；每一步都包在 try 里，任何一步出错都停在同一处（按「跟随系统」算）。它不是模块脚本，构建时 Vite 原样保留、位置不动（2026-12-09 实跑：构建出来的 `index.html` 里它还在 `<head>` 内、模块脚本之前）。
- **脚本没跑以前，页面默认是深色**：`index.css` 的默认值就是深色那一套，`html`、`body` 的底色是入口页的 `#070b18`。这样停在入口页时不会先白一下。
- **两份逻辑怎么保持一致**：`app/src/theme/boot.test.ts` 把 `index.html` 里那段脚本的原文抠出来，在 jsdom 里跑，和 `resolveLook` 的表逐行比。抠不到脚本（一条都没找到）要报错，不算通过。
- React 第一次画出来就是那一档：测试照 `工具开发.md` 的做法，包一层组件，在应用画以前把 `<html>` 上的属性和第一帧的底色记下来再断言。

### 3. 页面上的「深浅开关」用 antd 的 `Segmented`

- 三个选项依次是「跟随系统」「浅色」「深色」，用 `useLook()` 的值，点一下就写。
- 选中哪一档、键盘怎么操作，交给 antd。样子用 `components.Segmented` 的令牌调成小样的：胶囊形、26 高、12 号字。
- **为什么不用三个自己写的按钮**：键盘、读屏的名字都要自己补；antd 这个组件本来就有。
- 三个选项前的小图标（显示器、太阳、月亮）：项目里没有图标库，也不新增依赖（『其他：是』），用三个内联的小 SVG，各十几笔。小样里其它按钮本来就没有图标；「切换目录」后面的小箭头照旧用现在那个字符。

### 4. 颜色定稿：柔光（品牌蓝）

出处：『Q4：柔光』『Q11：蓝』『Q12：行』。`Q11` 的「蓝」是入口页的品牌蓝：方块、主按钮、进度线、点亮的那一条都用它。

自己的样式用 CSS 变量。深色是默认值，写在 `:root` 上；浅色写在 `:root[data-look='light']` 上。下表左列是变量名，中、右两列是值。

| 变量 | 深色 | 浅色 |
|---|---|---|
| `--bg` | `#0a0c14` | `#f3f4f9` |
| `--tex`（背景的几团光） | `radial-gradient(46% 60% at 8% 0%, rgba(99,102,241,.34), transparent 70%) no-repeat, radial-gradient(40% 55% at 96% 30%, rgba(56,189,248,.16), transparent 70%) no-repeat, radial-gradient(50% 60% at 70% 100%, rgba(168,85,247,.16), transparent 70%) no-repeat` | 同样的三团，颜色换成 `rgba(91,108,255,.16)`、`rgba(45,212,191,.18)`、`rgba(251,146,60,.16)` |
| `--bar`（页眉） | `rgba(12,14,22,.62)` | `rgba(255,255,255,.66)` |
| `--bar-line` | `rgba(255,255,255,.08)` | `rgba(20,24,50,.08)` |
| `--surface`（面板） | `rgba(255,255,255,.045)` | `rgba(255,255,255,.72)` |
| `--surface-2`（卡片、按钮） | `rgba(255,255,255,.07)` | `rgba(255,255,255,.85)` |
| `--surface-3`（按下去） | `rgba(255,255,255,.11)` | `#ffffff` |
| `--line` | `rgba(255,255,255,.09)` | `rgba(20,24,50,.09)` |
| `--line-strong` | `rgba(255,255,255,.16)` | `rgba(20,24,50,.16)` |
| `--ink`（正文） | `#f4f6fb` | `#15182b` |
| `--ink-2`（次要） | `#aab1c6` | `#575d79` |
| `--ink-3`（第三档） | `#8c94ab` | `#676d86`（小样是 `#6f7590`，为了对比度加深了） |
| `--accent` | `#85a5ff` | `#2f54eb` |
| `--accent-deep` | `#2f54eb` | `#2f54eb` |
| `--accent-strong` | `#a9bfff` | `#2443c7` |
| `--grad`（方块、主按钮） | `linear-gradient(135deg,#2f54eb 0%,#85a5ff 100%)` | `linear-gradient(135deg,#2f54eb 0%,#6f8dff 100%)` |
| `--mark-glow` | `rgba(47,84,235,.5)` | `rgba(47,84,235,.32)` |
| `--name-grad`（项目名） | `linear-gradient(100deg,#b7c6ff 0%,#85a5ff 45%,#6f8dff 100%)` | `linear-gradient(100deg,#1a2a80 0%,#2f54eb 55%,#6f8dff 100%)` |
| `--lit-bg`、`--lit-line`、`--lit-ink`（等你验收那一条） | `rgba(47,84,235,.2)`、`#5b7cff`、`#a9bfff` | `rgba(47,84,235,.1)`、`#2f54eb`、`#2443c7` |
| `--lit-glow` | `0 16px 44px rgba(47,84,235,.4)` | `0 16px 44px rgba(47,84,235,.2)` |
| `--card-lit-bg` | `rgba(47,84,235,.16)` | `rgba(255,255,255,.92)` |
| `--track`（进度线的轨道） | `rgba(255,255,255,.1)` | `rgba(20,24,50,.08)` |
| `--chip`（数字的小圆牌、标签） | `rgba(255,255,255,.07)` | `rgba(20,24,50,.06)` |
| `--seg-on`、`--seg-shadow`（开关选中的那档） | `rgba(255,255,255,.12)`、`inset 0 1px 0 rgba(255,255,255,.1)` | `#ffffff`、`0 2px 8px rgba(20,24,50,.12)` |
| `--callout-bg`、`--callout-line`、`--callout-ink`（详情里的提醒框） | `rgba(47,84,235,.22)`、`rgba(133,165,255,.45)`、`#e8edff` | `rgba(47,84,235,.1)`、`#9db0ff`、`#1c2f8a` |
| `--drawer-bg`、`--mask` | `rgba(16,18,28,.94)`、`rgba(4,6,14,.55)` | `rgba(255,255,255,.95)`、`rgba(20,24,50,.32)` |
| `--scroll-thumb`、`--scroll-track` | `#3d4666`、`#0b1024`（和入口页一样） | `rgba(20,24,50,.28)`、`#f3f4f9` |

两种深浅都一样的：

| 变量 | 值 | 用在哪 |
|---|---|---|
| `--r` | `16px` | 卡片、提醒框、折叠区 |
| `--r-lg` | `22px` | 面板、「等你验收」那一条 |
| `--btn-r` | `999px` | 按钮、开关 |
| `--glass` | `blur(16px) saturate(140%)` | 页眉、两组、抽屉 |

antd 的种子，按上面事实 2 那张表核过：

| 种子 | 深色 | 浅色 |
|---|---|---|
| `colorPrimary` | `#2f54eb` | `#2f54eb` |
| `colorInfo`、`colorLink` | `#85a5ff` | `#2f54eb` |
| `colorBgLayout` | `#0a0c14` | `#f3f4f9` |
| `colorBgContainer` | `#12141d` | `#ffffff` |
| `colorBgElevated` | `#1a1d29` | `#ffffff` |
| `colorText` | `#f4f6fb` | `#15182b` |
| `colorTextSecondary` | `#aab1c6` | `#575d79` |
| `colorTextTertiary` | `#8c94ab` | `#676d86` |
| `colorBorder`、`colorBorderSecondary` | `rgba(255,255,255,.16)`、`rgba(255,255,255,.09)` | `rgba(20,24,50,.16)`、`rgba(20,24,50,.09)` |
| `borderRadius` | `12`（实算推出来大圆角 14、小圆角 6） | `12` |
| `fontFamily` | 和 `landing.css` 第 24 行那一段相同 | 相同 |

另外用 `components` 单独调两处：`Button` 的圆角都是 `999`；`Segmented` 照第 3 条。`colorError` 这些不设，用 antd 算出来的。

对比度测试 `app/src/theme/contrast.test.ts` 是表驱动的：每一行是「前景、底色、算出来的比值不小于 4.5」。底色带透明度的，先按小样的叠法算成实色再比（深色的卡片是 `#1b1d24`、面板 `#15171f`、亮的那一条 `#111a3f`；浅色的卡片 `#fdfdfe`、面板 `#fcfcfd`、亮的那一条 `#dfe4f8`）。实算的最低一组是浅色第三档文字在页面底色上，4.65。

### 5. 看板：等你优先

结构（2026-12-09 人选的小样，『Q5：等你优先』『行，不改 (Recommended)』）：

```text
<main class="board">
  标题：     小字「看板」；项目名（渐变字）；一行四个数
  等你验收： 一整条（亮）。有卡：标题「等你验收 · N 件」＋提醒＋卡片。没有卡：一行「现在没有等你验收。」
  两组：     「需求」「执行」并排，各是一个玻璃面板：标题、数量的小圆牌、一句小字、卡片；没有卡是「空」
  已归档：   最下面一行，「已归档（N）· 展开」
```

尺寸都按小样像素写，放大交给第 9 条：

| 位置 | 数 |
|---|---|
| 页面留白、各块之间的间隔 | 20、16 |
| 小字「看板」 | 12 号、600、字距 0.18em、`--accent` |
| 项目名 | 34 号、700、行高 1.15、`--name-grad` 渐变字 |
| 四个数 | 「已勾数」是 `--ink`、600，其余 `--ink-2`；「等你验收」那一个用 `--lit-ink`；数字等宽 |
| 「等你验收」那一条 | 内边距 16 18，圆角 22，底 `--lit-bg`，边 `--lit-line`，光晕 `--lit-glow`；里面的卡片最窄 280、间隔 12 |
| 没有卡时的那一块 | 内边距 12 18，底 `--surface`，边 `--line`，字 `--ink-2` |
| 两组 | 并排各一半，间隔 14；内边距 14，圆角 22，底 `--surface`，边 `--line`，毛玻璃 |
| 卡片 | 内边距 12 14，圆角 16，底 `--surface-2`；在「等你验收」里的卡用 `--card-lit-bg`、边 `--lit-line`，名字 15 号 |
| 卡上的细线 | 高 4，圆角 999，轨道 `--track`，填的是 `--accent-deep → --accent` 的渐变 |
| 「空」 | 上下留白 36，13 号，`--ink-3` |
| 已归档那一行 | 13 号的链接样式，`--ink-2`，下划线 |

- 归入哪一组的规矩一行没改，还是 `lib/stage.ts` 的 `deriveColumn`。四列并排时的 `COLUMNS` 留着，小样的顺序从它来。
- 卡片还是一个原生 `button`（键盘点得到）。每一组最外面那个元素带 `data-group`，值是组名，测试靠它找。
- antd 的 `Empty` 不再用：空的那一组就是一句「空」。
- 已归档展开后还是现在的卡片，点得开详情（proposal「AI 假设」第 9 条）；小样里画的是标签，不照搬。
- 窗口宽度不到 768（antd 自带的断点）：两组上下排，页面留白 14（proposal「AI 假设」第 5 条）。
- 新加的文字集中在 `app/src/components/copy.ts`，`copy.test.ts` 里另存一份期望的，照 `app/src/landing/copy.ts` 的做法。定稿见本文件最后「文案定稿」。

### 6. 页眉、卡片详情、其它页面：只换皮

- 页眉照小样：高 56、内边距 10 20、底 `--bar`、毛玻璃、下边线 `--bar-line`。左边是方块（30×30、圆角 9、`--grad`、光晕 `--mark-glow`）和名字；右边从左到右是「有更新」（主按钮：胶囊、`--grad`）、「刷新」「使用说明」、深浅开关、「切换目录 ▾」。按钮高 32、内边距 0 14、13 号、胶囊。
- 项目名在看板上不放页眉，放到看板的标题里。其它有页眉的页面照旧放在页眉（proposal「AI 假设」第 3 条）。
- 卡片详情还是 antd 的 `Drawer` 和 `Collapse`，内容和交互不动。宽度从小样的 560 来（现在是 720）；面板用 `--drawer-bg`、毛玻璃，提醒框用 `--callout-*`（proposal「AI 假设」第 4 条）。窄窗口里抽屉收成窗口宽是 antd 自己做的（它的样式里有 `max-width: 100vw`，2026-12-09 在 `antd/es/drawer/style/index.js` 里看到的）。这个 `100vw` 在放大以后偏大，但放大只在窗口比 1280×720 大的时候发生，那时 560 一定放得下，用不上它。
- 「还没有任务系统」「旧版」「还差一步」「出错」「正在读取」、忙碌提示：标记一个字不改，面板用 `--surface`、圆角 22，按钮走 antd 的样式。出错用的红色照旧是 antd 算出来的。
- 背景的几团光（`--tex`）铺在一个固定定位、`inset: 0` 的层上，只在进了项目以后有。入口页没有。

### 7. 入口页那段做法并进来

`App.tsx` 里那个「入口页是整页深色」的 `useEffect` 改成按「是不是入口页」分两路：

- 入口页：`color-scheme` 是 `dark`，滚动条是入口页那两个颜色，`body` 的 `zoom` 去掉。和现在一样。
- 进了项目：`color-scheme` 和滚动条跟着 `<html>` 上的 `data-look` 走，写在 CSS 里；`body` 的 `zoom` 是第 9 条算出来的倍数。

这样 `<html>` 上即使记着「浅色」，入口页也是深色的。

### 8. 使用说明：跟着深浅走，不再自己放大

出处：『Q1~3：是』『Q12：行』。

- `.gd` 那一段里写死的颜色全换成第 4 条的变量（底 `--bg`、面板 `--surface`、文字 `--ink`…）；滚动条用 `--scroll-thumb`、`--scroll-track`。版式、断点、五张图不动。`landing.css` 里入口页那一段（`.ld`）一个字不动。
- 放大交给 `body` 的 `zoom`：`.gd` 第 737 到 739 行自己定义的那三个变量（`--u`、`--b`、`--b1`）都改成 `1px`，下面 67 处引用一处不用改。算出来的倍数和原来的 `--b1` 是同一个式子（取宽、高里较小的那个，不少于 1、不超过 2），所以入口页规格里「使用说明最多放大到 2 倍」那一条照样成立，那个规格不用改。
- 看板的小样换成新排法，还是装饰（`aria-hidden`），还是从 `guide.board.columns` 和 `guide.board.hot` 画：亮的一条是 `hot`，它前面的两个名字并排成两个框，它后面的那个名字是收底的一行。`copy.ts` 一个字不改，「文字一字不差」那条测试照过。

### 9. 大屏放大：算出一个倍数，设在 `body` 的 `zoom` 上

出处：『Q7：是』；数是 proposal「AI 假设」第 1 条。

```ts
// app/src/theme/scale.ts
export function scaleFor(width: number, height: number): number {
  return Math.min(2, Math.max(1, Math.min(width / 1280, height / 720)));
}
```

- 宽、高取 `window.innerWidth`、`window.innerHeight`。进了项目时 `document.body.style.zoom = String(scale)`；窗口大小变了重算；回到入口页清掉。写在第 7 条那个 `useEffect` 里。
- 居中：进了项目以后，内容外面套一层 `max-width: 1280px; margin: 0 auto`。页眉、背景的光铺满。
- `index.css` 的 `min-height: 100vh` 改掉（进了项目的样式里不留 `vw`、`vh`，见事实 3）：`html`、`body` 高度 100%，应用根元素 `min-height: 100%`。
- 小样里用了 `vw` 的地方（项目名的 `clamp(24px, 3.4vw, 34px)`）换成小样像素（34）。
- **为什么不用「放大 antd 的令牌」**：antd 的令牌有几百个，还有取整的；自己的 CSS 也得每一处改成「乘一个变量」，漏一处就不成比例。`zoom` 是整棵树一起放大，和浏览器自己的缩放一个效果。
- **为什么不用 `transform: scale()`**：它不改变布局尺寸，放大后周围会留白或出滚动条，要自己补；`zoom` 参与布局。
- 抽屉、下拉菜单、确认框都挂在 `body` 上，所以倍数要设在 `body` 上，不能设在应用自己的根元素上。

### 10. 切深浅时的过渡

出处：proposal「AI 假设」第 7 条。

- 进了项目的根元素下面，所有元素的颜色（底色、文字色、边框色）过渡 0.2 秒。写成一条规则，只管这三个属性；antd 自己写了过渡的组件（按钮悬停等）照它自己的。
- `@media (prefers-reduced-motion: reduce)` 下这条规则不生效，直接变。入口页的流光已经有同样的处理。
- 测试环境里量不出过渡，只验「设了减少动态效果时那条规则不在」。真机上顺不顺，Edge 里看一眼。

### 11. 测试怎么改

| 文件 | 怎么改 |
|---|---|
| `app/src/test/setup.ts` | 那个固定的 `matchMedia` 替身换成一个能变的：默认「系统不是深色」，测试里能切成深色、并通知监听的。每个测试后还原 |
| `app/src/theme/look.test.ts`（新） | 表驱动：`parseMode`、`resolveLook`、`readMode`（存储是 null、取的时候抛错、存了不认识的值）、`writeMode`（写的时候抛错不冒出来） |
| `app/src/theme/boot.test.ts`（新） | 抠出 `index.html` 里的内联脚本跑，和 `resolveLook` 的表比 |
| `app/src/theme/scale.test.ts`（新） | 表驱动：规格里那几档，再加几档边界 |
| `app/src/theme/contrast.test.ts`（新） | 表驱动，见第 4 条 |
| `app/src/theme/ThemeSwitch.test.tsx`（新） | 三档的文字和顺序、点了马上变、跟着系统变、存不住 |
| `app/src/components/Board.test.tsx` | 「四列看板」那几条重写成「等你优先」：顺序、标题、四个数、亮的那一条、空的那一块、两组的小字；卡面的细线和没有待办清单的卡也写在这里（现在卡面的断言就在这个文件里）。快照重拍 |
| `app/src/components/Board.archived.test.tsx` | `[data-column="已归档"]` 换成 `[data-group="已归档"]`；展开后是卡片 |
| `app/src/App.test.tsx` | 「入口页是整页深色」那条重写：选了浅色入口页还是深色；加「每一页都是同一种深浅」「第一次画出来就是那一档」；`.app-header__project` 的断言挪到非看板的页面 |
| `app/src/landing/UsageGuide.test.tsx` | 滚动条颜色那条改成比变量；「四列小样」那条改成新排法；加深浅 |
| `app/src/App.guide.test.tsx` | 照过，不改（五种页面点开、关掉回去） |
| `app/src/components/TaskDetail.test.tsx` | 照过，不改（详情不变） |
| `app/src/landing/copy.test.ts` | 照过，不改 |
| `app/src/components/copy.test.ts`（新） | 看板和开关的文字，另存一份期望的逐字比 |
| 其余 `App.*.test.tsx`、`store.*.test.ts` | 照过，不改。有靠页眉里的文字找按钮的，改选择器不算改断言 |

### 12. 真实浏览器里量什么

人的默认浏览器是 Edge（『用 Edge，我去连上』），不用内置浏览器。由新开的 AI 在独立验收时量，档位用 entry-page 规格里那套：

- 窄屏：320×800、375×800、425×800、360×800、384×832、390×844、414×896。量：两组上下排、页眉换行、不出横向滚动条、没有被挡住的。
- 分栏：768×1024、800×1280、820×1180、1024×768、1280×720、1280×800、1366×768、1440×900、1536×864、1920×1080、2560×1440。量：倍数对不对（按第 9 条的式子算）、下拉菜单贴着按钮、卡片里的字没被细线压着。
- 4K：3840×2160。量：倍数是 2、内容居中（两边各留一截）、背景铺满、不出横向滚动条、不重叠；截一张整屏图看构图。
- 窄而矮：800×600。量：能用。

深色、浅色各量一遍；每一档截一张图。滚动条颜色单独截一张带滚动条的整屏图（`工具开发.md` 常见错误里提过：页面配色设成深的，滚动条不一定跟着变）。

## Risks / Trade-offs

- **倍数不是整数时（1366×768 是 1.07）字可能发虚** → 逐档截图看；观感留给人。真不行，改成按 0.25 取整，那时再请人定。
- **antd 的库不认 `zoom`，现在是靠浏览器量出来的结果对得齐** → 升级 antd 以后要在 Edge 里重量一次下拉菜单；这一条记进知识库。
- **antd 升级也可能改坏种子到令牌的推导** → `look.test.ts` 里把第 4 条事实那张表的几个值钉住。
- **毛玻璃（`backdrop-filter`）费电** → 只用在页眉、两组、抽屉三处。
- **使用说明和入口页共用一份 CSS** → 只动 `.gd` 那一段，入口页的测试照过才算数。
- **内联脚本和 `look.ts` 是两份一样的逻辑** → `boot.test.ts` 把两处钉在一起。
- **浏览器不让存** → 第 1 条的兜底；每一样失败各一条测试。

## Migration Plan

- 本地提交自动做。推送到 GitHub、服务器上换容器，先问人。
- 回滚：回退提交，重新构建发布。浏览器里多出来的 `omt.lightDark` 留着没有害处，旧版本不读它。

## 文案定稿

出处：人的原话『行，不改 (Recommended)』（2026-12-09，看板上和开关上新加的文字，照小样不改）。标「照旧」的是现在就有的。

- 深浅开关的三个选项：「跟随系统」「浅色」「深色」。
- 看板标题上的小字：「看板」。
- 标题下的四个数：「2 需求 · 3 执行 · 1 等你验收 · 12 已归档」（数是各组的个数）。
- 「等你验收」那一条的标题：「等你验收 · 1 件」；提醒：「做完了、查过了。回到会话里，告诉 AI：通过，还是不通过。」
- 没有任务夹等你验收：「现在没有等你验收。」
- 两组标题下的小字：需求「AI 在问、在写文档，还没开工。」；执行「开工了。」
- 空的那一组：「空」（照旧）。
- 已归档那一行：「已归档（12）· 展开」「收起」「还有 N 个没显示」（照旧）。
- 卡片详情里的文字、页眉其它按钮的文字（照旧）。
