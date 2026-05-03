# WebSocket-Fullstack-Learn

WebSocket实时通信演示系统，包含完整的前后端实现，单个服务器部署可用。

## 功能特性

### 前端 (WebSocket Class)
- ✅ 自动重连机制（指数退避+随机抖动策略）
- ✅ 心跳保活机制
- ✅ 消息队列（连接断开时缓存消息）
- ✅ 连接状态管理
- ✅ 事件回调系统
- ✅ 私聊和群聊功能
- ✅ 用户列表管理

### 后端 (FastAPI)
- ✅ WebSocket连接管理
- ✅ 心跳响应
- ✅ 消息广播/群聊功能
- ✅ 私聊功能
- ✅ 用户状态管理
- ✅ 定时服务器时间推送
- ✅ 连接健康检查

## 项目结构

```
websocket/
├── fe/                    # 前端文件
│   ├── index.html        # 主页面
│   └── websocket.js      # WebSocket封装类
└── server/               # 后端文件
    ├── main.py          # FastAPI服务器
    └── requirements.txt # Python依赖
```

## 快速开始

### 1. 启动后端服务器

```bash
# 1.
cd server
# 2. 创建虚拟环境
python -m venv venv # windows bash
# 3. 激活虚拟环境
source venv/bin/activate # mac/linux
venv\Scripts\activate # windows bash
venv\Scripts\Activate.ps1 # windows powershell
# 4. 安装依赖
pip install -r requirements.txt
# 5. 启动服务器
uvicorn main:app --host 0.0.0.0 --port 8000 --reload # uvicorn
python main.py # python
```

服务器将在 `http://localhost:8000` 启动

### 2. 启动前端

直接在浏览器中打开 `fe/index.html` 文件，或使用本地服务器：

```bash
cd fe
python -m http.server 8080
```

然后在浏览器中访问 `http://localhost:8080`

## 技术栈

### 前端
- 原生JavaScript
- WebSocket API
- CSS3 (Flexbox, Grid, Animations)

### 后端
- Python 3.7+
- FastAPI
- Uvicorn
- WebSockets