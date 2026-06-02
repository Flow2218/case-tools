# case-tools 启动和部署说明

## 项目位置

```bash
/Users/young/Documents/Projects/yupao/wecom-interact-agent/case-tools
```

## 本机启动

只给自己电脑访问时，使用本机启动：

```bash
cd /Users/young/Documents/Projects/yupao/wecom-interact-agent/case-tools
PORT=5180 npm run dev
```

浏览器访问：

```text
http://127.0.0.1:5180/
```

## 局域网访问

如果要让同一个局域网或 VPN 内的设备访问，需要监听 `0.0.0.0`：

```bash
cd /Users/young/Documents/Projects/yupao/wecom-interact-agent/case-tools
HOST=0.0.0.0 PORT=5180 npm run dev
```

访问你的局域网 IP，例如：

```text
http://10.254.13.49:5180/
```

如果本机 IP 变化，可以用下面命令查看：

```bash
ifconfig | grep "inet "
```

## 更新表格数据

页面左上角有“更新表格”按钮，点击后选择要上传的 `.xlsx` 表格文件，系统会用新表格更新页面数据。

只能选择 `.xlsx` 格式。如果选择了其他格式，页面会提示“表格格式不对，请选择 .xlsx 格式文件”。

也可以手动执行：

```bash
cd /Users/young/Documents/Projects/yupao/wecom-interact-agent/case-tools
npm run build:data
```

## 常见问题

### 端口被占用

查看 5180 端口：

```bash
lsof -nP -iTCP:5180 -sTCP:LISTEN
```

如果已有旧服务占用，可以停止对应进程，或换一个端口启动：

```bash
PORT=5181 npm run dev
```

### 同事打不开局域网地址

检查以下几项：

- 启动命令是否用了 `HOST=0.0.0.0`。
- 同事是否和你在同一个局域网或 VPN。
- macOS 防火墙是否拦截了 Node.js 入站连接。
- 访问地址里的 IP 是否是当前机器最新局域网 IP。

### 上传表格后页面没有变化

点击页面左上角“更新表格”，选择新的 `.xlsx` 文件后等待页面刷新数据。
