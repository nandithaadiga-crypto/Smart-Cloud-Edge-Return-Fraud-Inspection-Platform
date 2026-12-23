"""
Pydantic schemas for the Vision Service.
"""
from __future__ import annotations

from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------
class ConfidenceLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class Verdict(str, Enum):
    GENUINE = "GENUINE"
    SUSPECTED_FRAUD = "SUSPECTED_FRAUD"
    INCONCLUSIVE = "INCONCLUSIVE"


class DemoScenario(str, Enum):
    GENUINE = "genuine"
    FRAUD = "fraud"
    INCONCLUSIVE = "inconclusive"


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------
class DemoAnalysisRequest(BaseModel):
    orderId: str = Field(..., description="Order identifier")
    productId: str = Field(..., description="Product identifier")
    agentId: str = Field(..., description="Warehouse agent identifier")
    scenario: DemoScenario = Field(..., description="Demo scenario to simulate")


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------
class AnalysisResponse(BaseModel):
    analysisId: str
    orderId: str
    productId: str
    similarityScore: float = Field(..., ge=0.0, le=1.0)
    confidenceLevel: ConfidenceLevel
    fraudProbability: float = Field(..., ge=0.0, le=1.0)
    colorHistogramScore: float = Field(..., ge=0.0, le=1.0)
    structuralScore: float = Field(..., ge=0.0, le=1.0)
    verdict: Verdict
    processingTimeMs: float
    recommendations: List[str]


class HistoryResponse(BaseModel):
    results: List[AnalysisResponse]
    total: int


class HealthResponse(BaseModel):
    status: str
    service: str


class ApparelAnalysisResponse(AnalysisResponse):
    hemlineContamination: float = Field(..., ge=0.0, le=1.0)
    creaseAnomaly: float = Field(..., ge=0.0, le=1.0)
    wearScore: float = Field(..., ge=0.0, le=1.0)
    wardrobingDetected: bool


class UniversalAnalysisResponse(AnalysisResponse):
    category: str
    maxZoneShift: float = Field(..., ge=0.0, le=1.0)
    surfaceAnomalyScore: float = Field(..., ge=0.0, le=1.0)
    anomalyDetected: bool


class ErrorResponse(BaseModel):
    detail: str
    code: Optional[str] = None
