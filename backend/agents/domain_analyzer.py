from strands import Agent
from strands.models.bedrock import BedrockModel
from backend.config import HAIKU_MODEL_ID, AWS_REGION
from backend.prompts.domain_analyzer_system import DOMAIN_ANALYZER_SYSTEM_PROMPT

haiku_model = BedrockModel(
    model_id=HAIKU_MODEL_ID,
    region_name=AWS_REGION,
    temperature=0.2,
)

domain_analyzer_agent = Agent(
    system_prompt=DOMAIN_ANALYZER_SYSTEM_PROMPT,
    model=haiku_model,
)
