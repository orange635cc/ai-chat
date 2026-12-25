# AI Chat · AI 问答助手

一个轻量的 AI 对话网页应用，Vibe Coding 课程项目（2025 年 10 月）。后端用 Flask 代理任意 OpenAI 兼容接口，前端是原生 HTML/CSS/JS，支持流式回复。

## 功能

- 对话问答，回复流式输出
- 设置页可在线修改 API 地址、模型与密钥，保存到本地 `config.json`（密钥回显时自动打码）
- 默认接 DeepSeek 官方接口（`deepseek-flash`），换任何 OpenAI 兼容服务只需改配置
- `/health` 健康检查接口

## 快速开始

```bash
pip install -r requirements.txt
cp .env.example .env   # 填入你的 API 密钥
python app.py
```

浏览器打开 http://127.0.0.1:5000 即可。

## 配置

| 环境变量 | 说明 | 默认值 |
| --- | --- | --- |
| `OPENAI_API_KEY` | API 密钥（必填） | — |
| `OPENAI_BASE_URL` | 接口地址 | `https://api.deepseek.com/v1` |
| `OPENAI_MODEL` | 模型名称 | `deepseek-flash` |
| `PORT` | 服务端口 | `5000` |

也可以启动后在网页设置页里改，优先级高于环境变量。

## 结构

```
app.py              Flask 后端（/chat、/settings、/config、/health）
templates/index.html  页面
static/             样式与前端脚本
```
