"""API v1 router aggregation."""
from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    chat,
    conversations,
    diseases,
    documents,
    feedback,
    health,
    health_records,
    notifications,
    symptoms,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(chat.router)
api_router.include_router(conversations.router)
api_router.include_router(symptoms.router)
api_router.include_router(diseases.router)
api_router.include_router(documents.router)
api_router.include_router(health_records.router)
api_router.include_router(notifications.router)
api_router.include_router(feedback.router)
api_router.include_router(admin.router)

__all__ = ["api_router"]
