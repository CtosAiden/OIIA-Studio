OIIA 旋转猫合成器 V10  |  离线版源码

这是可编辑的 HTML、CSS 和 JavaScript 项目。模型、运行库、采样和图片随源码提供。
请先解压，在含 src 和 tools 的目录打开终端。使用 Python 3.8 或更新版本即可，无需安装其他包。

操作                  Windows                    macOS / Linux
运行源码              py -3 tools/serve.py       python3 tools/serve.py
构建独立离线版        py -3 tools/build.py       python3 tools/build.py

GitHub Pages 网页版
  本项目会通过 GitHub Actions 将 src 目录发布到
  https://ctosaiden.github.io/OIIA-Studio/
  推送到 main 分支后会自动部署，
  也可在 GitHub 仓库的 Actions 页面手动运行「Deploy to GitHub Pages」。

运行源码会启动仅本机可访问的服务。浏览器中刷新即可查看修改，按 Ctrl+C 停止服务。
构建后可双击生成的 OIIA.html。请在 src 目录内修改代码，重新构建会覆盖 OIIA.html。
如果要部署多文件版，请将整个 src 目录的内容按原结构放到静态网站根目录。

V10 自动选字
  src/pronunciation.js 的 matchPronunciation 函数根据元音主体选择 O、I₁、I₂、A。
  其中 isOpen 和 openShare 控制 A 的判断。自动选字允许重复。
  src/engine.js 的 vowelOf 决定实际播放哪个采样，手动选字优先。
  src/app.js 的 rematch 按钮处理旧工程的「全曲重选」，保留已手动指定的字。

项目结构
  OIIA.html        构建时生成的独立入口
  src/index.html   可编辑的多文件入口，使用本地服务访问
  src/style.css    界面样式
  src/app.js       时间轴、编辑器、试听、导入与导出
  src/engine.js    音频引擎与 MIDI 处理
  src/analyze.js   音高检测、旋律与音节分析
  src/separate.js  人声分离
  src/pronunciation.js、src/singing.js   选字、转音及工程处理
  src/stage.js     猫图处理
  src/             另含本地模型、运行库、WAV 采样、图片、示例与许可文件
  tools/           独立版资源加载代码、构建和本地预览工具
  SOURCES.txt      第三方素材来源和许可索引

示例曲
  内置两首 MIDI 示例：「G大调小步舞曲」（src/demo.mid）与
  「Never Gonna Give You Up」（src/never-gonna-give-you-up.mid）。
  在「导入音乐」弹窗底部选择示例曲后点「载入示例曲」。

导入与调整
  · 带伴奏的歌曲选「逐字演唱」。本机先分离主唱，再估计字界、元音与音高曲线。
  · 已经分离的人声或清唱选「人声干轨」。纯音乐选「按音符」。MIDI 可直接导入。
  · 自动选字允许重复。快唱、和声或强伴奏可能影响断字和音高，可用「对照原唱」比对。
  · 导入旧版逐字工程后，打开「编辑旋律」并点「全曲重选」，可用新算法更新自动选字。
    需要工程带有对照人声。手动换字、音高和转音不变，试听后点「应用」并另存工程。
  · 字数不准可用「校准字数」，也可在编辑器中拆字、合字或换字。
  · 调转音时选中一个字，选「转音位置」和「目标音」。如果一个字本来应唱平，
    选好目标音后点「整字定音」，试听前后，再点「应用」。只想减弱起伏可选「平滑本字」。
  · WAV 导出为 24 kHz、16 位单声道，可导出混音或单独猫声。MIDI 只保存主旋律音符。
    要保留唱字、转音曲线和伴奏请保存 JSON。若有对照原唱，JSON 也包含这部分音频。
    JSON 只保存当前模式，重新打开后请确认音量、移调、音色等混音设置。

使用限制
  · 文件上限 100 MB，音频最长 10 分钟。浏览器决定支持哪些音频编码。
  · 分离人声需要 WebAssembly SIMD。较长的歌处理较慢并且占用较多内存。
    如处理失败，尝试较短片段、较新的桌面浏览器，或直接导入已分离的人声。
  · 如果默认程序打开的是源代码，请右键 OIIA.html，选「打开方式」并选择浏览器。
    若本机策略禁止本地网页启动工作线程，可用下方的本地服务方式。

