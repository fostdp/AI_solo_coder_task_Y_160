# 风力发电机叶片颤振模拟平台 - 工程化版本

基于 Vite + Vue 3 + SSR 的专业气弹稳定性分析平台。

## ✨ 功能特性

### 核心功能
- **气弹稳定性分析** - 统一的结构阻尼、失速气动力、模态求解框架
- **复特征值求解** - 雅可比迭代法求解对称矩阵特征值
- **动态失速模型** - 改进的Beddoes-Leishman模型，含涡流延迟效应
- **Canvas分层渲染** - 5层分离渲染（背景、涡街、叶片、气动力、UI图表）
- **服务端渲染** - Vite SSR首屏优化
- **频谱可视化** - DFT频谱分析与模态参数自动提取

### 工程化特性
- ✅ Vite 6 + Vue 3 构建
- ✅ 服务端渲染 (SSR)
- ✅ 代码分割与懒加载
- ✅ Nginx反向代理 + gzip/brotli压缩
- ✅ Docker容器化部署
- ✅ RESTful API设计
- ✅ SQLite数据持久化

## 📁 项目结构

```
flutter-simulation/
├── src/
│   ├── components/
│   │   ├── FlutterSimulation.vue    # 主模拟组件（5层Canvas）
│   │   └── ControlPanel.vue          # 控制面板组件
│   ├── aeroelastic_framework.js      # 气弹稳定性核心库
│   ├── App.vue                       # 根组件
│   ├── entry-client.js               # 客户端入口
│   ├── entry-server.js               # 服务端入口
│   └── style.css                     # 全局样式
├── server/
│   ├── ssr-server.js                 # SSR服务器
│   └── api-server.js                 # API服务器（增强版）
├── deploy/
│   └── nginx.conf                    # Nginx配置
├── public/                           # 静态资源
├── dist/                             # 构建输出
│   ├── client/                       # 客户端构建
│   └── server/                       # 服务端构建
├── vite.config.js                    # Vite配置
├── Dockerfile                        # Docker镜像
├── docker-compose.yml                # 容器编排
├── start.sh / start.bat              # 启动脚本
└── package.json
```

## 🚀 快速开始

### 开发模式
```bash
# 安装依赖
npm install

# 启动API服务器
npm run api

# 启动SSR开发服务器（另开终端）
npm run dev
```

访问: http://localhost:3000

### 生产构建
```bash
# 构建生产版本
npm run build

# 启动生产服务器
npm start
```

### 一键启动（Windows）
```bash
start.bat
```

### Docker部署
```bash
# 构建并启动所有服务
docker-compose up -d

# 查看状态
docker-compose ps

# 停止服务
docker-compose down
```

## 🎨 Canvas分层架构

采用5层Canvas分离渲染，提升性能：

| 层级 | Canvas ID | 内容 | 说明 |
|------|-----------|------|------|
| 1 | backgroundLayer | 背景网格、参考线 | 静态，仅绘制一次 |
| 2 | vortexLayer | 尾流涡街 | 动态，每帧更新 |
| 3 | bladeLayer | 叶片截面振动 | 动态，每帧更新 |
| 4 | aeroLayer | 升力/阻力矢量 | 动态，每帧更新 |
| 5 | uiLayer | 气动力曲线图 | 动态，每帧更新 |

## 🔌 API接口

### 气象参数
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/weather` | 获取气象参数历史 |
| POST | `/api/weather` | 保存气象参数 |

### 颤振快照
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/snapshots` | 获取快照列表 |
| GET | `/api/snapshots/:id` | 获取单条快照详情（含模态分析） |
| POST | `/api/snapshots` | 保存快照 |
| DELETE | `/api/snapshots/:id` | 删除快照 |

### 模态分析
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/modal-analysis` | 模态参数自动提取 |
| GET | `/api/spectrum/:snapshotId` | 获取频谱可视化数据 |
| GET | `/api/flutter-boundary` | 获取颤振边界点 |
| GET | `/api/statistics` | 获取统计数据 |

## 📊 新增API详解

### POST `/api/modal-analysis`
自动从时域数据或频谱数据中提取模态参数：

**请求体:**
```json
{
  "spectrum_data": [{"frequency": 1.2, "magnitude": 0.8}, ...],
  "natural_frequency": 2.0,
  "time_series": [0.1, 0.3, -0.2, ...]
}
```

**响应:**
```json
{
  "success": true,
  "modal_analysis": {
    "modes": [
      {"frequency": 1.59, "magnitude": 0.95, "modeOrder": 1},
      {"frequency": 3.18, "magnitude": 0.45, "modeOrder": 2}
    ],
    "dampingRatios": [0.02, 0.015],
    "dominantMode": {...}
  }
}
```

### GET `/api/spectrum/:snapshotId`
返回频谱数据及峰值标注，可直接用于图表渲染：

```json
{
  "has_spectrum": true,
  "chart_data": {
    "labels": ["0.00", "0.10", "0.20", ...],
    "datasets": [...],
    "peaks": [
      {"x": 1.59, "y": 0.95, "label": "第1阶模态 (1.59Hz)"}
    ]
  }
}
```

## 🔧 配置说明

### Vite配置 (`vite.config.js`)
- 自动代理 `/api` 请求到API服务器
- 代码分割：vue、aeroelastic单独打包
- SourceMap生成便于调试

### Nginx配置 (`deploy/nginx.conf`)
- gzip压缩等级6，覆盖所有主要文件类型
- brotli压缩支持
- 静态资源1年缓存，HTML1小时缓存
- API响应缓存1分钟
- 安全头配置（CSP、XSS等）

### SSR配置
- 首屏数据预加载
- SEO友好的meta标签注入
- 客户端水合（Hydration）优化

## 📈 性能优化

### 首屏优化
- ✅ 服务端渲染减少首屏白屏时间
- ✅ 关键CSS内联
- ✅ 代码分割按需加载
- ✅ 静态资源CDN友好的缓存策略

### 渲染性能
- ✅ Canvas分层渲染，减少重绘区域
- ✅ requestAnimationFrame动画循环
- ✅ DPR适配，高清屏清晰显示
- ✅ 涡旋对象池复用

### 后端优化
- ✅ API响应缓存
- ✅ 数据库索引优化
- ✅ gzip/brotli压缩传输
- ✅ Keep-Alive连接复用

## 🧪 测试

```bash
# 单元测试（气弹框架）
npm run test:unit

# 功能测试（端到端）
npm run test:e2e
```

## 🛠️ 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端框架 | Vue | 3.5 |
| 构建工具 | Vite | 6.0 |
| 服务端渲染 | Vite SSR | - |
| 后端 | Express | 5.2 |
| 数据库 | sql.js | 1.14 |
| 代理服务器 | Nginx | Alpine |
| 容器化 | Docker | - |

## 📝 部署清单

部署前检查清单：

- [ ] 构建生产版本 `npm run build`
- [ ] 配置Nginx反向代理
- [ ] 启用gzip/brotli压缩
- [ ] 配置HTTPS证书（生产环境）
- [ ] 设置数据库文件权限
- [ ] 配置进程守护（PM2/systemd）
- [ ] 配置日志轮转
- [ ] 配置监控告警

## 🤝 开发规范

- 使用ES模块（`type: module`）
- 组件采用Composition API
- 遵循Vue 3最佳实践
- API遵循RESTful规范

## 📄 许可证

ISC License
