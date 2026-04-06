from strands import Agent
from strands.models.bedrock import BedrockModel
from backend.config import HAIKU_MODEL_ID, AWS_REGION
from backend.prompts.pattern_advisor_system import PATTERN_ADVISOR_SYSTEM_PROMPT
from backend.tools.pattern_catalog import get_pattern_catalog

haiku_model = BedrockModel(
    model_id=HAIKU_MODEL_ID,
    region_name=AWS_REGION,
    temperature=0.2,
)

pattern_advisor_agent = Agent(
    system_prompt=PATTERN_ADVISOR_SYSTEM_PROMPT,
    model=haiku_model,
    tools=[get_pattern_catalog],
)
