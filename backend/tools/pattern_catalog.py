import json
from strands import tool


@tool
def get_pattern_catalog() -> str:
    """사용 가능한 에이전트 커뮤니케이션 패턴 카탈로그를 반환합니다.
    각 패턴의 장단점, 적합한 상황, Strands SDK 구현 방법을 포함합니다.
    """
    catalog = {
        "agent_as_tools": {
            "name": "Agent as Tools",
            "description": "중앙 Orchestrator가 Sub-Agent를 Tool처럼 호출하는 패턴",
            "pros": ["예측 가능한 실행 흐름", "디버깅 용이", "흐름 제어 명확", "안정적 운영"],
            "cons": ["Orchestrator 병목 가능", "유연성 제한"],
            "best_for": ["명확한 역할 분담", "중앙 조정 필요", "프로덕션/데모", "CS 봇", "업무 자동화"],
            "strands_implementation": {
                "pattern": "sub_agent.as_tool(name='...', description='...')",
                "example": "Agent(model=sonnet, tools=[analyzer.as_tool(), planner.as_tool()])"
            },
            "real_example": "K-Beauty Agent: Sonnet Orchestrator + 6 Haiku Sub-Agents"
        },
        "swarm": {
            "name": "Swarm",
            "description": "에이전트들이 자율적으로 handoff하며 협업, 중앙 오케스트레이터 없음",
            "pros": ["유연한 협업", "복잡한 문제 해결", "창의적 탐색"],
            "cons": ["예측 어려움", "디버깅 복잡", "비용 제어 어려움"],
            "best_for": ["연구/분석", "창작", "복잡한 추론", "멀티턴 대화", "트래블 플래너"],
            "strands_implementation": {
                "pattern": "Swarm(agents=[agent_a, agent_b, agent_c])",
                "example": "각 에이전트에 handoff_to_agent() 자동 주입"
            },
            "real_example": "바비톡 Travel Planner: 자율 협업으로 여행 계획 수립"
        },
        "graph": {
            "name": "Graph",
            "description": "명시적 DAG로 실행 순서와 의존성을 정의하는 패턴",
            "pros": ["결정론적 실행", "병렬 처리 가능", "조건부 분기", "워크플로우 시각화"],
            "cons": ["사전 정의 필요", "동적 변경 어려움"],
            "best_for": ["승인 프로세스", "데이터 파이프라인", "규제/컴플라이언스", "검색 워크플로우"],
            "strands_implementation": {
                "pattern": "GraphBuilder().add_node().add_edge().build()",
                "example": "graph = GraphBuilder()\\ngraph.add_node('analyze', agent_a)\\ngraph.add_edge('analyze', 'report')"
            },
            "real_example": "바비톡 검색: Graph 패턴으로 예측 가능한 검색 파이프라인"
        }
    }
    return json.dumps(catalog, ensure_ascii=False)
