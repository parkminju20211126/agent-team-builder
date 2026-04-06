from pydantic import BaseModel
from typing import List, Optional


class ToolSpec(BaseModel):
    name: str
    description: str
    api_example: Optional[str] = None


class InputField(BaseModel):
    name: str
    type: str
    description: str
    required: bool = True


class AgentPrompt(BaseModel):
    agent_name: str
    agent_name_en: str
    role: str
    system_prompt: str
    input_schema: dict
    output_schema: dict
    rules: List[str]
    recommended_tools: List[ToolSpec]
    model_recommendation: str
    model_reason: str


class AgentRelationship(BaseModel):
    from_agent: str
    to_agent: str
    type: str
    description: str


class PatternRecommendation(BaseModel):
    recommended_pattern: str
    confidence: float
    reason: str
    pattern_details: dict
    alternative_pattern: str
    alternative_reason: str
    diagram: str


class TeamDesign(BaseModel):
    domain: str
    domain_description: str
    sub_domains: List[str]
    team_name: str
    team_description: str
    agents: List[AgentPrompt]
    agent_count: int
    relationships: List[AgentRelationship]
    pattern: PatternRecommendation
    generated_at: str
    model_used: str
