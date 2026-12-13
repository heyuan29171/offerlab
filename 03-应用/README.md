# OfferLab 参赛版

## 本地运行
将整个 ZIP 解压到一个文件夹，用新版 Chrome 或 Edge 打开 index.html。无需安装 Node、Python 或启动服务器。若只展示成品，可单独打开 OfferLab-Contest.html。两个入口请固定使用其中一个，浏览器可能按路径分开存储。

## 体验
首页选择「体验示例」使用虚构档案。可从岗位发现选择岗位，加入投递计划，编辑简历，记录模拟投递版本，再到投递记录安排跟进。测试真实简历请切换到个人空间。数据保存在当前浏览器本地，未加密。现场展示请用浏览器访客窗口，勿提交个人备份。

## 修改和构建
直接编辑 index.html、JS 和 CSS 后刷新 index.html 查看。要同步单文件版，在此目录执行 python build.py（Python 3.9+，只需要标准库）。此命令会重建 OfferLab-Contest.html，勿直接在生成文件中维护源码。

## 模块
- index.html 为入口，app.js 负责页面和投递计划，studio.js 负责发现与对比。
- jobs.js 内置 446 条岗位快照，非实时数据，投递前请核实招聘原文。demo.js 为虚构档案。
- state.js、start.js 负责本机空间及初始化。imports.js、intake.js、jdlibrary.js 负责导入。
- engine.js、gate.js、recommend.js 负责匹配、资格和排序。
- pages.js、workspace.js 负责简历、版本、记录和日历。各 CSS 文件控制界面与打印。
- pdf-local.js 内置 PDF.js 2.10.377 及 Apache 2.0 许可。文字版 PDF 可离线读取，扫描件需先提取文字。

本包为参赛应用源码和构建产物，不含作者的个人资料、历史版本、报名稿和研究材料。原仓库授权文件含作者账号，未随匿名展示包附带。对外发布源码前请向作者确认授权及署名，招聘信息及第三方组件的权利归其各自权利人。
