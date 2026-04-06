// === State ===
let teamDesignResult = null;
let currentRequirement = '';
let domainData = null;        // Step 1 결과
let editedAgents = [];        // 체크포인트 1에서 사용자가 편집한 에이전트
let agentPrompts = [];        // Step 2 결과
let patternData = null;       // Step 3 결과
let selectedPattern = null;   // 체크포인트 2에서 사용자가 선택한 패턴
let agentRelationships = [];  // 에이전트 관계

// === Init ===
document.addEventListener('DOMContentLoaded', () => {
    mermaid.initialize({ startOnLoad: false, theme: 'default' });
    loadExamples();
});

// === Load Examples ===
async function loadExamples() {
    try {
        const res = await fetch('/api/examples');
        const examples = await res.json();
        const container = document.getElementById('examples');
        container.innerHTML = examples.map(ex =>
            `<button class="example-btn" onclick="fillExample('${ex.requirement.replace(/'/g, "\\'")}')">${ex.label}</button>`
        ).join('');
    } catch (e) {
        console.error('Failed to load examples:', e);
    }
}

function fillExample(text) {
    document.getElementById('requirement').value = text;
}

// =============================================================================
// Phase 1: 도메인 분석 → 체크포인트 1
// =============================================================================

async function startAnalysis() {
    currentRequirement = document.getElementById('requirement').value.trim();
    if (!currentRequirement) return;

    // UI Reset
    setButtonLoading('buildBtn', true);
    resetProgress();
    hideAllCheckpoints();
    document.getElementById('progressSection').style.display = 'block';
    document.getElementById('resultsSection').style.display = 'none';
    teamDesignResult = null;

    try {
        const res = await fetch('/api/build-team/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requirement: currentRequirement }),
        });
        await processSSE(res, handlePhase1Event);
    } catch (e) {
        console.error('Analysis failed:', e);
        document.getElementById('progressLabel').textContent = '오류가 발생했습니다.';
    } finally {
        setButtonLoading('buildBtn', false);
    }
}

function handlePhase1Event(data) {
    const { step, status, label, data: payload } = data;
    if (label) document.getElementById('progressLabel').textContent = label;

    if (status === 'running') {
        updateStepState(step, 'active');
    } else if (status === 'checkpoint' && step === 1) {
        updateStepState(1, 'done');
        domainData = payload;
        editedAgents = payload.agents || [];
        agentRelationships = payload.agent_relationships || [];
        renderAgentEditor(editedAgents);
        document.getElementById('checkpoint1').style.display = 'block';
    } else if (status === 'error') {
        document.getElementById('progressLabel').textContent = label;
    }
}

// =============================================================================
// 체크포인트 1: 에이전트 편집 UI
// =============================================================================

function renderAgentEditor(agents) {
    const container = document.getElementById('agentEditor');
    container.innerHTML = agents.map((agent, i) => `
        <div class="agent-edit-item" data-index="${i}">
            <div class="agent-edit-header">
                <span class="agent-edit-model ${agent.model_recommendation || 'haiku'}">${(agent.model_recommendation || 'haiku').toUpperCase()}</span>
                <input type="text" class="agent-edit-name" value="${escapeAttr(agent.name)}" placeholder="에이전트 이름" data-field="name" data-index="${i}">
                <button class="btn-remove" onclick="removeAgent(${i})" title="삭제">×</button>
            </div>
            <input type="text" class="agent-edit-role" value="${escapeAttr(agent.role)}" placeholder="역할 설명" data-field="role" data-index="${i}">
            <div class="agent-edit-tools">
                <span class="tools-label">도구:</span>
                <input type="text" class="agent-edit-tools-input" value="${(agent.required_tools || []).join(', ')}" placeholder="도구1, 도구2, ..." data-field="required_tools" data-index="${i}">
            </div>
        </div>
    `).join('');
}

function removeAgent(index) {
    editedAgents.splice(index, 1);
    renderAgentEditor(editedAgents);
}

function addAgent() {
    editedAgents.push({
        name: "새 에이전트",
        name_en: "new_agent",
        role: "",
        responsibilities: [],
        required_tools: [],
        model_recommendation: "haiku",
        model_reason: "",
    });
    renderAgentEditor(editedAgents);
    // 새로 추가된 에이전트로 스크롤
    const editor = document.getElementById('agentEditor');
    editor.scrollTop = editor.scrollHeight;
}

