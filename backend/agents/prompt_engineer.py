from strands import Agent
from strands.models.bedrock import BedrockModel
from backend.config import HAIKU_MODEL_ID, AWS_REGION
from backend.prompts.prompt_engineer_system import PROMPT_ENGINEER_SYSTEM_PROMPT

haiku_model = BedrockModel(
    model_id=HAIKU_MODEL_ID,
    region_name=AWS_REGION,
    temperature=0.3,
)

prompt_engineer_agent = Agent(
    system_prompt=PROMPT_ENGINEER_SYSTEM_PROMPT,
    model=haiku_model,
)
