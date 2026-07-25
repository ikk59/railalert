"""slowapi 限流器单例。

独立成模块以便 routers/* 与 main.py 共享（main 负责注册到 app.state）。
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
