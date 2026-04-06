from strands import Agent
from strands.models.bedrock import BedrockModel
from backend.config import SONNET_MODEL_ID, AWS_REGION
from backend.prompts.architect_system import ARCHITECT_SYSTEM_PROMPT
from backend.agents.domain_analyzer import domain_analyzer_agent
from backend.agents.prompt_engineer import prompt_engineer_agent
from backend.agents.pattern_advisor import pattern_advisor_agent

sonnet_model = BedrockModel(
    model_id=SONNET_MODEL_ID,
    region_name=AWS_REGION,
    temperature=0.3,
)

architect_agent = Agent(
    system_prompt=ARCHITECT_SYSTEM_PROMPT,
    model=sonnet_model,
    tools=[
        domain_analyzer_agent.as_tool(
            name="domain_analyzer",
            description="사용자 요구사항을 분석하여 도메인, 하위 도메인, 필요한 에이전트를 도출합니다. 사용자의 원본 요구사항 텍스트를 그대로 전달하세요.",
        ),
        prompt_engineer_agent.as_tool(
            name="prompt_engineer",
            description="에이전트의 역할 정보(name, name_en, role, responsibilities, required_tools)를 JSON으로 전달하면 시스템 프롬프트를 생성합니다. 각 에이전트마다 한 번씩 호출하세요.",
        ),
        pattern_advisor_agent.as_tool(
            name="pattern_advisor",
            description="에이전트 팀 전체 구성(agents 목록 + relationships)을 JSON으로 전달하면 최적의 커뮤니케이션 패턴(Agent as Tools/Swarm/Graph)을 추천합니다.",
        ),
    ],
)