function collectEditedAgents() {
    const items = document.querySelectorAll('.agent-edit-item');
    return Array.from(items).map((item, i) => {
        const original = editedAgents[i] || {};
        const name = item.querySelector('[data-field="name"]').value;
        const role = item.querySelector('[data-field="role"]').value;
        const toolsStr = item.querySelector('[data-field="required_tools"]').value;
        const tools = toolsStr ? toolsStr.split(',').map(t => t.trim()).filter(Boolean) : [];
        return {
            ...original,
            name: name,
            name_en: original.name_en || name.toLowerCase().replace(/\s+/g, '_'),
            role: role,
            required_tools: tools,
        };
    });
}

// =============================================================================
// Phase 2: 프롬프트 생성 + 패턴 추천 → 체크포인트 2
// =============================================================================

async function proceedToDesign() {
    editedAgents = collectEditedAgents();
    if (editedAgents.length === 0) {
        showToast('에이전트를 최소 1개 이상 추가해주세요.');
        return;
    }

    document.getElementById('checkpoint1').style.display = 'none';
    const btn = document.querySelector('#checkpoint1 .btn-primary');
    setButtonLoading(btn, true);

    try {
        const res = await fetch('/api/build-team/design', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                requirement: currentRequirement,
                agents: editedAgents,
                agent_relationships: agentRelationships,
            }),
        });
        await processSSE(res, handlePhase2Event);
    } catch (e) {
        console.error('Design failed:', e);
        document.getElementById('progressLabel').textContent = '오류가 발생했습니다.';
    } finally {
        setButtonLoading(btn, false);
    }
}

function handlePhase2Event(data) {
    const { step, status, label, data: payload } = data;
    if (label) document.getElementById('progressLabel').textContent = label;

    if (status === 'running') {
        updateStepState(step, 'active');
    } else if (status === 'done' && step === 2) {
        updateStepState(2, 'done');
        agentPrompts = payload;
    } else if (status === 'checkpoint' && step === 3) {
        updateStepState(3, 'done');
        agentPrompts = payload.agent_prompts;
        patternData = payload.pattern;
        agentRelationships = payload.relationships || [];
        renderPatternSelector(patternData);
        document.getElementById('checkpoint2').style.display = 'block';
    } else if (status === 'error') {
        document.getElementById('progressLabel').textContent = label;
    }
}

// =============================================================================
// 체크포인트 2: 패턴 선택 UI
// =============================================================================

function renderPatternSelector(pattern) {
    const container = document.getElementById('patternSelector');
    const recommended = pattern.recommended_pattern;
    const alternative = pattern.alternative_pattern;
    selectedPattern = recommended;

    const patterns = [
        { id: 'agent_as_tools', name: 'Agent as Tools', desc: 'Orchestrator가 Sub-Agent를 Tool처럼 호출', icon: '🎯' },
        { id: 'swarm', name: 'Swarm', desc: '에이전트들이 자율적으로 handoff하며 협업', icon: '🐝' },
        { id: 'graph', name: 'Graph', desc: 'DAG로 실행 순서와 의존성을 명시적 정의', icon: '📊' },
    ];

    container.innerHTML = `
        <div class="pattern-recommendation">
            <span class="rec-badge">AI 추천</span>
            <span class="rec-text">${pattern.reason || ''}</span>
        </div>
        <div class="pattern-options">
            ${patterns.map(p => `
                <div class="pattern-option ${p.id === recommended ? 'selected recommended' : ''} ${p.id === alternative ? 'alternative' : ''}"
                     onclick="selectPattern('${p.id}')">
                    <div class="pattern-option-header">
                        <span class="pattern-icon">${p.icon}</span>
                        <span class="pattern-option-name">${p.name}</span>
                        ${p.id === recommended ? '<span class="rec-tag">추천</span>' : ''}
                        ${p.id === alternative ? '<span class="alt-tag">대안</span>' : ''}
                    </div>
                    <p class="pattern-option-desc">${p.desc}</p>
                </div>
            `).join('')}
        </div>
    `;
}

function selectPattern(patternId) {
    selectedPattern = patternId;
    document.querySelectorAll('.pattern-option').forEach(el => el.classList.remove('selected'));
    document.querySelector(`.pattern-option[onclick="selectPattern('${patternId}')"]`).classList.add('selected');
}

