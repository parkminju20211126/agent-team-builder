# Agent Team Builder

> 요구사항 한 줄이면, 에이전트 팀이 완성됩니다

**Agent Team Builder**는 자연어 요구사항을 입력하면 최적의 멀티 에이전트 팀 아키텍처를 자동 설계하고, 실행 가능한 코드까지 생성하는 AI 웹 애플리케이션입니다. AWS Bedrock의 Claude 모델과 [Strands Agents SDK](https://github.com/strands-agents/sdk-python)를 활용합니다.


![Python](https://img.shields.io/badge/Python-3.11+-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-green)
![AWS Bedrock](https://img.shields.io/badge/AWS-Bedrock-orange)

## How It Works

```
사용자 요구사항 (자연어)
        │
        ▼
  ┌─────────────────────────────┐
  │  Step 1. Domain Analyzer    │  도메인 분석 → 에이전트 도출
  │          (Haiku)            │
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  🔀 체크포인트 1             │  사용자가 에이전트 추가/삭제/수정
  │  에이전트 구성 확인/편집      │
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  Step 2. Prompt Engineer    │  에이전트별 시스템 프롬프트 생성
  │          (Haiku) × N 병렬   │  ← 병렬 호출로 속도 최적화
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  Step 3. Pattern Advisor    │  최적 커뮤니케이션 패턴 추천
  │          (Haiku)            │  (Agent as Tools / Swarm / Graph)
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  🔀 체크포인트 2             │  사용자가 패턴 선택
  │  커뮤니케이션 패턴 선택       │
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  Step 4. Code Generator     │  설계 기반 실행 가능한 Python 코드 생성
  │          (Haiku)            │  (agents.py + runtime_strands.py)
  └──────────────┬──────────────┘
                 ▼
  ┌─────────────────────────────┐
  │  Step 5. 완료               │  다이어그램 + 프롬프트 + 패턴 + 코드 통합
  └─────────────────────────────┘
```

## Features

- **자연어 입력** — "부동산 매물 추천이랑 계약 검토해주는 에이전트 팀 만들어줘" 같은 한국어 요구사항
- **Human-in-the-Loop** — 2개 체크포인트에서 사용자가 에이전트 구성과 패턴을 직접 확인/수정
- **5단계 실시간 스트리밍** — SSE 기반 진행 상황 표시
- **병렬 프롬프트 생성** — 에이전트별 프롬프트를 동시 호출하여 속도 최적화
- **실행 가능한 코드 생성** — 설계와 실행이 분리된 2개 파일 (`agents.py` + `runtime_strands.py`)
- **3가지 커뮤니케이션 패턴** — Agent as Tools, Swarm, Graph 중 최적 패턴 추천
- **Mermaid 다이어그램** — 에이전트 팀 구성도 시각화
- **JSON 내보내기** — 설계 결과 다운로드 및 클립보드 복사
- **6개 데모 시나리오** — 부동산, 여행, CS, 콘텐츠, 투자, K-Beauty

## Project Structure

```
agent-team-builder/
├── backend/
│   ├── app.py                  # FastAPI 서버 (3-phase SSE API)
│   ├── config.py               # AWS / 모델 설정
│   ├── agents/
│   │   ├── architect.py        # 메타 에이전트 (Sonnet, 오케스트레이터)
│   │   ├── domain_analyzer.py  # Step 1: 도메인 분석 (Haiku)
│   │   ├── prompt_engineer.py  # Step 2: 프롬프트 생성 (Haiku)
│   │   ├── pattern_advisor.py  # Step 3: 패턴 추천 (Haiku)
│   │   └── code_generator.py   # Step 4: 코드 생성 (Haiku)
│   ├── prompts/                # 시스템 프롬프트 정의
│   │   ├── domain_analyzer_system.py
│   │   ├── prompt_engineer_system.py
│   │   ├── pattern_advisor_system.py
│   │   └── code_generator_system.py
│   ├── schemas/
│   │   └── team_output.py      # Pydantic 데이터 모델
│   └── tools/
│       └── pattern_catalog.py  # 패턴 카탈로그 (@tool)
├── frontend/
│   ├── index.html              # 메인 페이지 (체크포인트 UI 포함)
│   ├── app.js                  # 3-phase 클라이언트 로직
│   └── style.css               # AWS 브랜드 스타일
├── examples/
│   └── sample_requests.json    # 예시 요구사항
├── requirements.txt
└── .env.example
```

## Quick Start

### Prerequisites

- Python 3.11+
- AWS 계정 (Bedrock Claude 모델 접근 권한)
- AWS CLI 설정 완료 (`aws configure`)

### Installation

```bash
# 1. 저장소 클론
git clone <repository-url>
cd agent-team-builder

# 2. 가상환경 생성
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# 3. 의존성 설치
pip install -r requirements.txt

# 4. 환경 변수 설정
cp .env.example .env
# .env 파일을 편집하여 AWS 설정 확인
```

### Configuration

`.env` 파일:

```env
AWS_REGION=us-west-2
AWS_PROFILE=default
SONNET_MODEL_ID=us.anthropic.claude-sonnet-4-20250514-v1:0
HAIKU_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
```

### Run

```bash
source .venv/bin/activate
uvicorn backend.app:app --reload --port 8000
```

브라우저에서 http://localhost:8000 접속

## API

3-phase Human-in-the-Loop API:

| Phase | Method | Endpoint | Description |
|-------|--------|----------|-------------|
| 1 | `POST` | `/api/build-team/analyze` | 도메인 분석 → 체크포인트 1 (에이전트 편집) |
| 2 | `POST` | `/api/build-team/design` | 프롬프트 생성(병렬) + 패턴 추천 → 체크포인트 2 (패턴 선택) |
| 3 | `POST` | `/api/build-team/generate` | 코드 생성 + 최종 통합 |
| - | `GET` | `/api/examples` | 데모 시나리오 목록 |
| - | `GET` | `/api/health` | 헬스 체크 |

### SSE Event Format

모든 Phase API는 Server-Sent Events로 응답합니다:

```json
{"step": 1, "status": "running", "label": "도메인 분석 중..."}
{"step": 1, "status": "checkpoint", "label": "에이전트 구성을 확인해주세요", "data": {...}}
{"step": 2, "status": "done", "data": [...]}
{"step": 0, "status": "error", "label": "오류 발생: ..."}
```

### Phase 1: Analyze

```bash
curl -N -X POST http://localhost:8000/api/build-team/analyze \
  -H "Content-Type: application/json" \
  -d '{"requirement": "고객 문의 응대, 주문 조회, 환불 처리하는 CS 에이전트 팀 만들어줘"}'
```

### Phase 2: Design

```bash
curl -N -X POST http://localhost:8000/api/build-team/design \
  -H "Content-Type: application/json" \
  -d '{
    "requirement": "CS 에이전트 팀",
    "agents": [
      {"name": "CS 코디네이터", "name_en": "cs_coordinator", "role": "고객 문의 분류 및 라우팅", "model_recommendation": "sonnet"},
      {"name": "주문 조회 에이전트", "name_en": "order_agent", "role": "주문 상태 확인", "model_recommendation": "haiku"}
    ]
  }'
```

### Phase 3: Generate

```bash
curl -N -X POST http://localhost:8000/api/build-team/generate \
  -H "Content-Type: application/json" \
  -d '{
    "agents": [...],
    "pattern": {"recommended_pattern": "agent_as_tools", "confidence": 0.9}
  }'
```

## Architecture

### 설계 원칙: 설계와 실행 분리

생성되는 코드는 2개 파일로 분리됩니다:

| 파일 | 역할 | 특징 |
|------|------|------|
| `agents.py` | 에이전트 설계도 | 프레임워크 독립적, 순수 Python dataclass |
| `runtime_strands.py` | 실행 어댑터 | Strands SDK로 실제 에이전트 생성 및 오케스트레이션 |

이렇게 분리하면 `agents.py`는 다른 프레임워크(LangGraph, CrewAI 등)로도 재사용할 수 있습니다.

### Communication Patterns

| Pattern | Description | Best For |
|---------|-------------|----------|
| **Agent as Tools** | Orchestrator가 Sub-Agent를 `.as_tool()`로 호출 | CS 봇, 업무 자동화 |
| **Swarm** | 에이전트 간 자율 핸드오프 | 연구, 복잡한 추론 |
| **Graph** | DAG 기반 명시적 워크플로우 | 파이프라인, 승인 프로세스 |

### Human-in-the-Loop Flow

```
[Phase 1]                    [Phase 2]                    [Phase 3]
analyze API ──→ Checkpoint 1 ──→ design API ──→ Checkpoint 2 ──→ generate API ──→ Results
                에이전트 편집                     패턴 선택                       코드+다이어그램
```

사용자는 각 체크포인트에서:
- **체크포인트 1**: 에이전트 추가/삭제, 이름/역할/도구 수정
- **체크포인트 2**: AI 추천 패턴 확인, 다른 패턴으로 변경 가능

## Tech Stack

- **Backend**: FastAPI + Strands Agents SDK + AWS Bedrock
- **Frontend**: Vanilla HTML/CSS/JS + Mermaid.js
- **Models**: Claude Sonnet 4 (orchestrator) + Claude Haiku 4.5 (sub-agents)
- **Infra**: AWS Bedrock (us-west-2)
- **Streaming**: Server-Sent Events (SSE)

## License

MIT
