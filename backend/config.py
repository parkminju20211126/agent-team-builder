import os
from dotenv import load_dotenv

load_dotenv()

AWS_REGION = os.getenv("AWS_REGION", "us-west-2")
AWS_PROFILE = os.getenv("AWS_PROFILE", "default")
SONNET_MODEL_ID = os.getenv("SONNET_MODEL_ID", "us.anthropic.claude-sonnet-4-20250514-v1:0")
HAIKU_MODEL_ID = os.getenv("HAIKU_MODEL_ID", "us.anthropic.claude-haiku-4-20250514-v1:0")