// =============================================================================
// Phase 3: 코드 생성 + 최종 통합
// =============================================================================

async function proceedToGenerate() {
    document.getElementById('checkpoint2').style.display = 'none';
    const btn = document.querySelector('#checkpoint2 .btn-primary');
    setButtonLoading(btn, true);

    // 원래 AI 추천 패턴을 보존하고, 사용자 선택 패턴을 별도로 전달
    const finalPattern = {
        ...patternData,
        ai_recommended_pattern: patternData.recommended_pattern,
        recommended_pattern: selectedPattern,
    };

    try {
        const res = await fetch('/api/build-team/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                agents: agentPrompts,
                relationships: agentRelationships,
                pattern: finalPattern,
            }),
        });
        await processSSE(res, handlePhase3Event);
    } catch (e) {
        console.error('Generate failed:', e);
        document.getElementById('progressLabel').textContent = '오류가 발생했습니다.';
    } finally {
        setButtonLoading(btn, false);
    }
}

function handlePhase3Event(data) {
    const { step, status, label, data: payload } = data;
    if (label) document.getElementById('progressLabel').textContent = label;

    if (status === 'running') {
        updateStepState(step, 'active');
    } else if (status === 'done' && step === 4) {
        updateStepState(4, 'done');
    } else if (status === 'done' && step === 5) {
        updateStepState(5, 'done');
        teamDesignResult = payload;
        renderResults(payload);
    } else if (status === 'error') {
        document.getElementById('progressLabel').textContent = label;
    }
}

// =============================================================================
// SSE 공통 처리
// =============================================================================

async function processSSE(res, handler) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop();

        for (const line of lines) {
            if (line.startsWith('data: ')) {
                try {
                    const data = JSON.parse(line.slice(6));
                    handler(data);
                } catch (e) {
                    console.warn('SSE parse error:', e);
                }
            }
        }
    }
}

// =============================================================================
// Progress UI
// =============================================================================

function resetProgress() {
    for (let i = 1; i <= 5; i++) {
        document.getElementById(`step${i}`).className = 'step';
    }
    for (let i = 1; i <= 4; i++) {
        document.getElementById(`line${i}`).className = 'step-line';
    }
    document.getElementById('progressLabel').textContent = '';
}

function updateStepState(step, state) {
    const el = document.getElementById(`step${step}`);
    el.className = `step ${state}`;

    if ((state === 'done' || state === 'active') && step > 1) {
        document.getElementById(`line${step - 1}`).className = 'step-line done';
    }
}

function hideAllCheckpoints() {
    document.getElementById('checkpoint1').style.display = 'none';
    document.getElementById('checkpoint2').style.display = 'none';
}

function setButtonLoading(btnOrId, loading) {
    const btn = typeof btnOrId === 'string' ? document.getElementById(btnOrId) : btnOrId;
    if (!btn) return;
    btn.disabled = loading;
    const text = btn.querySelector('.btn-text');
    const loader = btn.querySelector('.btn-loading');
    if (text) text.style.display = loading ? 'none' : 'inline';
    if (loader) loader.style.display = loading ? 'inline-flex' : 'none';
}

// =============================================================================
// Render Results
// =============================================================================

function renderResults(data) {
    document.getElementById('resultsSection').style.display = 'block';
    renderDiagram(data);
    renderAgentCards(data);
    renderPrompts(data);
    renderPattern(data);
    renderCode(data);
}

function renderDiagram(data) {
    const container = document.getElementById('mermaidDiagram');
    const pattern = data.pattern || {};
    const isOverridden = pattern.ai_recommended_pattern && pattern.ai_recommended_pattern !== pattern.recommended_pattern;
    // 사용자가 패턴을 변경했으면 패턴에 맞는 다이어그램을 새로 생성
    let diagramCode = (!isOverridden && pattern.diagram) ? pattern.diagram : generateMermaidDiagram(data);
    container.innerHTML = `<pre class="mermaid">${diagramCode}</pre>`;
    try { mermaid.run({ nodes: container.querySelectorAll('.mermaid') }); } catch (e) {
        container.innerHTML = `<pre style="background:#f0f3f5;padding:16px;border-radius:8px;font-size:13px;">${diagramCode}</pre>`;
    }
}

