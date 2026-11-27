# 架构与目录

DeskPet 是原生 Electron 应用，不需要 Web 服务或前端构建器。主进程持久化数据，桌宠窗口是动画、音频和专注计时的唯一宿主；其他窗口通过 IPC 显示状态并发送操作。

## 目录

| 路径 | 内容 |
| --- | --- |
| `src/main.js`、`src/main/` | 窗口、托盘、设置、专注工作区、宠物库、备份与 IPC 集成 |
| `src/preload.js` | 隔离上下文的显式 IPC 接口 |
| `src/renderer/` | 桌宠与各功能窗口、动画、音频、计时和界面组件 |
| `src/music/`、`src/chat/` | 网易云接口、播放队列与持久化、AI 请求和聊天记忆 |
| `frames/` | 实际打包的动画帧及素材授权 |
| `build/` | Windows 安装图标与托盘图标源文件 |
| `scripts/`、`test/` | 构建、真机回归入口和 Node.js 业务测试 |
| `docs/` | 架构与发布说明 |

`references/` 是可选的本地留存区，可存放上游源码、原画或设计稿；应用不从该目录加载内容。依赖、测试输出和发布结果分别在 `node_modules/`、`.runtime/`、`release/`，不纳入版本控制。

## 运行边界

- **窗口**：`window-manager.js` 管理辅助窗口；`immersive-presentation.js` 在展示沉浸窗口时抑制桌面组件的重复显示，不暂停后台音频或计时。
- **宠物**：`action-config.js` 将行为映射到帧资源；拖拽保留抓取姿势，释放后恢复当前环境动作。独立窗口通过 `pet-visual-state.js` 显示同一只宠物，而不单独推进其动画。内置和导入宠物使用同一个选中 ID。
- **音乐**：`audio-player.js` 在桌宠窗口播放。主进程维护队列、历史和续播位置；`music-live-state.js` 发布歌名、进度和歌词等展示状态，不包含音频地址、Cookie 或完整歌词文件。其他窗口发送控制请求给宿主。
- **专注**：`focus-session-controller.js` 推进计时，`focus-center-service.js` 负责任务和历史。会话绑定当时的任务，计时使用墙上时钟，睡眠或重启后按结束时间校正。默认进入等待态，自动衔接为可选设置。
- **聊天**：`src/chat/` 管理本地记忆和请求。记忆模式可持久化管理；临时模式的历史由当前窗口保管，不写到长期记忆。

## 本地数据

数据目录取自 Electron 的 `app.getPath("userData")`，当前 Windows 默认是 `%APPDATA%\desk-play-pet`。它不随安装版或便携文件夹移动。

| 文件 | 用途 |
| --- | --- |
| `deskpet-settings.json` | 外观、组件、宠物、专注任务和记录、AI 配置（密钥由 Electron safeStorage 加密） |
| `music-playback-state.json` | 当前队列、历史和续播位置 |
| `netease-session.json` | 用 Electron `safeStorage` 加密的网易云会话 |
| `chat-memory-state.json` | 本地聊天记忆 |
| `pets/` | 导入图片的本地副本 |

`data-backup.js` 生成带版本的备份，导出偏好、专注和播放数据。回复记忆、登录会话、AI 凭据和导入图片不进入备份文件。确认恢复后，主进程在下一次启动应用待恢复文件，并保留当前 AI 配置。恢复前记录两份原文件；若写入失败或进程中断，先一起回滚后再继续启动。

## 维护约定

- 渲染窗口保持上下文隔离、关闭 Node.js 集成；新增 IPC 应校验发送者和输入。动态视觉属性通过样式管理器更新，避免扩大 CSP 白名单。
- 默认行为和持久化格式变更要加 Node.js 测试。涉及鼠标、焦点、窗口或音频的变更还要用 Electron 验证。
- 原始图、合成图和交互草案不要放进 `frames/`。添加运行素材时，核对动画配置并记录第三方授权。
- 安装版和便携版共用数据，每个数据目录只允许一个实例写入。完整用户数据目录可能含私有文件，不应加入提交、测试素材或发行包。
