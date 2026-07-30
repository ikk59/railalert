import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Header
from pydantic import BaseModel

router = APIRouter()

VALID_CREDENTIALS = {"username": "admire", "password": "admire"}

_sessions: dict[str, dict] = {}


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user: str
    role: str


@router.post("/api/auth/login", response_model=LoginResponse)
def login(body: LoginRequest):
    if body.username != VALID_CREDENTIALS["username"] or body.password != VALID_CREDENTIALS["password"]:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    token = secrets.token_hex(32)
    expires = datetime.utcnow() + timedelta(hours=24)
    _sessions[token] = {"user": body.username, "role": "admin", "expires": expires.isoformat()}
    return LoginResponse(token=token, user="admire", role="admin")


@router.post("/api/auth/logout")
def logout(authorization: str = Header(default="")):
    token = authorization.replace("Bearer ", "") if authorization else ""
    _sessions.pop(token, None)
    return {"detail": "已登出"}


def _get_token(authorization: str = Header(default="")) -> str:
    token = authorization.replace("Bearer ", "") if authorization else ""
    if not token:
        raise HTTPException(status_code=401, detail="未授权")
    return token


@router.get("/api/auth/me")
def me(token: str = Depends(_get_token)):
    session = _sessions.get(token)
    if not session:
        raise HTTPException(status_code=401, detail="未授权")
    if datetime.fromisoformat(session["expires"]) < datetime.utcnow():
        _sessions.pop(token, None)
        raise HTTPException(status_code=401, detail="令牌已过期")
    return {"user": session["user"], "role": session["role"]}
