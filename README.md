# obsidian-notion-style

在 Obsidian 的本地 Markdown 笔记库中使用 Notion 风格的任务视图、文件树页面、块编辑和任务提醒。任务以普通 Markdown 清单保存在原笔记里，笔记文件不会被迁移到专有格式。

**当前版本：1.3.0**　·　桌面版　·　要求 Obsidian 1.13.0 及以上　·　插件 ID：`obsidian-notion-style`

本仓库只提供插件安装包和安装说明，不包含源码。源码仓库为私有仓库，所有可下载的安装包均发布在本仓库的 [Releases](../../releases) 页面。

## 下载与安装

1. 打开本仓库的 Releases 页面，下载最新版本的 `obsidian-notion-style-<版本号>.zip`。也可以直接下载 Release 中的散件：`main.js`、`manifest.json`、`styles.css`、`NOTICE.txt`、`LICENSE`。
2. 解压 zip，把其中的 `obsidian-notion-style` 文件夹整体放到笔记库的 `.obsidian/plugins/` 目录下。如果手动使用散件，则新建 `.obsidian/plugins/obsidian-notion-style/` 文件夹，放入 `main.js`、`manifest.json`、`styles.css`、`NOTICE.txt`、`LICENSE`，并把 `wechat-relay.cjs` 放入其下的 `relay/` 文件夹。
3. 重启 Obsidian，在「设置 → 第三方插件」中启用 **obsidian-notion-style**，并确认核心插件「文件列表」已开启。
4. 安装前先备份笔记库的 `.obsidian` 目录。若曾启用 Integrated Task Manager、Block Editor 或 Block Editor Plus，请先停用它们，避免任务命令或编辑器命令重复注册；外观选择默认主题，并关闭单独的 `itm-notion` CSS 片段。
5. 安装包里不包含 `data.json` 等个人配置，首次启用后会使用默认设置。

## 更新与回退

更新时先关闭 Obsidian，备份并保留 `.obsidian/plugins/obsidian-notion-style/data.json`，再用新版本中的 `main.js`、`manifest.json`、`styles.css`、`NOTICE.txt`、`LICENSE` 和 `relay/wechat-relay.cjs` 覆盖旧文件。插件设置保存在 `data.json` 中，不要删除或覆盖。

回退时先关闭 Obsidian，恢复备份中的 `main.js`、`manifest.json`、`styles.css`、`NOTICE.txt`、`LICENSE` 和 `relay/wechat-relay.cjs`，并按需恢复插件启用列表、外观和工作区配置。当前 Markdown 笔记不会被安装包改动。

## 功能概览

**任务视图**：在原生文件列表上方提供 Today、Upcoming、All Tasks 三个入口，文件树、搜索和书签保持原位。Today、Upcoming 与 All Tasks 列表共享优先级、日期、提醒和任务行操作；单击以双链命名的任务标题会在右栏打开任务子页，可在属性面板中修改状态、计划日期、截止日期、优先级、所属项目、任务标签、重复规则和持续跟进。All Tasks 按「待开始与待推进」「待办与进行中」「已完成」分组，可单独调整筛选、分组和排序，把任务拖到另一组会写回任务源中的状态。

**持续跟进任务**：需要按固定周期反复跟进的任务可在任务编辑器、属性面板、右键菜单或快捷键 F 中开启持续跟进，任务行使用 `∞` 标记并复用 `every …` 周期规则。跟进节点当天任务出现在 Today 和 Upcoming，默认在当天 09:00 提醒并在下一节点重新触发，提前量和时刻可在提醒浮窗调整。节点未勾选时自动顺延到下一节点且不累计逾期；勾选表示完成本轮，任务保持开启并排到下一节点。

**任务提醒**：计划日期、截止日期和独立提醒分别保存与计算。点击日期、铃铛或任务属性会打开中文日期浮窗。到点后可按设置发送系统通知、邮件和微信提醒，三个通道可分别开关。微信提醒通过本机回环地址上的 `relay/wechat-relay.cjs` 中转，使用已在本机 MiniMax Code 绑定的微信 Bot 发送，需要保持 Obsidian 和当前笔记库打开。提醒模块可在插件设置中单独开关。

**文件夹页与文件树页面外观**：文件列表上方提供「＋ 新建页面」。带同名笔记的文件夹在文件树中显示为 Notion 式页面，点击标题打开同名笔记，折叠箭头负责展开子项。页面可设置图标和颜色，普通笔记显示分支色圆点，分支导轨从父页面延伸到最后一个子项，名为 `_media` 的附件目录默认隐藏。

**悬浮笔记目录**：在包含两个及以上 H2 或 H3 标题的笔记窗格右边缘显示一列短横导轨，鼠标移入后展开 168px 宽的窄目录条，显示已读百分比和缩进标题列表。单击条目跳转，单击短横可固定面板，方向键在条目间移动。

**块编辑与分栏**：在实时预览中按住段落左侧的六点手柄，把段落拖到另一个段落的左边缘或右边缘即可分栏，分栏以 `> [!multi-column]` 与 `> [!col]` Markdown 引用写入正文。拖动后可按一次 `Ctrl+Z` 撤销；按住 Shift 可多选；正文空行输入 `/` 打开斜杠菜单。

**搜索结果增强**：启用「Notion 风格」后，全局搜索会在文件名下方列出命中片段，双链优先显示别名，数据库链接旁显示数据库图标，单击片段跳转到包含该片段的原笔记。

各模块可以在「设置 → obsidian-notion-style」中分别开关，模块开关在重新加载插件后生效。文件列表入口依赖任务管理模块。

## 许可

本项目使用 [MIT 许可证](LICENSE)。集成 [Block Editor 0.8.0](https://github.com/marcbolo/block-editor/tree/0.8.0)、[Integrated Task Manager 0.25.1](https://github.com/kuberrr0/obsidian-integrated-tasks/tree/0.25.1)、[Notion Style 1.1.0](https://github.com/chonnz/obsidian-notion-style) 和 [chrono-node](https://github.com/wanasit/chrono)。版权和许可条款见 [NOTICE.txt](NOTICE.txt)。块编辑设置中的支持作者收款码来自上游作者。
