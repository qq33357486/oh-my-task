# antd 6：换深浅、按钮的颜色、画出来的类名；整页放大用 zoom

> 来自 2026-12-09 的任务 `light-dark-and-waiting-first`（已归档，在 `openspec/changes/archive/2026-12-09-light-dark-and-waiting-first/`），数和做法记在那个任务夹的 `design.md`（「实跑核实的事实」第 1 到 11 条、「9. 大屏放大」）。当时是 antd 6.7.2、React 19.3.1、`@rc-component/trigger` 3.10.1、Edge 158.0.4370.61。antd 升级以后这里可能过期，用之前抽查一条。

## 换深浅：换算法和种子，不重新生成样式

- antd 6 的组件样式只用 CSS 变量（`var(--ant-…)`）。渲染一个按钮，抽出来的样式里有 297 处变量引用，`theme.cssVar: false` 也关不掉。所以换深浅只是换这些变量的值。
- 做法在 `app/src/theme/`：`seeds.ts` 里深浅两套种子，`Themed.tsx` 的 `ConfigProvider` 深色用 `theme.darkAlgorithm`、浅色用 `theme.defaultAlgorithm`。`theme` 永远是同一个对象，两档之间组件不会整个重新挂载。
- 种子到令牌是 antd 的调色算法算的，不是种子本身。种子 `#2f54eb` 在深色算法下 `colorPrimary` 是 `#2b4acb`；不设种子的 `colorError` 深色是 `#dc4446`、浅色是 `#ff4d4f`。`colorInfo`、`colorLink` 不设就是 antd 自己的蓝，不是品牌蓝，要用品牌蓝得两个都设。
- 自己的样式不写死颜色，写 CSS 变量（`app/src/index.css` 深色在 `:root`，浅色在 `:root[data-look='light']`）；antd 的种子值和这些变量对得上，由 `contrast.test.ts` 核。
- 滚动条光靠 `color-scheme` 不一定变，颜色要另写 `scrollbar-color`。

## 状态色只设 `colorError`，别拿它当文字色

antd 6 的提示框（Alert）里，状态色只用在底色、边线和图标上，不当文字用（标题用 `colorTextHeading`，正文用 `colorText`）。`colorErrorBg` 这类底色是不透明的实色，由种子算出来；种子取深了底色会发灰（把 `colorWarning` 设成 `#874d00`，底色成了 `#c7c2b3`）。所以只设用得到的 `colorError`，`colorWarning`、`colorSuccess` 不设。页面上算对比度的时候，antd 的颜色不拿种子当期望值，用探针读实际令牌再算。

## 按钮：悬停、按下时换颜色，只给按钮改

antd 6 的按钮在悬停、按下时换颜色（看 `antd/es/button/style/token.js`、`variant.js` 实跑核实）：

- 普通按钮：字和边线换成 `colorPrimaryHover`，按下换成 `colorPrimaryActive`。
- 危险按钮：字换成 `colorErrorHover`、`colorErrorActive`。
- 主按钮：底换成 `colorPrimaryHover`、`colorPrimaryActive`，字始终是白。

这几个按默认的种子算出来，白字压着不到 4.5。只给按钮改的办法是 `theme.components.Button`：`defaultHoverColor`、`defaultActiveColor`、`defaultHoverBorderColor`、`defaultActiveBorderColor`、`defaultHoverBg`、`defaultActiveBg`、`colorPrimaryHover`、`colorPrimaryActive`、`colorErrorHover`、`colorErrorActive`（值见 `app/src/theme/seeds.ts`）。在这里写的同名令牌只管按钮：和全局不一样的，antd 在按钮那一层另登记一份；和全局一样的（比如深色的 `colorPrimaryActive`）不另登记，落到全局那一个。

钉着的测试：`app/src/theme/seeds.test.tsx` 用 `@ant-design/cssinjs` 的 `extractStyle` 把 antd 给按钮登记的悬停、按下颜色抄下来对。注意页面上画的不一定是这些令牌：应用的样式表里写给按钮的规则排在 antd 的后面，两边写到同一个选择器时应用的赢（比如普通按钮悬停的字，页面上是样式里的 `--accent`，令牌里那个是样式没套上时的兜底）。

## antd 6.7.2 画出来的类名

