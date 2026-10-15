import os
import json
import logging
from flask import Flask, request, jsonify, render_template, Response, stream_with_context
from flask_cors import CORS
import requests
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config.json')

DEFAULTS = {
    'base_url': 'https://api.deepseek.com/v1',
    'model': 'deepseek-flash',
}


def load_user_config():
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def save_user_config(data):
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def get_config():
    user_cfg = load_user_config()
    return {
        'api_key': user_cfg.get('api_key') or os.environ.get('OPENAI_API_KEY', ''),
        'base_url': user_cfg.get('base_url') or os.environ.get('OPENAI_BASE_URL', DEFAULTS['base_url']),
        'model': user_cfg.get('model') or os.environ.get('OPENAI_MODEL', DEFAULTS['model']),
    }


def mask_key(key):
    if not key:
        return ''
    if len(key) <= 8:
        return '*' * len(key)
    return key[:4] + '*' * (len(key) - 8) + key[-4:]


@app.route('/health')
def health():
    config = get_config()
    return jsonify({
        'status': 'ok',
        'model': config['model'],
        'api_configured': bool(config['api_key']),
    })


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/config', methods=['GET'])
def get_client_config():
    config = get_config()
    return jsonify({
        'model': config['model'],
        'api_configured': bool(config['api_key']),
    })


@app.route('/settings', methods=['GET', 'POST'])
def settings():
    if request.method == 'GET':
        config = get_config()
        return jsonify({
            'api_key': mask_key(config['api_key']),
            'api_key_set': bool(config['api_key']),
            'base_url': config['base_url'],
            'model': config['model'],
        })

    data = request.get_json(silent=True) or {}
    user_cfg = load_user_config()

    if 'api_key' in data:
        new_key = (data.get('api_key') or '').strip()
        if new_key and '*' not in new_key:
            user_cfg['api_key'] = new_key
    if 'base_url' in data:
        user_cfg['base_url'] = (data.get('base_url') or '').strip() or DEFAULTS['base_url']
    if 'model' in data:
        user_cfg['model'] = (data.get('model') or '').strip() or DEFAULTS['model']

    save_user_config(user_cfg)
    config = get_config()
    logger.info('设置已更新: model=%s, base_url=%s', config['model'], config['base_url'])

    return jsonify({
        'success': True,
        'api_key': mask_key(config['api_key']),
        'api_key_set': bool(config['api_key']),
        'base_url': config['base_url'],
        'model': config['model'],
    })


@app.route('/chat', methods=['POST'])
def chat():
    data = request.get_json(silent=True) or {}
    user_message = (data.get('message') or '').strip()
    if not user_message:
        return jsonify({'error': '消息不能为空'}), 400

    config = get_config()
    if not config['api_key']:
        return jsonify({'error': '未配置 API 密钥，请点击右上角设置按钮配置 OPENAI_API_KEY'}), 401

    history = data.get('history') or []
    messages = []
    for item in history:
        if item.get('role') in ('user', 'assistant') and item.get('content'):
            messages.append({'role': item['role'], 'content': item['content']})
    messages.append({'role': 'user', 'content': user_message})

    headers = {
        'Authorization': f'Bearer {config["api_key"]}',
        'Content-Type': 'application/json',
    }
    payload = {
        'model': config['model'],
        'messages': messages,
        'stream': True,
    }

    api_url = config['base_url'].rstrip('/') + '/chat/completions'

    def generate():
        try:
            with requests.post(api_url, headers=headers, json=payload, stream=True, timeout=60) as resp:
                if resp.status_code != 200:
                    error_text = resp.text
                    logger.error('API 请求失败: %s %s', resp.status_code, error_text)
                    yield f'data: {json.dumps({"error": f"API 错误 ({resp.status_code}): {error_text}"}, ensure_ascii=False)}\n\n'
                    return

                for line in resp.iter_lines(decode_unicode=True):
                    if not line:
                        continue
                    if line.startswith('data:'):
                        line = line[5:].strip()
                    if line == '[DONE]':
                        yield 'data: [DONE]\n\n'
                        return
                    try:
                        chunk = json.loads(line)
                        choices = chunk.get('choices') or []
                        if choices:
                            delta = choices[0].get('delta') or {}
                            content = delta.get('content')
                            if content:
                                yield f'data: {json.dumps({"content": content}, ensure_ascii=False)}\n\n'
                    except json.JSONDecodeError:
                        logger.warning('无法解析的流数据: %s', line)
                        continue
        except requests.exceptions.RequestException as e:
            logger.error('请求异常: %s', e)
            yield f'data: {json.dumps({"error": f"请求异常: {str(e)}"}, ensure_ascii=False)}\n\n'

    return Response(stream_with_context(generate()), mimetype='text/event-stream')


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)