function saveDiagramAsImage() {
    const container = document.getElementById('mermaidDiagram');
    const svg = container.querySelector('svg');
    if (!svg) { showToast('다이어그램이 없습니다'); return; }

    // SVG를 self-contained로 만들기 (스타일 인라인)
    const clonedSvg = svg.cloneNode(true);
    // viewBox가 없으면 추가
    if (!clonedSvg.getAttribute('viewBox')) {
        const bbox = svg.getBBox();
        clonedSvg.setAttribute('viewBox', `${bbox.x - 10} ${bbox.y - 10} ${bbox.width + 20} ${bbox.height + 20}`);
    }
    clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clonedSvg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

    // foreignObject 내 스타일을 인라인으로 변환
    clonedSvg.querySelectorAll('foreignObject *').forEach(el => {
        const computed = window.getComputedStyle(svg.querySelector(`#${CSS.escape(el.id)}`) || el);
        el.style.fontFamily = computed.fontFamily || 'sans-serif';
        el.style.fontSize = computed.fontSize || '14px';
        el.style.color = computed.color || '#000';
    });

    const svgData = new XMLSerializer().serializeToString(clonedSvg);
    const svgBase64 = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));

    const img = new Image();
    img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);

        canvas.toBlob(blob => {
            if (!blob) {
                // Canvas 렌더링 실패 시 SVG로 다운로드
                const svgBlob = new Blob([svgData], { type: 'image/svg+xml' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(svgBlob);
                a.download = 'agent-team-diagram.svg';
                a.click();
                URL.revokeObjectURL(a.href);
                showToast('SVG로 저장되었습니다');
                return;
            }
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'agent-team-diagram.png';
            a.click();
            URL.revokeObjectURL(a.href);
            showToast('다이어그램이 저장되었습니다');
        }, 'image/png');
    };
    img.onerror = () => {
        // PNG 변환 실패 시 SVG로 폴백
        const svgBlob = new Blob([svgData], { type: 'image/svg+xml' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(svgBlob);
        a.download = 'agent-team-diagram.svg';
        a.click();
        URL.revokeObjectURL(a.href);
        showToast('SVG로 저장되었습니다');
    };
    img.src = svgBase64;
}

function generateMermaidDiagram(data) {
    const agents = data.agents || [];
    const pattern = (data.pattern && data.pattern.recommended_pattern) || 'agent_as_tools';
    const relationships = (data.pattern && data.pattern.relationships) || data.relationships || [];

    if (agents.length === 0) return 'graph TD\n  User[사용자]';

    const getName = (a) => (a.agent_name_en || a.agent_name || 'agent').replace(/[^a-zA-Z0-9_]/g, '_');
    const getLabel = (a) => a.agent_name || a.agent_name_en || 'Agent';

    if (pattern === 'swarm') {
        // Swarm: 에이전트들이 서로 양방향 handoff
        let lines = ['graph LR', '  User[사용자]'];
        const first = getName(agents[0]);
        lines.push(`  User --> ${first}["${getLabel(agents[0])}"]`);
        for (let i = 0; i < agents.length; i++) {
            const a = getName(agents[i]);
            for (let j = i + 1; j < agents.length; j++) {
                const b = getName(agents[j]);
                lines.push(`  ${a} <-->|handoff| ${b}["${getLabel(agents[j])}"]`);
            }
        }
        return lines.join('\n');
    }

    if (pattern === 'graph') {
        // Graph: DAG 순서 — relationships가 있으면 사용, 없으면 순차
        let lines = ['graph TD', '  User[사용자]'];
        // 모든 에이전트 노드 정의
        agents.forEach(a => {
            lines.push(`  ${getName(a)}["${getLabel(a)}"]`);
        });
        lines.push(`  User --> ${getName(agents[0])}`);
        if (relationships.length > 0) {
            relationships.forEach(rel => {
                const fromName = rel.from || rel.from_agent;
                const toName = rel.to || rel.to_agent;
                const label = rel.type || '';
                lines.push(`  ${fromName} -->|${label}| ${toName}`);
            });
        } else {
            // 관계 없으면 순차 파이프라인
            for (let i = 0; i < agents.length - 1; i++) {
                lines.push(`  ${getName(agents[i])} --> ${getName(agents[i + 1])}`);
            }
        }
        return lines.join('\n');
    }

    // Agent as Tools (기본): Orchestrator가 Sub-Agent를 Tool로 호출
    let lines = ['graph TD', '  User[사용자]'];
    const orch = agents[0];
    const orchName = getName(orch);
    lines.push(`  User --> ${orchName}["${getLabel(orch)}"]`);
    for (let i = 1; i < agents.length; i++) {
        const a = agents[i];
        lines.push(`  ${orchName} -->|.as_tool| ${getName(a)}["${getLabel(a)}"]`);
    }
    return lines.join('\n');
}

function renderAgentCards(data) {
    const container = document.getElementById('agentCards');
    const agents = data.agents || [];
    container.innerHTML = agents.map((agent, i) => {
        const model = agent.model_recommendation || 'haiku';
        const tools = agent.recommended_tools || [];
        return `
            <div class="agent-card ${i === 0 ? 'orchestrator' : ''}">
                <h4>${agent.agent_name || agent.agent_name_en || `Agent ${i+1}`}</h4>
                <p class="role">${agent.role || ''}</p>
                <span class="model-badge ${model}">${model.toUpperCase()}</span>
                ${tools.length > 0 ? `<div class="tools">${tools.map(t => `<span class="tool-tag">${t.name || t}</span>`).join('')}</div>` : ''}
            </div>
        `;
    }).join('');
}

function renderPrompts(data) {
    const container = document.getElementById('promptAccordion');
    const agents = data.agents || [];
    container.innerHTML = agents.map((agent, i) => {
        const name = agent.agent_name || agent.agent_name_en || `Agent ${i+1}`;
        const prompt = agent.system_prompt || '프롬프트가 생성되지 않았습니다.';
        const id = `prompt-${i}`;
        return `
            <div class="accordion-item" id="${id}">
                <div class="accordion-header" onclick="toggleAccordion('${id}')">
                    <span>${name}</span><span class="arrow">&#9660;</span>
                </div>
                <div class="accordion-body">
                    <div class="prompt-block">
                        <button class="copy-btn" onclick="copyPrompt(${i})">복사</button>
                        <code>${escapeHtml(prompt)}</code>
                    </div>
                    ${agent.rules?.length > 0 ? `
                        <div style="margin-top:12px;"><strong style="font-size:13px;">Rules:</strong>
                        <ul style="margin-top:4px;padding-left:20px;font-size:13px;color:#687078;">
                            ${agent.rules.map(r => `<li>${escapeHtml(r)}</li>`).join('')}
                        </ul></div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function renderPattern(data) {
    const container = document.getElementById('patternAnalysis');
    const pattern = data.pattern || {};
    const patternNames = { agent_as_tools: 'Agent as Tools', swarm: 'Swarm', graph: 'Graph' };
    const patternIcons = { agent_as_tools: '🎯', swarm: '🐝', graph: '📊' };
    const confidence = Math.round((pattern.confidence || 0) * 100);
    const userSelected = pattern.recommended_pattern;
    const aiRecommended = pattern.ai_recommended_pattern || pattern.recommended_pattern;
    const isOverridden = userSelected !== aiRecommended;

    container.innerHTML = `
        <div class="pattern-compare">
            <div class="pattern-compare-item ai">
                <span class="pattern-compare-label">AI 추천</span>
                <span class="pattern-compare-icon">${patternIcons[aiRecommended] || ''}</span>
                <span class="pattern-compare-name">${patternNames[aiRecommended] || aiRecommended || 'N/A'}</span>
                <span class="confidence-badge">${confidence}%</span>
            </div>
            <div class="pattern-compare-arrow">${isOverridden ? '→' : '='}</div>
            <div class="pattern-compare-item user ${isOverridden ? 'changed' : ''}">
                <span class="pattern-compare-label">${isOverridden ? '사용자 선택' : '최종 선택'}</span>
                <span class="pattern-compare-icon">${patternIcons[userSelected] || ''}</span>
                <span class="pattern-compare-name">${patternNames[userSelected] || userSelected || 'N/A'}</span>
            </div>
        </div>
        <div class="pattern-reason">${escapeHtml(pattern.reason || '')}</div>
        ${pattern.alternative_pattern ? `
            <div class="alternative">
                <h4>대안: ${patternNames[pattern.alternative_pattern] || pattern.alternative_pattern}</h4>
                <p style="font-size:13px;color:#687078;">${escapeHtml(pattern.alternative_reason || '')}</p>
            </div>
        ` : ''}
    `;
}

function renderCode(data) {
    const container = document.getElementById('codeOutput');
    const codeData = data.code || {};
    const files = codeData.files || [];
    if (files.length === 0) {
        container.innerHTML = '<p style="color:var(--text-light);">코드가 생성되지 않았습니다.</p>';
        return;
    }
    container.innerHTML = `
        <h3>생성된 코드</h3>
        <div class="code-architecture-info">
            <div class="code-arch-item">
                <span class="code-arch-icon">📐</span>
                <div>
                    <strong>agents.py</strong> — 에이전트 설계도
                    <p>프레임워크에 의존하지 않는 순수 Python dataclass. Strands, LangChain 등 어떤 프레임워크로든 재사용 가능합니다.</p>
                </div>
            </div>
            <div class="code-arch-item">
                <span class="code-arch-icon">🚀</span>
                <div>
                    <strong>runtime_strands.py</strong> — 실행 어댑터
                    <p>agents.py의 설계를 읽어 Strands SDK Agent로 변환하고, 선택한 패턴에 맞게 오케스트레이션합니다.</p>
                </div>
            </div>
        </div>
        ${codeData.setup_instructions ? `<div class="setup-instructions"><strong>설치 안내:</strong> ${escapeHtml(codeData.setup_instructions)}</div>` : ''}
        ${codeData.run_command ? `<div class="run-command"><strong>실행 명령:</strong> <code>${escapeHtml(codeData.run_command)}</code></div>` : ''}
        ${codeData.requirements?.length > 0 ? `<div class="requirements-list"><strong>필요 패키지:</strong> ${codeData.requirements.map(r => `<span class="tool-tag">${escapeHtml(r)}</span>`).join(' ')}</div>` : ''}
        <div class="code-files">
            ${files.map((file, i) => `
                <div class="code-file">
                    <div class="code-file-header">
                        <span class="code-filename">${escapeHtml(file.filename || `file_${i+1}.py`)}</span>
                        <span class="code-desc">${escapeHtml(file.description || '')}</span>
                        <button class="copy-btn" onclick="copyCode(${i})">복사</button>
                    </div>
                    <pre class="code-block"><code>${escapeHtml(file.code || '')}</code></pre>
                </div>
            `).join('')}
        </div>
    `;
}

// =============================================================================
// Tab / Accordion / Export
// =============================================================================

function switchTab(tabName) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelector(`[onclick="switchTab('${tabName}')"]`).classList.add('active');
    document.getElementById(`tab-${tabName}`).classList.add('active');
    if (tabName === 'diagram' && teamDesignResult) renderDiagram(teamDesignResult);
}

function toggleAccordion(id) { document.getElementById(id).classList.toggle('open'); }

function copyPrompt(index) {
    const agents = teamDesignResult?.agents || [];
    if (agents[index]?.system_prompt) {
        navigator.clipboard.writeText(agents[index].system_prompt);
        showToast('프롬프트가 복사되었습니다');
    }
}

function copyCode(index) {
    const files = teamDesignResult?.code?.files || [];
    if (files[index]?.code) {
        navigator.clipboard.writeText(files[index].code);
        showToast('코드가 복사되었습니다');
    }
}

function downloadJSON() {
    if (!teamDesignResult) return;
    const blob = new Blob([JSON.stringify(teamDesignResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `agent-team-${teamDesignResult.team_name || 'design'}.json`;
    a.click(); URL.revokeObjectURL(url);
    showToast('JSON 파일이 다운로드됩니다');
}

function copyJSON() {
    if (!teamDesignResult) return;
    navigator.clipboard.writeText(JSON.stringify(teamDesignResult, null, 2));
    showToast('JSON이 클립보드에 복사되었습니다');
}

// =============================================================================
// Utils
// =============================================================================

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function escapeAttr(str) {
    return (str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#232f3e;color:white;padding:10px 24px;border-radius:8px;font-size:14px;z-index:9999;animation:fadeInOut 2s ease;`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
}

const style = document.createElement('style');
style.textContent = `@keyframes fadeInOut{0%{opacity:0;transform:translateX(-50%) translateY(10px);}15%{opacity:1;transform:translateX(-50%) translateY(0);}85%{opacity:1;transform:translateX(-50%) translateY(0);}100%{opacity:0;transform:translateX(-50%) translateY(-10px);}}`;
document.head.appendChild(style);
