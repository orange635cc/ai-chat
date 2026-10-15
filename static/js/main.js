(function () {
    const messagesEl = document.getElementById('messages');
    const inputEl = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const typingEl = document.getElementById('typing-indicator');
    const statusEl = document.getElementById('status-badge');

    const sidebarEl = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const newChatBtn = document.getElementById('new-chat-btn');
    const sessionListEl = document.getElementById('session-list');

    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const settingsClose = document.getElementById('settings-close');
    const settingsCancel = document.getElementById('settings-cancel');
    const settingsSave = document.getElementById('settings-save');
    const apiKeyInput = document.getElementById('setting-api-key');
    const baseUrlInput = document.getElementById('setting-base-url');
    const modelInput = document.getElementById('setting-model');
    const apiKeyHint = document.getElementById('api-key-hint');

    const STORAGE_KEY = 'ai_chat_sessions_v1';
    const CURRENT_KEY = 'ai_chat_current_v1';

    let sessions = [];
    let currentSessionId = null;
    let isStreaming = false;

    function uid() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function saveToStorage() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
            localStorage.setItem(CURRENT_KEY, currentSessionId || '');
        } catch (e) {}
    }

    function loadFromStorage() {
        try {
            sessions = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            currentSessionId = localStorage.getItem(CURRENT_KEY) || null;
        } catch (e) {
            sessions = [];
            currentSessionId = null;
        }
    }

    function getCurrentSession() {
        return sessions.find(s => s.id === currentSessionId);
    }

    function createSession() {
        const session = { id: uid(), title: '新对话', messages: [], createdAt: Date.now() };
        sessions.unshift(session);
        currentSessionId = session.id;
        saveToStorage();
        renderSessionList();
        renderMessages();
        inputEl.focus();
    }

    function switchSession(id) {
        if (isStreaming || id === currentSessionId) return;
        currentSessionId = id;
        saveToStorage();
        renderSessionList();
        renderMessages();
    }

    function deleteSession(id) {
        if (isStreaming) return;
        sessions = sessions.filter(s => s.id !== id);
        if (currentSessionId === id) {
            currentSessionId = sessions.length ? sessions[0].id : null;
        }
        saveToStorage();
        renderSessionList();
        renderMessages();
    }

    function updateSessionTitle(session) {
        const firstUser = session.messages.find(m => m.role === 'user');
        if (firstUser) {
            session.title = firstUser.content.slice(0, 24) + (firstUser.content.length > 24 ? '...' : '');
        }
    }

    function renderSessionList() {
        sessionListEl.innerHTML = '';
        if (sessions.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'session-empty';
            empty.textContent = '暂无对话';
            sessionListEl.appendChild(empty);
            return;
        }
        sessions.forEach(s => {
            const item = document.createElement('div');
            item.className = 'session-item' + (s.id === currentSessionId ? ' active' : '');

            const title = document.createElement('div');
            title.className = 'session-title';
            title.textContent = s.title;
            title.addEventListener('click', () => switchSession(s.id));

            const del = document.createElement('button');
            del.className = 'session-delete';
            del.innerHTML = '&times;';
            del.title = '删除对话';
            del.addEventListener('click', function (e) {
                e.stopPropagation();
                deleteSession(s.id);
            });

            item.appendChild(title);
            item.appendChild(del);
            sessionListEl.appendChild(item);
        });
    }

    function renderMessages() {
        messagesEl.innerHTML = '';
        const session = getCurrentSession();
        if (!session || session.messages.length === 0) {
            const welcome = document.createElement('div');
            welcome.className = 'welcome-msg';
            welcome.innerHTML = '<h2>开始一段新对话</h2><p>在下方输入框中输入你的问题</p>';
            messagesEl.appendChild(welcome);
            return;
        }
        session.messages.forEach(function (msg, idx) {
            const el = createMessageEl(msg.role, msg.content, idx);
            messagesEl.appendChild(el);
        });
        scrollToBottom();
    }

    function createMessageEl(role, content, idx) {
        const wrap = document.createElement('div');
        wrap.className = 'message ' + role;
        wrap.dataset.idx = idx;

        const avatar = document.createElement('div');
        avatar.className = 'avatar ' + (role === 'user' ? 'user-avatar' : 'ai-avatar');
        avatar.textContent = role === 'user' ? '我' : 'AI';

        const contentWrap = document.createElement('div');
        contentWrap.className = 'message-content';

        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        bubble.innerHTML = escapeHtml(content);
        contentWrap.appendChild(bubble);

        if (role === 'user') {
            const actions = document.createElement('div');
            actions.className = 'message-actions';
            const editBtn = document.createElement('button');
            editBtn.className = 'edit-btn';
            editBtn.textContent = '编辑';
            editBtn.addEventListener('click', function () {
                startEdit(wrap, idx);
            });
            actions.appendChild(editBtn);
            contentWrap.appendChild(actions);
        }

        wrap.appendChild(avatar);
        wrap.appendChild(contentWrap);
        return wrap;
    }

    function startEdit(messageEl, idx) {
        if (isStreaming) return;
        const session = getCurrentSession();
        if (!session) return;
        const msg = session.messages[idx];
        if (!msg || msg.role !== 'user') return;

        const bubble = messageEl.querySelector('.bubble');
        const actions = messageEl.querySelector('.message-actions');
        if (actions) actions.classList.add('hidden');

        const original = msg.content;
        bubble.innerHTML = '';

        const textarea = document.createElement('textarea');
        textarea.className = 'edit-textarea';
        textarea.value = original;
        bubble.appendChild(textarea);

        const actionDiv = document.createElement('div');
        actionDiv.className = 'edit-actions';

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'edit-cancel';
        cancelBtn.textContent = '取消';

        const saveBtnEl = document.createElement('button');
        saveBtnEl.className = 'edit-save';
        saveBtnEl.textContent = '保存';

        actionDiv.appendChild(cancelBtn);
        actionDiv.appendChild(saveBtnEl);
        bubble.appendChild(actionDiv);

        textarea.focus();
        textarea.style.height = 'auto';
        textarea.style.height = Math.max(textarea.scrollHeight, 60) + 'px';
        textarea.addEventListener('input', function () {
            textarea.style.height = 'auto';
            textarea.style.height = Math.max(textarea.scrollHeight, 60) + 'px';
        });

        function restore() {
            bubble.innerHTML = escapeHtml(original);
            if (actions) actions.classList.remove('hidden');
        }

        cancelBtn.addEventListener('click', restore);

        saveBtnEl.addEventListener('click', function () {
            const newContent = textarea.value.trim();
            if (!newContent) {
                restore();
                return;
            }
            session.messages[idx].content = newContent;
            session.messages = session.messages.slice(0, idx + 1);
            updateSessionTitle(session);
            saveToStorage();
            renderMessages();
            renderSessionList();
            regenerateResponse();
        });

        textarea.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                saveBtnEl.click();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                restore();
            }
        });
    }

    function scrollToBottom() {
        const area = messagesEl.parentElement;
        area.scrollTop = area.scrollHeight;
    }

    function setInputEnabled(enabled) {
        inputEl.disabled = !enabled;
        sendBtn.disabled = !enabled;
    }

    function autoResize() {
        inputEl.style.height = 'auto';
        inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + 'px';
    }

    function appendAssistantBubble() {
        const wrap = document.createElement('div');
        wrap.className = 'message assistant';

        const avatar = document.createElement('div');
        avatar.className = 'avatar ai-avatar';
        avatar.textContent = 'AI';

        const contentWrap = document.createElement('div');
        contentWrap.className = 'message-content';

        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        contentWrap.appendChild(bubble);

        wrap.appendChild(avatar);
        wrap.appendChild(contentWrap);
        messagesEl.appendChild(wrap);
        return bubble;
    }

    async function streamChat(history, userMessage, assistantBubble) {
        let assistantText = '';
        try {
            const resp = await fetch('/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userMessage, history: history }),
            });

            if (!resp.ok) {
                let errMsg = '请求失败 (' + resp.status + ')';
                try {
                    const errData = await resp.json();
                    errMsg = errData.error || errMsg;
                } catch (e) {}
                assistantBubble.classList.add('error');
                assistantBubble.innerHTML = escapeHtml(errMsg);
                return null;
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';
            let hadError = false;

            while (true) {
                const result = await reader.read();
                if (result.done) break;
                buffer += decoder.decode(result.value, { stream: true });

                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed.startsWith('data:')) continue;
                    const data = trimmed.slice(5).trim();
                    if (data === '[DONE]') continue;
                    try {
                        const obj = JSON.parse(data);
                        if (obj.error) {
                            assistantBubble.classList.add('error');
                            assistantBubble.innerHTML = escapeHtml(obj.error);
                            hadError = true;
                        } else if (obj.content) {
                            assistantText += obj.content;
                            assistantBubble.innerHTML = escapeHtml(assistantText);
                            scrollToBottom();
                        }
                    } catch (e) {}
                }
            }
            return hadError ? null : assistantText;
        } catch (e) {
            assistantBubble.classList.add('error');
            assistantBubble.innerHTML = escapeHtml('网络错误：' + e.message);
            return null;
        }
    }

    async function sendMessage() {
        const text = inputEl.value.trim();
        if (!text || isStreaming) return;

        let session = getCurrentSession();
        if (!session) {
            createSession();
            session = getCurrentSession();
        }

        session.messages.push({ role: 'user', content: text });
        updateSessionTitle(session);

        inputEl.value = '';
        autoResize();
        renderMessages();
        renderSessionList();
        saveToStorage();

        setInputEnabled(false);
        isStreaming = true;
        typingEl.classList.remove('hidden');

        const assistantBubble = appendAssistantBubble();
        const history = session.messages.slice(0, -1).map(function (m) {
            return { role: m.role, content: m.content };
        });

        const result = await streamChat(history, text, assistantBubble);

        typingEl.classList.add('hidden');
        isStreaming = false;
        setInputEnabled(true);

        if (result) {
            session.messages.push({ role: 'assistant', content: result });
            saveToStorage();
        }
        inputEl.focus();
    }

    async function regenerateResponse() {
        const session = getCurrentSession();
        if (!session) return;

        const lastMsg = session.messages[session.messages.length - 1];
        if (!lastMsg || lastMsg.role !== 'user') return;

        setInputEnabled(false);
        isStreaming = true;
        typingEl.classList.remove('hidden');

        const assistantBubble = appendAssistantBubble();
        const history = session.messages.slice(0, -1).map(function (m) {
            return { role: m.role, content: m.content };
        });

        const result = await streamChat(history, lastMsg.content, assistantBubble);

        typingEl.classList.add('hidden');
        isStreaming = false;
        setInputEnabled(true);

        if (result) {
            session.messages.push({ role: 'assistant', content: result });
            saveToStorage();
        }
        inputEl.focus();
    }

    async function checkHealth() {
        try {
            const resp = await fetch('/config');
            const data = await resp.json();
            updateStatus(data.api_configured, data.model);
        } catch (e) {
            updateStatus(false, '');
        }
    }

    function updateStatus(configured, model) {
        if (configured) {
            statusEl.textContent = '已就绪 · ' + model;
            statusEl.className = 'status-badge ok';
        } else {
            statusEl.textContent = '未配置密钥';
            statusEl.className = 'status-badge warning';
        }
    }

    function openSettings() {
        settingsModal.classList.remove('hidden');
        apiKeyInput.value = '';
        baseUrlInput.value = '';
        modelInput.value = '';
        apiKeyHint.textContent = '加载中...';
        loadSettings();
    }

    function closeSettings() {
        settingsModal.classList.add('hidden');
    }

    async function loadSettings() {
        try {
            const resp = await fetch('/settings');
            const data = await resp.json();
            apiKeyInput.value = data.api_key || '';
            baseUrlInput.value = data.base_url || '';
            modelInput.value = data.model || '';
            if (data.api_key_set) {
                apiKeyHint.textContent = '当前密钥：' + data.api_key + '（留空则不修改，直接输入新密钥可覆盖）';
            } else {
                apiKeyHint.textContent = '尚未配置密钥，请输入 API Key';
            }
        } catch (e) {
            apiKeyHint.textContent = '加载设置失败';
        }
    }

    async function saveSettings() {
        settingsSave.disabled = true;
        settingsSave.textContent = '保存中...';
        try {
            const body = {};
            const keyVal = apiKeyInput.value.trim();
            if (keyVal) body.api_key = keyVal;
            body.base_url = baseUrlInput.value.trim();
            body.model = modelInput.value.trim();

            const resp = await fetch('/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await resp.json();
            if (data.success) {
                apiKeyInput.value = data.api_key || '';
                if (data.api_key_set) {
                    apiKeyHint.textContent = '已保存。当前密钥：' + data.api_key;
                } else {
                    apiKeyHint.textContent = '已保存，但未设置密钥';
                }
                updateStatus(data.api_key_set, data.model);
                setTimeout(closeSettings, 600);
            } else {
                apiKeyHint.textContent = '保存失败';
            }
        } catch (e) {
            apiKeyHint.textContent = '保存失败：' + e.message;
        } finally {
            settingsSave.disabled = false;
            settingsSave.textContent = '保存';
        }
    }

    sendBtn.addEventListener('click', sendMessage);
    inputEl.addEventListener('input', autoResize);
    inputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    newChatBtn.addEventListener('click', function () {
        if (!isStreaming) createSession();
    });
    sidebarToggle.addEventListener('click', function () {
        sidebarEl.classList.toggle('collapsed');
    });

    settingsBtn.addEventListener('click', openSettings);
    settingsClose.addEventListener('click', closeSettings);
    settingsCancel.addEventListener('click', closeSettings);
    settingsSave.addEventListener('click', saveSettings);
    settingsModal.addEventListener('click', function (e) {
        if (e.target === settingsModal) closeSettings();
    });

    loadFromStorage();
    if (!currentSessionId && sessions.length === 0) {
        createSession();
    } else if (currentSessionId && !getCurrentSession()) {
        currentSessionId = sessions.length ? sessions[0].id : null;
    }
    renderSessionList();
    renderMessages();
    checkHealth();
    inputEl.focus();
})();