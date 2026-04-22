from datetime import timedelta
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
import requests
from app.core import security, database
from app.models.user import User
from app.schemas.user import Token, UserCreate, GoogleAuthRequest

router = APIRouter()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


def _issue_access_token(email: str, role: str = "captain") -> Token:
    """Issue an access token with user's email and role."""
    access_token_expires = timedelta(minutes=security.settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = security.create_access_token_with_role(
        email=email, role=role, expires_delta=access_token_expires
    )
    return Token(access_token=access_token, token_type="bearer")


def _verify_google_credential(credential: str) -> dict:
    if not security.settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=500, detail="Google OAuth is not configured on the backend")

    try:
        response = requests.get(
            GOOGLE_TOKENINFO_URL,
            params={"id_token": credential},
            timeout=15,
        )
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail=f"Google token verification failed: {exc}") from exc

    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google credential")

    payload = response.json()
    if payload.get("aud") != security.settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=401, detail="Google credential audience mismatch")
    if payload.get("email_verified") not in ("true", True):
        raise HTTPException(status_code=401, detail="Google account email is not verified")
    email = payload.get("email")
    if not email:
        raise HTTPException(status_code=401, detail="Google account did not provide an email")
    return payload

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(database.get_db)):
    # In a real app, decode token and fetch user
    # For brevity, implementing basic decode
    try:
        payload = security.jwt.decode(token, security.settings.SECRET_KEY, algorithms=[security.settings.ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise HTTPException(status_code=401, detail="Invalid credentials")
    except security.jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user

@router.post("/signup", response_model=Token)
def signup(user_in: UserCreate, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.email == user_in.email).first()
    if user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_pw = security.get_password_hash(user_in.password)
    role = user_in.role.lower() if user_in.role else "captain"
    
    new_user = User(
        email=user_in.email,
        hashed_password=hashed_pw,
        full_name=user_in.full_name,
        role=role
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    return _issue_access_token(new_user.email, new_user.role)

@router.post("/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not security.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    return _issue_access_token(user.email, user.role)


@router.post("/google", response_model=Token)
def google_login(payload: GoogleAuthRequest, db: Session = Depends(database.get_db)):
    google_profile = _verify_google_credential(payload.credential)
    email = google_profile["email"].strip().lower()
    full_name = google_profile.get("name") or email.split("@")[0]

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        user = User(
            email=email,
            hashed_password=security.get_password_hash(secrets.token_urlsafe(32)),
            full_name=full_name,
            role="captain"  # Default role for new users
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif full_name and user.full_name != full_name:
        user.full_name = full_name
        db.add(user)
        db.commit()

    return _issue_access_token(email, user.role)
