from strands import Agent
from strands.models.bedrock import BedrockModel
from backend.config import HAIKU_MODEL_ID, AWS_REGION
from backend.prompts.code_generator_system import CODE_GENERATOR_SYSTEM_PROMPT

haiku_model = BedrockModel(
    model_id=HAIKU_MODEL_ID,
    region_name=AWS_REGION,
    temperature=0.2,
)

code_generator_agent = Agent(
    system_prompt=CODE_GENERATOR_SYSTEM_PROMPT,
    model=haiku_model,
)