- 抽屉的面板是 `.ant-drawer-section`，页面上没有 `.ant-drawer-content`。
- `<Button disabled>` 只有 `disabled` 属性，没有 `.ant-btn-disabled` 这个类（只有带 `href` 的链接型按钮才有）。写选择器用 `:not(:disabled)`。
- antd 的 `<App>` 组件在 `#root` 和应用之间包了一层 `div.ant-app`。
- 按钮里的字是两个汉字时，antd 自动在中间加一个空格（「刷 新」），测试里按名字找要写成匹配。
- 分段控件（`Segmented`）里的单选框自己不接鼠标事件，用真鼠标点的是它外面那一块（`label`）。
- antd 的样式插在 `<head>` 最前面。

类名不凭印象写。守着的测试是 `app/src/App.skin.test.tsx` 里「样式表里没有空规则」：样式表里每一条规则选中的东西，页面从启动走到各个页面、各个弹层，都得见到过一次；对不上任何东西的规则，要么类名写错了，要么页面改了这条规则该删。

## 整页放大：倍数设在 `body` 的 `zoom` 上

为什么这么做是长期决策，见 `.omt/术语/ADR/0009-进了项目的页面用body的zoom整页放大.md`。实跑量出来的：

- 倍数取「窗口宽÷1280」「窗口高÷720」里较小的那个，不到 1 按 1 算，最多 2 倍。代码在 `app/src/theme/scale.ts`、`useScale.ts`。
- 放大以后 antd 的弹层对得齐：下拉菜单贴着按钮（间隔 4 像素左右；菜单比按钮宽、右边要出窗口时 antd 自己改成贴右边）；抽屉面板的宽是 560 × 倍数（4K 下 1120），遮罩铺满窗口。antd 的库里没有处理 CSS `zoom` 的代码，对得齐是浏览器量出来的结果，升级 antd 以后要在真实浏览器里重量一次。
- `getBoundingClientRect()` 量出来是放大以后的数（真实窗口的像素），`offsetWidth` 是放大以前的。
- 这一段的样式里不能写 `vw`、`vh`，会被再乘一遍倍数。`app/src/theme/skin.test.ts` 盯着进了项目的样式里一处都没有。
- 高度不能用 `vh`，用百分比，链上每一层都要连着：`html`、`body`、`#root`、`#root > .ant-app` 都是 `height: 100%`，应用根元素 `min-height: 100%`。少一层（`#root`、antd 的 `<App>` 包的那一层容易漏），内容不到一屏的页面就只到自己内容那么高，背景的光只有一截。拿内容最少的那个页面（出错页）在真实浏览器里量应用是不是正好窗口那么大。
- 真浏览器里 `zoom` 只留 6 位有效数字（`1.23456789` 读回来是 `1.23457`；1366×768 算出来的 1.0666666666666667 读回来是 `1.06667`）。jsdom 是原样留着的，所以测试里比的数和真浏览器里量的不是同一个写法，差的那点看不出来。
- 在隔离的无头 Edge 里量了 22 档窗口（320 宽到 4K），每一档的倍数、居中、铺满都对，数在 `openspec/changes/archive/2026-12-09-light-dark-and-waiting-first/` 的 `design.md`「9. 大屏放大」和 `tasks.md`「独立验收的记录」。

## 两份一样的逻辑怎么钉在一起

页面画以前要先定深浅，只能在 `index.html` 里写一段内联脚本；应用里的是 `app/src/theme/look.ts`。两份是同一套逻辑，改了一处另一处不跟着改就出错。钉的办法：

- `app/src/test/boot.ts` 从 `index.html` 的原文里按 `id="boot-look"` 抠出那段脚本，抠不到就报错，不算通过。
- `app/src/theme/boot.test.ts` 把它放在 jsdom 里跑（`new Function`），和 `look.ts` 的函数逐行比：存的每一档（没有、认识的、不认识的）× 系统深不深 × 两笔记录各两种，一共 40 种。
- 内联脚本只用 `var`、立刻执行的函数和 `try/catch`，不依赖应用里的模块。

## 对比度怎么验

`app/src/theme/contrast.test.ts`，表驱动，一行是一处文字：哪一种深浅、前景是什么颜色、压在哪一块底色上（页面底色本身，或几团光各自的中心）、中间叠了哪几层，算出来不小于 4.5:1（WCAG 的算法）。悬停、按下各一行。

- 颜色从样式原文里读（`app/src/test/css.ts` 把样式拆成一条条规则），不手抄；antd 的颜色用 `theme.getDesignToken` 实算。
- 字底下有光的，按被光提亮最多的那一处算。
- 以后改任何一个颜色，它会红；新加文字要往表里加一行。
