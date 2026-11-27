# 构建与发布

## 环境与验证

在 Windows x64 和已安装的 Node.js 环境中，从项目根目录执行：

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run e2e:ux
npm.cmd run e2e:data-restore
npm.cmd run e2e:music
npm.cmd run audit:release
```

使用 `npm.cmd` 可避开 Windows PowerShell 对 `npm.ps1` 的脚本策略限制。端到端测试在独立数据目录中检查专注、设置、备份恢复、单实例和本地音频；`e2e:music` 用模拟接口验证扫码界面、搜索和歌单，`e2e:music-listen` 检查音乐入口及动作预览。真实扫码登录、在线播放和 Windows 安装流程需另外验收。需要排查启动时，可分别运行 `smoke`、`smoke:focus-center`、`smoke:focus-immersive` 和 `smoke:immersive`。

## 打包

```powershell
npm.cmd run pack      # 生成可直接启动的 win-unpacked
npm.cmd run dist:win  # 生成 NSIS 安装版和完整目录便携 ZIP
```

两条命令都先检查打包输入。运行资源来自 `src/`、`frames/`，应用图标复用 `build/icon.png`。本地参考素材、测试快照、用户数据和 `.env` 不参与打包。AI 聊天凭据通过应用内设置配置，不使用项目根目录的 `.env`。

发布文件在 `release/`：

| 文件 | 发布用途 |
| --- | --- |
| `DeskPet-Setup-<版本>.exe` | Windows x64 安装程序 |
| `DeskPet-Portable-<版本>-win.zip` | 完整程序目录。解压后启动其中的 `DeskPet.exe` |
| `DeskPet-<版本>-SHA256.txt` | 可选校验值，必须对应同一批产物 |

`win-unpacked/` 和 builder 调试文件是构建产物，不必发布；下次打包会重新生成。本项目没有接入自动更新，手动发布无需上传 builder 的 `.blockmap` 和 `latest.yml`。

发布前检查便携 ZIP 的内部目录，确保 Electron 运行文件齐全；用空用户配置启动一次，确认没有继承本机登录或密钥。可用 `Get-FileHash -Algorithm SHA256` 对两个最终产物计算校验值。未配置代码签名时，Windows 可能显示未识别发布者。构建命令不会上传产物。

## 更新和回退

当前两种发布方式共用 `%APPDATA%\desk-play-pet`，升级时保持项目名称、`appId` 和用户数据路径不变。安装版可覆盖原目录；便携版建议完整解压到新目录，不要把旧 DLL 或 EXE 混入新版。

在退出两版应用后备份用户数据目录。保留 `deleteAppDataOnUninstall: false`，不要把用户数据目录放入发行包。回退时优先保留旧版本产物及升级前的数据备份，避免让旧版本读取不兼容的新版数据格式。
