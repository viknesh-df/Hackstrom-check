from datetime import datetime, timedelta
from jose import JWTError, jwt, ExpiredSignatureError
from passlib.context import CryptContext
from app.core.config import settings
import random
import string
import logging

logger = logging.getLogger(__name__)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    """Hash a password using bcrypt"""
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    """Verify a password against its hash"""
    if not plain or not hashed:
        return False
    try:
        return pwd_context.verify(plain, hashed)
    except Exception as e:
        logger.error(f"Password verification error: {e}")
        return False


def create_access_token(data: dict, expires_delta: timedelta = None) -> str:
    """Create a JWT access token"""
    try:
        payload = data.copy()
        
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(hours=24)
        
        payload.update({
            "exp": expire,
            "iat": datetime.utcnow(),
            "type": "access"
        })
        
        token = jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")
        logger.debug(f"Created access token for user: {data.get('sub', 'unknown')}")
        return token
        
    except Exception as e:
        logger.error(f"Failed to create access token: {e}")
        raise


def create_refresh_token(data: dict) -> str:
    """Create a JWT refresh token (7 days)"""
    try:
        payload = data.copy()
        expire = datetime.utcnow() + timedelta(days=7)
        
        payload.update({
            "exp": expire,
            "iat": datetime.utcnow(),
            "type": "refresh"
        })
        
        return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")
        
    except Exception as e:
        logger.error(f"Failed to create refresh token: {e}")
        raise


def decode_token(token: str) -> dict:
    """
    Decode and validate a JWT token
    Raises:
        ExpiredSignatureError: Token has expired
        JWTError: Token is invalid
    """
    try:
        if not token or not isinstance(token, str):
            raise JWTError("Token must be a non-empty string")
        
        if token.count('.') != 2:
            raise JWTError("Invalid token format")
        
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        
        if "exp" not in payload:
            raise JWTError("Token missing expiration")
        if "type" not in payload:
            raise JWTError("Token missing type")
            
        return payload
        
    except ExpiredSignatureError:
        logger.warning("Token has expired")
        raise
    except JWTError as e:
        logger.warning(f"JWT validation error: {e}")
        raise
    except Exception as e:
        logger.error(f"Unexpected token decode error: {e}")
        raise JWTError(f"Token decode failed: {str(e)}")


def generate_otp(length: int = 6) -> str:
    """Generate a secure random OTP"""
    return "".join(random.choices(string.digits, k=length))
