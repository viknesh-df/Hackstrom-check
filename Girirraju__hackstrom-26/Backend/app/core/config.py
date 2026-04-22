from pathlib import Path

from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    PROJECT_NAME: str = "Gubernator"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "CHANGE_ME_IN_PRODUCTION_SECRET_KEY"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    GOOGLE_CLIENT_ID: str = ""
    REDIS_URL: str = ""
    BACKGROUND_SCHEDULER_MODE: str = "external"
    POLLER_QUEUE_NAME: str = "gubernator-pollers"
    AGENT_QUEUE_NAME: str = "gubernator-agents"
    AGENT_JOB_TIMEOUT_SECONDS: int = 180

    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "gubernator"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "432619"
    SQLALCHEMY_DATABASE_URI: str = ""
    DATASET_DATABASE_URI: str = ""

    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    @property
    def database_uri(self) -> str:
        if self.SQLALCHEMY_DATABASE_URI:
            return self.SQLALCHEMY_DATABASE_URI
        return (
            f"postgresql+psycopg2://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )

    @property
    def dataset_database_uri(self) -> str:
        return self.DATASET_DATABASE_URI or self.database_uri

    class Config:
        env_file = (BASE_DIR / ".env", BASE_DIR.parent / ".env")
        extra = "ignore"


settings = Settings()
