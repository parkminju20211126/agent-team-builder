import asyncio
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse, JSONResponse, FileResponse
from pydantic import BaseModel

app = FastAPI(title="Agent Team Builder", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# === Request Models ===

class AnalyzeRequest(BaseModel):
    requirement: str


class AgentInfo(BaseModel):
    name: str
    name_en: Optional[str] = ""
    role: str
    responsibilities: Optional[List[str]] = []
    required_tools: Optional[List[str]] = []
    model_recommendation: Optional[str] = "haiku"
    model_reason: Optional[str] = ""


class DesignRequest(BaseModel):
    """체크포인트 1 이후: 사용자가 확인/수정한 에이전트 목록으로 설계 진행"""
    requirement: str
    agents: List[AgentInfo]
    agent_relationships: Optional[List[dict]] = []


class GenerateRequest(BaseModel):
    """체크포인트 2 이후: 사용자가 선택한 패턴으로 코드 생성"""
    agents: List[dict]
    relationships: Optional[List[dict]] = []
    pattern: dict


# === Utils ===

def extract_json(text: str) -> dict:
    """에이전트 응답에서 JSON 블록을 추출합니다."""
    pattern = r"```json\s*(.*?)\s*```"
    match = re.search(pattern, text, re.DOTALL)
    raw = match.group(1) if match else text

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        pass

    brace_start = raw.find("{")
    brace_end = raw.rfind("}")
    if brace_start != -1 and brace_end != -1:
        candidate = raw[brace_start : brace_end + 1]
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            pass

    if brace_start != -1 and brace_end != -1:
        candidate = raw[brace_start : brace_end + 1]
        cleaned = re.sub(
            r'(?<=": ")(.*?)(?="[,\}])',
            lambda m: m.group(0).replace('\n', '\\n').replace('\t', '\\t'),
            candidate, flags=re.DOTALL,
        )
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

    return {"raw_text": text}


def format_sse(data: dict) -> str:
    """Server-Sent Event 형식으로 변환합니다."""
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


# =============================================================================
# Phase 1: 도메인 분석 → 체크포인트 1 (에이전트 편집)
# =============================================================================

@app.post("/api/build-team/analyze")
async def analyze_domain(request: AnalyzeRequest):
    """Step 1: 도메인 분석 — 결과를 반환하고 사용자 확인을 기다립니다."""
    from backend.agents.domain_analyzer import domain_analyzer_agent

    def event_generator():
        try:
            yield format_sse({"step": 1, "status": "running", "label": "도메인 분석 중..."})
            domain_result = domain_analyzer_agent(
                f"다음 요구사항을 분석해주세요: {request.requirement}"
            )
            domain_data = extract_json(str(domain_result))
            yield format_sse({
                "step": 1,
                "status": "checkpoint",
                "label": "에이전트 구성을 확인해주세요",
                "data": domain_data,
            })
        except Exception as e:
            yield format_sse({"step": 0, "status": "error", "label": f"오류 발생: {str(e)}"})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# =============================================================================
# Phase 2: 프롬프트 생성 + 패턴 추천 → 체크포인트 2 (패턴 선택)
# =============================================================================

def _create_prompt_engineer():
    """매 호출마다 새로운 Prompt Engineer Agent 인스턴스를 생성합니다."""
    from strands import Agent
    from strands.models.bedrock import BedrockModel
    from backend.config import HAIKU_MODEL_ID, AWS_REGION
    from backend.prompts.prompt_engineer_system import PROMPT_ENGINEER_SYSTEM_PROMPT
    model = BedrockModel(model_id=HAIKU_MODEL_ID, region_name=AWS_REGION, temperature=0.3)
    return Agent(system_prompt=PROMPT_ENGINEER_SYSTEM_PROMPT, model=model)


def _generate_single_prompt(agent_info: dict, index: int) -> dict:
    """단일 에이전트 프롬프트 생성 (스레드에서 실행, 독립 인스턴스)."""
    try:
        agent = _create_prompt_engineer()
        prompt_result = agent(
            f"다음 에이전트의 시스템 프롬프트를 생성해주세요: {json.dumps(agent_info, ensure_ascii=False)}"
        )
        prompt_data = extract_json(str(prompt_result))
        if "raw_text" in prompt_data:
            prompt_data = {
                "agent_name": agent_info.get("name", f"Agent {index+1}"),
                "agent_name_en": agent_info.get("name_en", f"agent_{index+1}"),
                "role": agent_info.get("role", ""),
                "system_prompt": prompt_data["raw_text"],
                "input_schema": {"description": "", "fields": []},
                "output_schema": {"description": "", "format": ""},
                "rules": agent_info.get("responsibilities", []),
                "recommended_tools": [{"name": t, "description": t} for t in agent_info.get("required_tools", [])],
                "model_recommendation": agent_info.get("model_recommendation", "haiku"),
                "model_reason": agent_info.get("model_reason", ""),
            }
        return prompt_data
    except Exception as e:
        return {
            "agent_name": agent_info.get("name", f"Agent {index+1}"),
            "agent_name_en": agent_info.get("name_en", f"agent_{index+1}"),
            "role": agent_info.get("role", ""),
            "system_prompt": f"Error generating prompt: {str(e)}",
            "input_schema": {"description": "", "fields": []},
            "output_schema": {"description": "", "format": ""},
            "rules": agent_info.get("responsibilities", []),
            "recommended_tools": [],
            "model_recommendation": agent_info.get("model_recommendation", "haiku"),
            "model_reason": "",
        }


@app.post("/api/build-team/design")
async def design_team(request: DesignRequest):
    """Step 2~3: 사용자가 확인한 에이전트로 프롬프트 생성(병렬) + 패턴 추천."""
    from backend.agents.pattern_advisor import pattern_advisor_agent

    async def event_generator():
        try:
            agents = [a.model_dump() for a in request.agents]

            # Step 2: 프롬프트 병렬 생성
            yield format_sse({
                "step": 2,
                "status": "running",
                "label": f"프롬프트 동시 생성 중... (에이전트 {len(agents)}개)",
            })

            loop = asyncio.get_event_loop()
            with ThreadPoolExecutor(max_workers=len(agents)) as executor:
                futures = [
                    loop.run_in_executor(executor, _generate_single_prompt, agent_info, i)
                    for i, agent_info in enumerate(agents)
                ]
                agent_prompts = await asyncio.gather(*futures)

            agent_prompts = list(agent_prompts)
            yield format_sse({"step": 2, "status": "done", "data": agent_prompts})

            # Step 3: 패턴 추천
            yield format_sse({"step": 3, "status": "running", "label": "커뮤니케이션 패턴 분석 중..."})
            pattern_input = {
                "agents": agents,
                "relationships": request.agent_relationships or [],
            }
            try:
                pattern_result = pattern_advisor_agent(
                    f"다음 에이전트 팀의 최적 커뮤니케이션 패턴을 추천해주세요: {json.dumps(pattern_input, ensure_ascii=False)}"
                )
                pattern_data = extract_json(str(pattern_result))
            except Exception as e:
                pattern_data = {
                    "recommended_pattern": "agent_as_tools",
                    "confidence": 0.7,
                    "reason": f"패턴 분석 중 오류 발생, 기본값 사용: {str(e)}",
                    "pattern_details": {},
                    "alternative_pattern": "graph",
                    "alternative_reason": "",
                    "diagram": "graph TD\n  User-->Orchestrator",
                }
            yield format_sse({
                "step": 3,
                "status": "checkpoint",
                "label": "커뮤니케이션 패턴을 확인해주세요",
                "data": {
                    "agent_prompts": agent_prompts,
                    "pattern": pattern_data,
                    "relationships": request.agent_relationships or [],
                },
            })
        except Exception as e:
            yield format_sse({"step": 0, "status": "error", "label": f"오류 발생: {str(e)}"})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# =============================================================================
# Phase 3: 코드 생성 + 최종 통합
# =============================================================================

@app.post("/api/build-team/generate")
async def generate_code(request: GenerateRequest):
    """Step 4~5: 사용자가 선택한 패턴으로 코드 생성 + 최종 통합."""
    from backend.agents.code_generator import code_generator_agent

    def event_generator():
        try:
            # Step 4: 코드 생성
            yield format_sse({"step": 4, "status": "running", "label": "에이전트 코드 생성 중..."})
            code_input = {
                "agents": request.agents,
                "relationships": request.relationships or [],
                "pattern": request.pattern,
            }
            try:
                selected_pattern = request.pattern.get("recommended_pattern", "agent_as_tools")
                code_result = code_generator_agent(
                    f"선택된 패턴: {selected_pattern}\n\n"
                    f"⚠️ 반드시 '{selected_pattern}' 패턴으로 runtime_strands.py를 작성하세요.\n\n"
                    f"다음 에이전트 팀 설계를 기반으로 실행 가능한 Python 코드를 생성해주세요:\n{json.dumps(code_input, ensure_ascii=False)}"
                )
                raw_output = str(code_result)
                code_blocks = re.findall(r"```python\s*(.*?)\s*```", raw_output, re.DOTALL)
                file_specs = [
                    {"filename": "agents.py", "description": "에이전트 설계도 — 프레임워크 독립적인 순수 Python 정의 (dataclass)"},
                    {"filename": "runtime_strands.py", "description": "실행 어댑터 — Strands SDK로 에이전트를 생성하고 오케스트레이션"},
                ]
                if code_blocks:
                    files = [
                        {
                            "filename": file_specs[i]["filename"] if i < len(file_specs) else f"extra_{i+1}.py",
                            "description": file_specs[i]["description"] if i < len(file_specs) else "",
                            "code": block,
                        }
                        for i, block in enumerate(code_blocks)
                    ]
                else:
                    # python 블록이 없으면 전체를 하나의 파일로
                    files = [{"filename": "agent_team.py", "description": "생성된 전체 코드", "code": raw_output}]
                code_data = {
                    "files": files,
                    "run_command": "python runtime_strands.py",
                    "requirements": ["strands-agents", "strands-agents-tools", "boto3"],
                    "setup_instructions": "pip install -r requirements.txt 후 AWS 자격 증명을 설정하세요.",
                }
            except Exception as e:
                code_data = {
                    "files": [{"filename": "main.py", "description": "코드 생성 중 오류 발생", "code": f"# Error: {str(e)}"}],
                    "run_command": "python main.py",
                    "requirements": ["strands-agents", "boto3"],
                    "setup_instructions": f"코드 생성 중 오류가 발생했습니다: {str(e)}",
                }
            yield format_sse({"step": 4, "status": "done", "data": code_data})

            # Step 5: 최종 통합
            domain = request.agents[0].get("agent_name", "Agent") if request.agents else "Agent"
            team_design = {
                "team_name": f"{domain} 에이전트 팀",
                "agents": request.agents,
                "agent_count": len(request.agents),
                "relationships": request.relationships or [],
                "pattern": request.pattern,
                "code": code_data,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "model_used": "claude-sonnet + claude-haiku",
            }
            yield format_sse({"step": 5, "status": "done", "label": "설계 완료!", "data": team_design})
        except Exception as e:
            yield format_sse({"step": 0, "status": "error", "label": f"오류 발생: {str(e)}"})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# =============================================================================
# 기존 엔드포인트 (호환성 유지)
# =============================================================================

@app.get("/api/examples")
async def get_examples():
    """데모용 예시 요구사항 목록을 반환합니다."""
    return [
        {"label": "🏠 부동산 에이전트", "requirement": "부동산 매물 추천이랑 계약 검토해주는 에이전트 팀 만들어줘"},
        {"label": "✈️ 여행 플래너", "requirement": "여행 일정 짜주고 호텔, 항공편 검색해주는 여행 에이전트 팀 만들어줘"},
        {"label": "🎧 고객 CS", "requirement": "고객 문의 응대, 주문 조회, 환불 처리하는 CS 에이전트 팀 만들어줘"},
        {"label": "📝 콘텐츠 제작", "requirement": "블로그 글 작성, SEO 최적화, 이미지 생성하는 콘텐츠 에이전트 팀 만들어줘"},
        {"label": "💰 투자 분석", "requirement": "주식 기술적 분석, 펀더멘털 분석, 리스크 평가하는 투자 분석 에이전트 팀 만들어줘"},
        {"label": "💄 K-Beauty 가이드", "requirement": "한국 뷰티 시술 추천, 여행 일정, 맛집 검색해주는 K-Beauty 가이드 에이전트 팀 만들어줘"},
    ]


@app.get("/api/health")
async def health():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


# 프론트엔드 정적 파일 서빙
app.mount("/static", StaticFiles(directory="frontend"), name="static")


@app.get("/")
async def root():
    return FileResponse("frontend/index.html")
